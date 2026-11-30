import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Callout } from '../../../../shared/presentation/components/callout/callout';
import { LocalizedNumberPipe } from '../../../../shared/presentation/pipes/localized-number.pipe';
import { TranslatePipe } from '../../../../shared/presentation/pipes/translate.pipe';
import { SubscriptionsStore } from '../../../application/subscriptions.store';
import { BillingCycle } from '../../../domain/enums/billing-cycle.enum';
import { StartCheckoutCommand } from '../../../domain/model/start-checkout.command';
import { SubscriptionState } from '../../components/subscription-state/subscription-state';

@Component({
  selector: 'app-subscription-checkout',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatProgressSpinnerModule,
    Callout,
    SubscriptionState,
    TranslatePipe,
    LocalizedNumberPipe,
    MatCardModule,
  ],
  templateUrl: './subscription-checkout.html',
  styleUrls: [
    '../../../../shared/presentation/styles/storepulse-theme.css',
    '../../../../shared/presentation/styles/page.css',
    '../subscriptions.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionCheckout implements OnInit {
  protected readonly store = inject(SubscriptionsStore);
  private readonly fb = inject(FormBuilder);

  readonly planId = input.required<string>();
  readonly cycle = input<string>();

  protected readonly cycles = [BillingCycle.Monthly, BillingCycle.Annual];

  protected readonly form = this.fb.nonNullable.group({
    billingCycle: [BillingCycle.Monthly, Validators.required],
  });

  private readonly selectedCycle = toSignal(this.form.controls.billingCycle.valueChanges, {
    initialValue: this.form.controls.billingCycle.value,
  });

  protected readonly plan = computed(() => this.store.planById(this.planId()) ?? null);
  protected readonly total = computed(() => this.plan()?.priceFor(this.selectedCycle()) ?? null);

  constructor() {
    this.store.clearError();
    if (!this.store.loaded()) this.store.load();
  }

  ngOnInit(): void {
    if (this.cycle() === BillingCycle.Annual) {
      this.form.controls.billingCycle.setValue(BillingCycle.Annual);
    }
  }

  protected async pay(): Promise<void> {
    const billingCycle = this.form.controls.billingCycle.value;
    const origin = window.location.origin;
    const url = await this.store.startCheckout(
      new StartCheckoutCommand({
        planId: this.planId(),
        billingCycle,
        successUrl: `${origin}/subscription/checkout-complete`,
        cancelUrl: `${origin}/subscription/checkout/${encodeURIComponent(this.planId())}?cycle=${billingCycle}`,
      }),
    );
    if (url) window.location.assign(url);
  }
}
