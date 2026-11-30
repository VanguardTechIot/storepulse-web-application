import { BillingCycle } from '../enums/billing-cycle.enum';

export class StartCheckoutCommand {
  readonly planId: string;
  readonly billingCycle: BillingCycle;
  readonly successUrl: string;
  readonly cancelUrl: string;

  constructor(command: {
    planId: string;
    billingCycle: BillingCycle;
    successUrl: string;
    cancelUrl: string;
  }) {
    this.planId = command.planId;
    this.billingCycle = command.billingCycle;
    this.successUrl = command.successUrl;
    this.cancelUrl = command.cancelUrl;
  }
}
