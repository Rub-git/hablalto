import { getStripeSync, isUsingManualKeys, getUncachableStripeClient } from './stripeClient';
import { storage } from './storage';

export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. ' +
        'This usually means express.json() parsed the body before reading this handler. ' +
        'FIX: Ensure webhook route is registered BEFORE app.use(express.json()).'
      );
    }

    if (isUsingManualKeys()) {
      const event = JSON.parse(payload.toString());
      console.log(`Received webhook ${event.id}: ${event.type}`);
      
      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object;
          const customerId = session.customer;
          const subscriptionId = session.subscription;
          
          if (customerId && subscriptionId) {
            try {
              const stripe = await getUncachableStripeClient();
              const subscription = await stripe.subscriptions.retrieve(subscriptionId as string);
              const priceId = subscription.items.data[0]?.price?.id;
              const amount = subscription.items.data[0]?.price?.unit_amount;
              
              let planId = 'basic';
              if (amount === 5000) planId = 'pro';
              else if (amount === 8000) planId = 'unlimited';
              
              const churches = await storage.getChurchByStripeCustomerId(customerId as string);
              if (churches) {
                let maxViewers = 30;
                if (planId === 'pro') maxViewers = 100;
                else if (planId === 'unlimited') maxViewers = 999999;
                
                await storage.updateChurch(churches.id, {
                  stripeSubscriptionId: subscriptionId as string,
                  subscriptionStatus: 'active',
                  planId,
                  maxViewers,
                });
                console.log(`Updated church ${churches.id} to plan ${planId}`);
              }
            } catch (err: any) {
              console.error('Error processing checkout.session.completed:', err.message);
            }
          }
          break;
        }
        case 'customer.subscription.updated': {
          const subscription = event.data.object;
          const customerId = subscription.customer;
          const status = subscription.status;
          
          try {
            const churches = await storage.getChurchByStripeCustomerId(customerId as string);
            if (churches) {
              await storage.updateChurch(churches.id, {
                subscriptionStatus: status === 'active' ? 'active' : 'inactive',
              });
              console.log(`Updated church ${churches.id} subscription status to ${status}`);
            }
          } catch (err: any) {
            console.error('Error processing subscription update:', err.message);
          }
          break;
        }
        case 'customer.subscription.deleted': {
          const subscription = event.data.object;
          const customerId = subscription.customer;
          
          try {
            const churches = await storage.getChurchByStripeCustomerId(customerId as string);
            if (churches) {
              await storage.updateChurch(churches.id, {
                subscriptionStatus: 'inactive',
                stripeSubscriptionId: null,
                planId: 'free',
              });
              console.log(`Cancelled subscription for church ${churches.id}`);
            }
          } catch (err: any) {
            console.error('Error processing subscription deletion:', err.message);
          }
          break;
        }
        default:
          console.log(`Unhandled webhook event: ${event.type}`);
      }
      return;
    }

    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);
  }
}
