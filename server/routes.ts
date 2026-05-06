import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupWebSocket } from "./websocket";
import { loginSchema, registerSchema } from "@shared/schema";
import bcrypt from "bcrypt";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { createPaypalOrder, capturePaypalOrder, loadPaypalDefault } from "./paypal";
import { sendNewRegistrationEmail, sendContactFormEmail, sendPasswordResetEmail } from "./email";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

const PgSession = connectPgSimple(session);

function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.session?.userId) {
    next();
  } else {
    res.status(401).json({ error: "Not authenticated" });
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET environment variable is required");
  }

  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=*');
    next();
  });

  app.use(
    session({
      store: new PgSession({
        conString: process.env.DATABASE_URL,
        createTableIfMissing: true,
      }),
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: process.env.NODE_ENV === "production",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000,
      },
    })
  );

  setupWebSocket(httpServer);

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/api/session", async (req, res) => {
    try {
      const session = await storage.getActiveSession();
      res.json({ session: session || null });
    } catch (error) {
      console.error("Error getting session:", error);
      res.status(500).json({ error: "Failed to get session" });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      const result = registerSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { email, password, churchName, name } = result.data;

      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const slug = churchName.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
      const existingChurch = await storage.getChurchBySlug(slug);
      if (existingChurch) {
        return res.status(400).json({ error: "Church name already taken" });
      }

      const church = await storage.createChurch({
        name: churchName,
        slug,
        adminEmail: email,
        planId: "pending",
        maxViewers: 0,
      });

      const user = await storage.createUser({
        email,
        password,
        name,
        churchId: church.id,
        role: "admin",
      });

      req.session.userId = user.id;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      sendNewRegistrationEmail(churchName, email, name).catch(err => {
        console.error("Failed to send registration notification email:", err);
      });

      res.json({
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
        church: { id: church.id, name: church.name, slug: church.slug },
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ error: "Failed to register" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const result = loginSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { email, password } = result.data;

      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      req.session.userId = user.id;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      res.json({
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Failed to login" });
    }
  });

  app.get("/api/auth/me", isAuthenticated, async (req, res) => {
    try {
      const user = await storage.getUserById(req.session.userId!);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json({ id: user.id, email: user.email, name: user.name, role: user.role, churchId: user.churchId });
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({ error: "Failed to get user" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to logout" });
      }
      res.json({ success: true });
    });
  });

  // Password reset request
  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ error: "Email is required" });
      }
      
      const user = await storage.getUserByEmail(email);
      
      // Always return success to prevent email enumeration
      if (!user) {
        return res.json({ success: true });
      }
      
      const token = await storage.createPasswordResetToken(user.id);
      await sendPasswordResetEmail(email, token, user.name);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({ error: "Failed to process request" });
    }
  });

  // Verify password reset token
  app.get("/api/auth/verify-reset-token", async (req, res) => {
    try {
      const token = req.query.token as string;
      
      if (!token) {
        return res.status(400).json({ error: "Token is required" });
      }
      
      const validToken = await storage.getValidPasswordResetToken(token);
      
      if (!validToken) {
        return res.status(400).json({ error: "Invalid or expired token" });
      }
      
      res.json({ valid: true });
    } catch (error) {
      console.error("Verify token error:", error);
      res.status(500).json({ error: "Failed to verify token" });
    }
  });

  // Reset password with token
  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = req.body;
      
      if (!token || !password) {
        return res.status(400).json({ error: "Token and password are required" });
      }
      
      if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters" });
      }
      
      const validToken = await storage.getValidPasswordResetToken(token);
      
      if (!validToken) {
        return res.status(400).json({ error: "Invalid or expired token" });
      }
      
      await storage.updateUserPassword(validToken.userId, password);
      await storage.markPasswordResetTokenUsed(token);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Reset password error:", error);
      res.status(500).json({ error: "Failed to reset password" });
    }
  });

  app.get("/api/church", isAuthenticated, async (req, res) => {
    try {
      const user = await storage.getUserById(req.session.userId!);
      if (!user || !user.churchId) {
        return res.status(404).json({ error: "Church not found" });
      }
      const church = await storage.getChurchById(user.churchId);
      res.json(church);
    } catch (error) {
      console.error("Get church error:", error);
      res.status(500).json({ error: "Failed to get church" });
    }
  });

  // Super Admin routes (protected with secret key)
  app.get("/api/admin/churches", async (req, res) => {
    try {
      const adminKey = req.query.key as string;
      const expectedKey = process.env.SUPER_ADMIN_KEY;
      
      if (!expectedKey || adminKey !== expectedKey) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const allChurches = await storage.getAllChurches();
      res.json(allChurches);
    } catch (error) {
      console.error("Get all churches error:", error);
      res.status(500).json({ error: "Failed to get churches" });
    }
  });

  app.post("/api/admin/activate-church", async (req, res) => {
    try {
      const adminKey = req.query.key as string || req.body.key as string;
      const expectedKey = process.env.SUPER_ADMIN_KEY;
      
      if (!expectedKey || adminKey !== expectedKey) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { churchId, planId, maxViewers } = req.body;
      if (!churchId) {
        return res.status(400).json({ error: "churchId is required" });
      }
      
      const church = await storage.updateChurch(Number(churchId), {
        planId: planId || "basic",
        subscriptionStatus: "active",
        maxViewers: maxViewers || 30,
      });
      
      if (!church) {
        return res.status(404).json({ error: "Church not found" });
      }
      
      res.json({ success: true, church });
    } catch (error) {
      console.error("Activate church error:", error);
      res.status(500).json({ error: "Failed to activate church" });
    }
  });

  // PayPal routes
  app.get("/paypal/setup", async (req, res) => {
    await loadPaypalDefault(req, res);
  });

  app.post("/paypal/order", async (req, res) => {
    await createPaypalOrder(req, res);
  });

  app.post("/paypal/order/:orderID/capture", async (req, res) => {
    await capturePaypalOrder(req, res);
  });

  // Contact form endpoint
  app.post("/api/contact", async (req, res) => {
    try {
      const { name, email, subject, message } = req.body;
      
      if (!name || !email || !message) {
        return res.status(400).json({ error: "Missing required fields" });
      }
      
      const success = await sendContactFormEmail(name, email, subject || 'general', message);
      
      if (success) {
        res.json({ success: true });
      } else {
        res.status(500).json({ error: "Failed to send message" });
      }
    } catch (error) {
      console.error("Contact form error:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  return httpServer;
}
