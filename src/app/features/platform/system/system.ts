import { Component } from '@angular/core';
import { AuthenticatorSectionComponent } from './authenticator-section';
import { DataChecksComponent } from './data-checks';
import { HealthComponent } from './health';
import { RecoverySectionComponent } from './recovery-section';
import { SessionsComponent } from './sessions';

/** How the server is, what is wrong in the data, and the access of who is signed in. */
@Component({
  selector: 'app-platform-system',
  standalone: true,
  imports: [HealthComponent, DataChecksComponent, SessionsComponent, RecoverySectionComponent, AuthenticatorSectionComponent],
  template: `
    <div class="space-y-6">
      <header class="ui-page-header !mb-0">
        <div>
          <p class="ui-eyebrow">Platform</p>
          <h1 class="ui-title">System</h1>
          <p class="ui-subtitle">How the server is, what to check in the data, and your own access to this panel.</p>
        </div>
      </header>

      <app-system-health class="block" />
      <app-system-checks class="block" />
      <app-system-sessions class="block" />
      <app-system-recovery class="block" />
      <app-system-authenticator class="block" />
    </div>
  `,
})
export class PlatformSystemComponent {}
