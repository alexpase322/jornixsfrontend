import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

/**
 * Frame shared by the pages people see before they are signed in (log in, password recovery,
 * registration, payment confirmation). The form goes in as content.
 *
 * size "sm" puts a narrow form next to the product illustration on large screens;
 * the other sizes center a card for longer forms.
 */
@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="relative isolate min-h-dvh overflow-hidden bg-ink-950 text-mist-300">
      <div class="auth-grid" aria-hidden="true"></div>
      <div class="auth-light" aria-hidden="true"></div>

      <div class="relative mx-auto grid min-h-dvh max-w-7xl" [ngClass]="split ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]' : ''">
        <div class="flex min-h-dvh min-w-0 flex-col px-5 py-6 sm:px-8 lg:px-12">
          <header class="flex items-center justify-between gap-4">
            <a routerLink="/" class="ui-focus flex items-center gap-3 rounded-lg" aria-label="Jornixs home">
              <span class="block h-9 w-9 overflow-hidden rounded-[10px] ring-1 ring-white/15">
                <img src="assets/Logo2.jpeg" alt="" width="36" height="36" class="h-full w-full scale-[1.32] object-cover">
              </span>
              <span class="text-lg font-semibold tracking-tight text-white">Jornixs</span>
            </a>
            <a routerLink="/" class="ui-focus inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-md text-sm font-medium text-mist-400 transition-colors hover:text-white">
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              Back to site
            </a>
          </header>

          <main class="flex flex-1 items-center justify-center py-10 sm:py-14">
            <div class="ui-enter w-full" [ngClass]="widthClass">
              <p *ngIf="eyebrow" class="ui-eyebrow">{{ eyebrow }}</p>
              <h1 class="text-[2rem] font-semibold leading-[1.1] tracking-[-0.025em] text-white sm:text-4xl">
                {{ title }}
                <span *ngIf="accent" class="font-serif font-normal italic tracking-normal text-accent-300">{{ accent }}</span>
              </h1>
              <p *ngIf="subtitle" class="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-mist-400">{{ subtitle }}</p>
              <div [ngClass]="split ? 'mt-8' : 'ui-card mt-8 p-5 sm:p-8'">
                <ng-content></ng-content>
              </div>
            </div>
          </main>

          <footer class="text-xs text-mist-500">Jornixs · Time tracking and payroll for small teams</footer>
        </div>

        <!-- What the product does, shown next to short forms on large screens -->
        <aside *ngIf="split" class="relative hidden items-center justify-center border-l border-white/[0.07] px-10 py-12 lg:flex xl:px-16">
          <div class="auth-aside-bg" aria-hidden="true"></div>
          <div class="relative w-full max-w-[30rem]">
            <p class="text-[1.9rem] font-semibold leading-[1.15] tracking-[-0.025em] text-white [text-wrap:balance]">
              Hours, payroll and tax forms,
              <span class="font-serif font-normal italic tracking-normal text-accent-300">in one place.</span>
            </p>

            <div class="relative mt-8 pb-36 pt-24" aria-hidden="true">
              <!-- Payroll table -->
              <div class="panel rounded-2xl shadow-float">
                <div class="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                  <div>
                    <p class="text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-mist-500">Payroll run</p>
                    <p class="mt-1 whitespace-nowrap text-sm font-semibold text-white">Nov 16 – Nov 22, 2026</p>
                  </div>
                  <span class="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-inset ring-emerald-400/25">
                    <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                    Ready to finalize
                  </span>
                </div>
                <div class="px-5 pb-2 pt-3">
                  <div class="tabular grid grid-cols-[minmax(0,1fr)_3.5rem_5.5rem] gap-x-3 pb-2 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-mist-500">
                    <span>Employee</span>
                    <span class="text-right">Hours</span>
                    <span class="text-right">Net pay</span>
                  </div>
                  <div *ngFor="let row of rows; let i = index"
                       class="scan-row tabular grid grid-cols-[minmax(0,1fr)_3.5rem_5.5rem] items-center gap-x-3 border-t border-white/[0.06] py-3 text-sm"
                       [style.--row]="i">
                    <span class="flex min-w-0 items-center gap-3">
                      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-600 text-[0.6875rem] font-semibold text-mist-100">{{ row.initials }}</span>
                      <span class="truncate font-medium text-mist-100">{{ row.name }}</span>
                    </span>
                    <span class="text-right font-mono text-mist-300">{{ row.hours }}</span>
                    <span class="text-right font-mono font-medium text-white">{{ row.net }}</span>
                  </div>
                </div>
              </div>

              <!-- Live clock-in card -->
              <div class="absolute -left-4 top-0 w-[17.5rem] xl:-left-8">
                <div class="animate-float-a rounded-xl border border-white/10 bg-ink-700/95 p-3.5 shadow-float">
                  <div class="flex items-center gap-2 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-mist-400">
                    <span class="relative flex h-2 w-2">
                      <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60"></span>
                      <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-400"></span>
                    </span>
                    Live on site
                  </div>
                  <div class="mt-3 flex items-center gap-3">
                    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-500/20 text-xs font-semibold text-accent-200 ring-1 ring-inset ring-accent-400/30">MG</span>
                    <span class="min-w-0">
                      <span class="block truncate text-sm text-mist-100"><span class="font-semibold text-white">Maria G.</span> clocked in · <span class="font-mono text-[0.8125rem]">8:02 AM</span></span>
                      <span class="mt-0.5 block truncate text-xs text-mist-400">Inside geofence · Brickell office</span>
                    </span>
                  </div>
                </div>
              </div>

              <!-- Filled form -->
              <div class="absolute -right-3 bottom-0 w-[13.5rem] xl:-right-8">
                <div class="rotate-[2.5deg]">
                  <div class="paper animate-float-b rounded-lg p-4 shadow-paper">
                    <div class="flex items-baseline justify-between border-b border-paper-line pb-2">
                      <p class="font-serif text-xl leading-none text-paper-ink">Form 941</p>
                      <p class="font-mono text-[0.625rem] uppercase tracking-wider text-paper-ink/60">Q4 2026</p>
                    </div>
                    <dl class="tabular mt-3 space-y-2 font-mono text-[0.6875rem] text-paper-ink/80">
                      <div class="flex justify-between gap-3 border-b border-dashed border-paper-line pb-1.5"><dt>2 Wages</dt><dd class="font-medium text-paper-ink">5,480.00</dd></div>
                      <div class="flex justify-between gap-3"><dt>12 Total taxes</dt><dd class="font-medium text-paper-ink">1,028.69</dd></div>
                    </dl>
                    <p class="mt-3 inline-flex items-center gap-1.5 rounded bg-paper-ink px-2 py-1 text-[0.625rem] font-medium uppercase tracking-wider text-paper">
                      <svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                      Ready to print
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <ul class="mt-8 space-y-3 text-sm text-mist-300">
              <li *ngFor="let fact of facts" class="flex items-start gap-3">
                <svg class="mt-0.5 h-4 w-4 shrink-0 text-accent-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                <span>{{ fact }}</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .tabular {
      font-variant-numeric: tabular-nums;
    }

    /* Hairline grid that fades toward the edges, as on the public site */
    .auth-grid {
      position: absolute;
      inset: 0;
      z-index: -2;
      background-image:
        linear-gradient(to right, rgba(180, 190, 211, 0.06) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(180, 190, 211, 0.06) 1px, transparent 1px);
      background-size: 56px 56px;
      mask-image: radial-gradient(ellipse 80% 70% at 70% 30%, #000 15%, transparent 78%);
      -webkit-mask-image: radial-gradient(ellipse 80% 70% at 70% 30%, #000 15%, transparent 78%);
    }

    .auth-light {
      position: absolute;
      inset: 0;
      z-index: -1;
      background:
        radial-gradient(ellipse 55% 50% at 85% 5%, rgba(107, 147, 247, 0.2), transparent 70%),
        radial-gradient(ellipse 40% 40% at 5% 95%, rgba(46, 64, 104, 0.32), transparent 70%);
    }

    .auth-aside-bg {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(10, 16, 32, 0.55), rgba(10, 16, 32, 0.2));
    }

    .panel {
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: linear-gradient(180deg, rgba(23, 35, 63, 0.96), rgba(16, 25, 48, 0.96));
    }

    .paper {
      background: #f6f3ec;
      color: #22283a;
      background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0) 30%);
    }

    /* A soft highlight passes over the payroll rows one after another */
    @keyframes auth-row-scan {
      0%, 18% { opacity: 0; }
      24%, 40% { opacity: 1; }
      50%, 100% { opacity: 0; }
    }

    .scan-row {
      position: relative;
    }

    .scan-row::before {
      content: '';
      position: absolute;
      inset: 0 -0.5rem;
      border-radius: 0.5rem;
      background: linear-gradient(90deg, rgba(134, 169, 255, 0), rgba(134, 169, 255, 0.12), rgba(134, 169, 255, 0));
      opacity: 0;
      animation: auth-row-scan 6s ease-in-out infinite;
      animation-delay: calc(var(--row, 0) * 0.9s);
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      .scan-row::before,
      .animate-ping {
        animation: none;
      }
    }
  `],
})
export class AuthShellComponent {
  @Input() eyebrow = '';
  @Input() title = '';
  /** Closing words of the title, set in the italic serif of the public site. */
  @Input() accent = '';
  @Input() subtitle = '';
  @Input() size: 'sm' | 'md' | 'lg' | 'xl' = 'sm';

  readonly rows = [
    { initials: 'MG', name: 'Maria Gomez', hours: '45.00', net: '$805.24' },
    { initials: 'CP', name: 'Carlos Perez', hours: '40.00', net: '$1,108.20' },
    { initials: 'LT', name: 'Luis Torres', hours: '30.00', net: '$475.65' },
  ];

  readonly facts = [
    'Geofenced clock-in from any phone',
    'Overtime and payroll taxes calculated for you',
    'Pay stubs and IRS forms filled in, ready to print',
  ];

  get split(): boolean {
    return this.size === 'sm';
  }

  get widthClass(): string {
    switch (this.size) {
      case 'md':
        return 'max-w-xl';
      case 'lg':
        return 'max-w-3xl';
      case 'xl':
        return 'max-w-4xl';
      default:
        return 'max-w-md';
    }
  }
}
