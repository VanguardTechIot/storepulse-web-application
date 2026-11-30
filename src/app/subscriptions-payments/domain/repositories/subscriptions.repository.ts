import { CheckoutSession } from '../model/checkout-session';
import { GalleryReference } from '../model/gallery-reference';
import { Payment } from '../model/payment.entity';
import { StartCheckoutCommand } from '../model/start-checkout.command';
import { Subscription } from '../model/subscription.entity';
import { SubscriptionPlan } from '../model/subscription-plan.entity';

/**
 * Access abstraction of Subscriptions and Payments. Mirrors the REST API of the context:
 * `/subscription-plans`, `/subscriptions` and `/subscriptions/{id}/payments`.
 * Business errors are thrown as `SubscriptionsError`.
 */
export interface SubscriptionsRepository {
  /** Published plans of the catalog. */
  listPlans(): Promise<SubscriptionPlan[]>;
  /** Subscription of the gallery, or `null` when it never contracted one. */
  findSubscriptionByGallery(galleryId: string): Promise<Subscription | null>;
  startCheckout(gallery: GalleryReference, command: StartCheckoutCommand): Promise<CheckoutSession>;
  confirmCheckout(sessionId: string): Promise<Subscription>;
  cancelRenewal(subscriptionId: string): Promise<Subscription>;
  reactivateRenewal(subscriptionId: string): Promise<Subscription>;
  /** Payment history of the subscription, most recent first. */
  listPayments(subscriptionId: string): Promise<Payment[]>;
}
