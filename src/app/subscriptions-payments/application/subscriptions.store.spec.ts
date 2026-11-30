import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BillingCycle } from '../domain/enums/billing-cycle.enum';
import { PaymentMethod } from '../domain/enums/payment-method.enum';
import { PaymentStatus } from '../domain/enums/payment-status.enum';
import { SubscriptionStatus } from '../domain/enums/subscription-status.enum';
import { Payment } from '../domain/model/payment.entity';
import { StartCheckoutCommand } from '../domain/model/start-checkout.command';
import { Subscription } from '../domain/model/subscription.entity';
import { SubscriptionPlan } from '../domain/model/subscription-plan.entity';
import { SubscriptionsError, SubscriptionsErrorCode } from '../domain/model/subscriptions-error';
import { SubscriptionsRepository } from '../domain/repositories/subscriptions.repository';
import { Money } from '../domain/value-objects/money.value-object';
import { IamContextFacade } from '../infrastructure/acl/iam-context-facade';
import { PropertyContextFacade } from '../infrastructure/acl/property-context-facade';
import { SUBSCRIPTIONS_REPOSITORY } from '../infrastructure/repositories/subscriptions.token';
import { SubscriptionsStore } from './subscriptions.store';

describe('SubscriptionsStore', () => {
  const basic = new SubscriptionPlan('1', 'BASIC', 30, new Money(290), new Money(2900), [], true);
  const gallery = { galleryId: 'gal-001', name: 'Galería Central', monitoredUnitCount: 12 };

  let repository: { [K in keyof SubscriptionsRepository]: ReturnType<typeof vi.fn> };
  let store: SubscriptionsStore;

  function subscription(status: SubscriptionStatus): Subscription {
    return Subscription.restore({
      id: '1',
      galleryId: gallery.galleryId,
      galleryAdministratorId: 'usr-001',
      planId: basic.id,
      status,
      billingCycle: BillingCycle.Monthly,
      billingPeriod: null,
      monitoredUnitCount: gallery.monitoredUnitCount,
      autoRenewal: true,
      paymentMethodLabel: null,
    });
  }

  function payment(status: PaymentStatus): Payment {
    return new Payment(
      '1',
      '1',
      null,
      basic.id,
      BillingCycle.Monthly,
      basic.monthlyPrice,
      PaymentMethod.CreditCard,
      'Visa •••• 4821',
      status,
      null,
      new Date(),
    );
  }

  function checkoutCommand(planId = basic.id): StartCheckoutCommand {
    return new StartCheckoutCommand({
      planId,
      billingCycle: BillingCycle.Monthly,
      successUrl: 'https://storepulse-web-app.web.app/subscription/checkout-complete',
      cancelUrl: 'https://storepulse-web-app.web.app/subscription/plans',
    });
  }

  beforeEach(() => {
    repository = {
      listPlans: vi.fn(async () => [basic]),
      findSubscriptionByGallery: vi.fn(async () => null),
      startCheckout: vi.fn(async () => ({
        sessionId: 'cs_1',
        url: 'https://checkout.stripe.com/c/pay/cs_1',
      })),
      confirmCheckout: vi.fn(async () => subscription(SubscriptionStatus.Active)),
      cancelRenewal: vi.fn(),
      reactivateRenewal: vi.fn(),
      listPayments: vi.fn(async () => [payment(PaymentStatus.Accepted)]),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SUBSCRIPTIONS_REPOSITORY, useValue: repository },
        { provide: IamContextFacade, useValue: { currentAdministratorId: signal('usr-001') } },
        {
          provide: PropertyContextFacade,
          useValue: { galleryRegistrationRoute: [], getGallery: vi.fn(async () => gallery) },
        },
      ],
    });
    store = TestBed.inject(SubscriptionsStore);
  });

  it('loads the catalog and the gallery without a subscription', async () => {
    expect(await store.load()).toBe(true);

    expect(store.loaded()).toBe(true);
    expect(store.plans()).toEqual([basic]);
    expect(store.monitoredUnitCount()).toBe(12);
    expect(store.subscription()).toBeNull();
    expect(repository.listPayments).not.toHaveBeenCalled();
  });

  it('answers the Stripe payment page of the plan', async () => {
    await store.load();

    expect(await store.startCheckout(checkoutCommand())).toBe(
      'https://checkout.stripe.com/c/pay/cs_1',
    );

    expect(repository.startCheckout).toHaveBeenCalledWith(gallery, checkoutCommand());
  });

  it('keeps the subscription the platform activated after the payment and its payments', async () => {
    await store.load();

    expect(await store.confirmCheckout('cs_1')).toBe(true);

    expect(repository.confirmCheckout).toHaveBeenCalledWith('cs_1');
    expect(store.subscription()?.isActive).toBe(true);
    expect(store.currentPlan()).toBe(basic);
    expect(store.payments()).toHaveLength(1);
  });

  it('exposes the rejection when Stripe did not receive the payment', async () => {
    await store.load();
    repository.confirmCheckout.mockRejectedValue(
      new SubscriptionsError(SubscriptionsErrorCode.PaymentRejected),
    );

    expect(await store.confirmCheckout('cs_2')).toBe(false);

    expect(store.error()).toBe(SubscriptionsErrorCode.PaymentRejected);
    expect(store.subscription()).toBeNull();
  });

  it('does not call the platform when the plan does not cover the units', async () => {
    const small = new SubscriptionPlan('9', 'BASIC', 5, new Money(90), new Money(900), [], true);
    repository.listPlans.mockResolvedValue([small]);
    await store.load();

    expect(await store.startCheckout(checkoutCommand(small.id))).toBeNull();
    expect(store.error()).toBe(SubscriptionsErrorCode.UnitLimitExceeded);
    expect(repository.startCheckout).not.toHaveBeenCalled();
  });

  it('exposes the error code when the server cannot be reached', async () => {
    repository.listPlans.mockRejectedValue(new SubscriptionsError(SubscriptionsErrorCode.Network));

    expect(await store.load()).toBe(false);

    expect(store.error()).toBe(SubscriptionsErrorCode.Network);
    expect(store.loaded()).toBe(false);
  });
});
