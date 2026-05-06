import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { runMigrations } from "stripe-replit-sync";
import { getStripeSync, isUsingManualKeys, getUncachableStripeClient } from "./stripeClient";
import { WebhookHandlers } from "./webhookHandlers";
import { registerStripeRoutes } from "./stripeRoutes";

const app = express();
const httpServer = createServer(app);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

async function seedLiveProducts() {
  try {
    const stripe = await getUncachableStripeClient();
    
    const products = await stripe.products.list({ active: true, limit: 100 });
    const hablaltoProducts = products.data.filter(p => p.name?.startsWith('Hablalto'));
    
    if (hablaltoProducts.length >= 3) {
      log("Live products already exist, skipping seed", "stripe");
      return;
    }

    log("Creating live Stripe products...", "stripe");

    const basicProduct = await stripe.products.create({
      name: 'Hablalto Basic',
      description: 'Basic plan for small churches - up to 30 viewers',
    });
    await stripe.prices.create({
      product: basicProduct.id,
      unit_amount: 3000,
      currency: 'usd',
      recurring: { interval: 'month' },
    });

    const proProduct = await stripe.products.create({
      name: 'Hablalto Pro',
      description: 'Pro plan for growing churches - up to 100 viewers',
    });
    await stripe.prices.create({
      product: proProduct.id,
      unit_amount: 5000,
      currency: 'usd',
      recurring: { interval: 'month' },
    });

    const unlimitedProduct = await stripe.products.create({
      name: 'Hablalto Unlimited',
      description: 'Unlimited plan for large churches - unlimited viewers',
    });
    await stripe.prices.create({
      product: unlimitedProduct.id,
      unit_amount: 8000,
      currency: 'usd',
      recurring: { interval: 'month' },
    });

    log("Live Stripe products created successfully!", "stripe");
  } catch (error: any) {
    console.error("Error seeding live products:", error.message);
  }
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL not set, skipping Stripe initialization");
    return;
  }

  try {
    if (isUsingManualKeys()) {
      log("Using manual Stripe API keys (live mode)", "stripe");
      
      try {
        log("Initializing Stripe schema...", "stripe");
        await runMigrations({ databaseUrl } as any);
        log("Stripe schema ready", "stripe");
      } catch (err) {
        log("Stripe schema migration skipped (may already exist)", "stripe");
      }

      await seedLiveProducts();

      try {
        const stripe = await getUncachableStripeClient();
        const prices = await stripe.prices.list({ active: true, limit: 100, expand: ['data.product'] });
        const hablaltoPrices = prices.data.filter((p: any) => {
          const product = p.product as any;
          return product?.name?.startsWith('Hablalto') && product?.active;
        });
        
        if (hablaltoPrices.length > 0) {
          log(`Found ${hablaltoPrices.length} live Hablalto prices`, "stripe");
        }
      } catch (err: any) {
        console.error("Error checking live prices:", err.message);
      }

      return;
    }

    log("Initializing Stripe schema...", "stripe");
    await runMigrations({ databaseUrl } as any);
    log("Stripe schema ready", "stripe");

    const stripeSync = await getStripeSync();

    try {
      log("Setting up managed webhook...", "stripe");
      const domains = process.env.REPLIT_DOMAINS?.split(",")[0];
      if (domains) {
        const webhookBaseUrl = `https://${domains}`;
        const result = await stripeSync.findOrCreateManagedWebhook(
          `${webhookBaseUrl}/api/stripe/webhook`
        );
        if (result?.webhook?.url) {
          log(`Webhook configured: ${result.webhook.url}`, "stripe");
        } else {
          log("Webhook setup returned no URL, will retry on next restart", "stripe");
        }
      } else {
        log("No REPLIT_DOMAINS set, skipping webhook setup", "stripe");
      }
    } catch (webhookErr) {
      console.error("Webhook setup error (non-fatal):", webhookErr);
    }

    stripeSync
      .syncBackfill()
      .then(() => log("Stripe data synced", "stripe"))
      .catch((err: any) => console.error("Error syncing Stripe data:", err));
  } catch (error) {
    console.error("Failed to initialize Stripe:", error);
  }
}

initStripe().catch(err => console.error("Stripe init error:", err));

app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      return res.status(400).json({ error: "Missing stripe-signature" });
    }

    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;
      if (!Buffer.isBuffer(req.body)) {
        console.error("STRIPE WEBHOOK ERROR: req.body is not a Buffer");
        return res.status(500).json({ error: "Webhook processing error" });
      }
      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      res.status(200).json({ received: true });
    } catch (error: any) {
      console.error("Webhook error:", error.message);
      res.status(400).json({ error: "Webhook processing error" });
    }
  }
);

app.use(express.json());

app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);
  registerStripeRoutes(app);

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
