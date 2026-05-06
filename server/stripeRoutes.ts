import type { Express, Request, Response } from 'express';
import { storage } from './storage';
import { stripeService } from './stripeService';
import { getStripePublishableKey, isUsingManualKeys, getUncachableStripeClient } from './stripeClient';
import { db } from './db';
import { sql } from 'drizzle-orm';

export function registerStripeRoutes(app: Express) {
  app.get('/api/stripe/publishable-key', async (req, res) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error) {
      console.error('Error getting publishable key:', error);
      res.status(500).json({ error: 'Failed to get Stripe key' });
    }
  });

  app.get('/api/stripe/products', async (req, res) => {
    try {
      if (isUsingManualKeys()) {
        const stripe = await getUncachableStripeClient();
        const products = await stripe.products.list({ active: true, limit: 100 });
        const hablaltoProducts = products.data.filter(p => p.name?.startsWith('Hablalto'));
        res.json({ data: hablaltoProducts });
        return;
      }

      const result = await db.execute(
        sql`SELECT * FROM stripe.products WHERE active = true`
      );
      res.json({ data: result.rows });
    } catch (error) {
      console.error('Error fetching products:', error);
      res.status(500).json({ error: 'Failed to fetch products' });
    }
  });

  app.get('/api/stripe/prices', async (req, res) => {
    try {
      if (isUsingManualKeys()) {
        const stripe = await getUncachableStripeClient();
        const prices = await stripe.prices.list({ 
          active: true, 
          limit: 100, 
          expand: ['data.product'] 
        });
        const hablaltoPrices = prices.data
          .filter((p: any) => {
            const product = p.product as any;
            return product?.name?.startsWith('Hablalto') && product?.active;
          })
          .map((p: any) => {
            const product = p.product as any;
            return {
              id: p.id,
              object: p.object,
              active: p.active,
              currency: p.currency,
              unit_amount: p.unit_amount,
              type: p.type,
              recurring: p.recurring,
              product: product.id,
              product_name: product.name,
              product_description: product.description,
              livemode: p.livemode,
            };
          });
        res.json({ data: hablaltoPrices });
        return;
      }

      const result = await db.execute(
        sql`SELECT p.*, pr.name as product_name, pr.description as product_description 
            FROM stripe.prices p 
            JOIN stripe.products pr ON p.product = pr.id 
            WHERE p.active = true AND pr.active = true
            AND p._account_id = (SELECT _account_id FROM stripe.prices ORDER BY created DESC LIMIT 1)`
      );
      res.json({ data: result.rows });
    } catch (error) {
      console.error('Error fetching prices:', error);
      res.status(500).json({ error: 'Failed to fetch prices' });
    }
  });

  app.post('/api/stripe/create-checkout-session', async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const { priceId } = req.body;
      if (!priceId) {
        return res.status(400).json({ error: 'Price ID required' });
      }

      const user = await storage.getUserById(req.session.userId);
      if (!user || !user.churchId) {
        return res.status(404).json({ error: 'User or church not found' });
      }

      const church = await storage.getChurchById(user.churchId);
      if (!church) {
        return res.status(404).json({ error: 'Church not found' });
      }

      let customerId = church.stripeCustomerId;
      
      if (customerId) {
        try {
          const stripe = await getUncachableStripeClient();
          await stripe.customers.retrieve(customerId);
        } catch (err: any) {
          if (err.code === 'resource_missing') {
            customerId = null;
          } else {
            throw err;
          }
        }
      }
      
      if (!customerId) {
        const customer = await stripeService.createCustomer(user.email, church.id);
        await storage.updateChurch(church.id, { stripeCustomerId: customer.id });
        customerId = customer.id;
      }

      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const session = await stripeService.createCheckoutSession(
        customerId,
        priceId,
        `${baseUrl}/dashboard?success=true`,
        `${baseUrl}/pricing?canceled=true`
      );

      res.json({ url: session.url });
    } catch (error) {
      console.error('Checkout error:', error);
      res.status(500).json({ error: 'Failed to create checkout session' });
    }
  });

  app.post('/api/stripe/customer-portal', async (req: any, res) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const user = await storage.getUserById(req.session.userId);
      if (!user || !user.churchId) {
        return res.status(404).json({ error: 'User or church not found' });
      }

      const church = await storage.getChurchById(user.churchId);
      if (!church || !church.stripeCustomerId) {
        return res.status(400).json({ error: 'No subscription found' });
      }

      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const session = await stripeService.createCustomerPortalSession(
        church.stripeCustomerId,
        `${baseUrl}/dashboard`
      );

      res.json({ url: session.url });
    } catch (error) {
      console.error('Portal error:', error);
      res.status(500).json({ error: 'Failed to create portal session' });
    }
  });
}
