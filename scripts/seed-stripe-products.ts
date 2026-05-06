import { getUncachableStripeClient } from "../server/stripeClient";

async function createProducts() {
  const stripe = await getUncachableStripeClient();

  const plans = [
    {
      name: "Hablalto Basic",
      description: "Basic plan for small churches - up to 30 viewers",
      metadata: { tier: "basic", maxViewers: "30" },
      priceAmount: 3000,
    },
    {
      name: "Hablalto Pro",
      description: "Pro plan for growing churches - up to 100 viewers",
      metadata: { tier: "pro", maxViewers: "100" },
      priceAmount: 5000,
    },
    {
      name: "Hablalto Unlimited",
      description: "Unlimited plan for large churches - unlimited viewers",
      metadata: { tier: "unlimited", maxViewers: "unlimited" },
      priceAmount: 8000,
    },
  ];

  for (const plan of plans) {
    const existing = await stripe.products.search({
      query: `name:'${plan.name}'`,
    });

    if (existing.data.length > 0) {
      console.log(`${plan.name} already exists (${existing.data[0].id}), skipping`);
      continue;
    }

    const product = await stripe.products.create({
      name: plan.name,
      description: plan.description,
      metadata: plan.metadata,
    });

    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: plan.priceAmount,
      currency: "usd",
      recurring: { interval: "month" },
    });

    console.log(`Created: ${plan.name} -> Product: ${product.id}, Price: ${price.id}`);
  }

  console.log("Done seeding Stripe products!");
}

createProducts().catch(console.error);
