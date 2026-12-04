import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PlatformAuthService } from '../../core/services/platform-auth';

/** Frame of the platform panel. */
@Component({
  selector: 'app-platform-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './platform-layout.html',
})
export class PlatformLayoutComponent {
  private platformAuth = inject(PlatformAuthService);

  mobileMenuOpen = signal(false);

  readonly sections = [
    { label: 'Overview', link: '/platform', exact: true },
    { label: 'Companies', link: '/platform/companies', exact: false },
    { label: 'Users', link: '/platform/users', exact: false },
    { label: 'Billing', link: '/platform/billing', exact: false },
    { label: 'Audit', link: '/platform/audit', exact: false },
    { label: 'System', link: '/platform/system', exact: false },
  ];

  email(): string | null {
    return this.platformAuth.email();
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(value => !value);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  /** Moves keyboard focus past the navigation. A plain "#app-main" link would resolve against
   *  the base href and load the home page instead. */
  skipToContent(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }

  signOut(): void {
    this.closeMobileMenu();
    this.platformAuth.signOut();
  }
}
