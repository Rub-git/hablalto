import { getUncachableStripeClient } from '../server/stripeClient';

async function createProducts() {
  const stripe = await getUncachableStripeClient();

  console.log('Creating Hablalto subscription products...');

  const basicProduct = await stripe.products.create({
    name: 'Hablalto Basic',
    description: 'Perfect for small churches - Up to 50 viewers, English-Spanish translation',
    metadata: {
      plan: 'basic',
      maxViewers: '50',
    },
  });

  await stripe.prices.create({
    product: basicProduct.id,
    unit_amount: 3000,
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: { plan: 'basic' },
  });

  console.log('Created Basic plan:', basicProduct.id);

  const proProduct = await stripe.products.create({
    name: 'Hablalto Pro',
    description: 'For growing churches - Up to 150 viewers, all 7 languages, priority support',
    metadata: {
      plan: 'pro',
      maxViewers: '150',
    },
  });

  await stripe.prices.create({
    product: proProduct.id,
    unit_amount: 5000,
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: { plan: 'pro' },
  });

  console.log('Created Pro plan:', proProduct.id);

  const unlimitedProduct = await stripe.products.create({
    name: 'Hablalto Unlimited',
    description: 'For large churches - Unlimited viewers, all languages, 24/7 support, custom branding',
    metadata: {
      plan: 'unlimited',
      maxViewers: 'unlimited',
    },
  });

  await stripe.prices.create({
    product: unlimitedProduct.id,
    unit_amount: 8000,
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: { plan: 'unlimited' },
  });

  console.log('Created Unlimited plan:', unlimitedProduct.id);

  console.log('All products created successfully!');
}

createProducts().catch(console.error);
