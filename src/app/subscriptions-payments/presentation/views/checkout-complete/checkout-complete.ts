import { ChangeDetectionStrategy, Component, inject, input, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { TranslationService } from '../../../../shared/infrastructure/i18n/translation.service';
import { Callout } from '../../../../shared/presentation/components/callout/callout';
import { ToastService } from '../../../../shared/presentation/components/toast-host/toast.service';
import { TranslatePipe } from '../../../../shared/presentation/pipes/translate.pipe';
import { SubscriptionsStore } from '../../../application/subscriptions.store';

@Component({
  selector: 'app-checkout-complete',
  imports: [RouterLink, MatButtonModule, MatProgressSpinnerModule, Callout, TranslatePipe],
  templateUrl: './checkout-complete.html',
  styleUrls: ['../../../../shared/presentation/styles/page.css', '../subscriptions.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutComplete implements OnInit {
  protected readonly store = inject(SubscriptionsStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(TranslationService);

  readonly sessionId = input<string | undefined>(undefined, { alias: 'session_id' });

  async ngOnInit(): Promise<void> {
    this.store.clearError();
    const sessionId = this.sessionId();
    if (!sessionId) {
      await this.router.navigate(['/subscription/plans']);
      return;
    }
    if (!this.store.loaded()) await this.store.load();
    if (await this.store.confirmCheckout(sessionId)) {
      this.toast.show('success', this.i18n.t('subscriptions.checkout.activated'));
      await this.router.navigate(['/subscription/status']);
    }
  }
}
