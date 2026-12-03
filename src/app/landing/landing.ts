import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, PLATFORM_ID, Renderer2, ViewChild, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { signal } from '@angular/core';

// Importamos el servicio de pagos
import { PaymentService } from '../core/services/payment';
import { AnimateOnScrollDirective } from '../shared/directives/animate-on-scroll';
import { ModalComponent } from '../shared/modal/modal';
import { NoBreakFormsPipe } from '../shared/pipes/no-break-forms-pipe';

interface Faq {
  question: string;
  answer: string;
}

/** One line of the "live" clock-in card in the hero illustration. */
interface ActivityItem {
  initials: string;
  name: string;
  action: string;
  time: string;
  place: string;
}

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterModule, CommonModule, ReactiveFormsModule, AnimateOnScrollDirective, ModalComponent, NoBreakFormsPipe],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
})
export class LandingComponent implements AfterViewInit, OnDestroy {
  // Inyectamos el servicio
  private paymentService = inject(PaymentService);
  private platformId = inject(PLATFORM_ID);
  private zone = inject(NgZone);
  private document = inject(DOCUMENT);
  private renderer = inject(Renderer2);
  private structuredData: HTMLElement[] = [];

  termsAccepted = new FormControl(false, Validators.requiredTrue);
  isTermsModalOpen = signal(false);
  openFaq: number | null = 0;
  isAnnual: boolean = false;
  isLoading = false;
  readonly currentYear = new Date().getFullYear();

  // Navigation bar: solid background once the page is scrolled; mobile menu
  scrolled = signal(false);
  mobileNavOpen = signal(false);

  // Hero illustration
  @ViewChild('heroStage') heroStage?: ElementRef<HTMLElement>;
  activityIndex = signal(0);
  private activityTimer?: ReturnType<typeof setInterval>;
  private pointerFrame = 0;
  private removeListeners: Array<() => void> = [];

  readonly navLinks = [
    { id: 'product', label: 'Product' },
    { id: 'how-it-works', label: 'How it works' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'faq', label: 'FAQ' },
  ];

  // Sample figures shown in the product illustrations. They are what Jornixs calculates
  // for these hours and rates with the 2026 federal tables (weekly pay, Florida).
  readonly payrollRows = [
    { initials: 'MG', name: 'Maria Gomez', hours: '45.00', gross: '$950.00', net: '$805.24' },
    { initials: 'CP', name: 'Carlos Perez', hours: '40.00', gross: '$1,200.00', net: '$1,108.20' },
    { initials: 'LT', name: 'Luis Torres', hours: '30.00', gross: '$540.00', net: '$475.65' },
  ];

  readonly activity: ActivityItem[] = [
    { initials: 'MG', name: 'Maria G.', action: 'clocked in', time: '8:02 AM', place: 'Inside geofence · Brickell office' },
    { initials: 'CP', name: 'Carlos P.', action: 'started lunch', time: '12:31 PM', place: 'Inside geofence · Coral Way site' },
    { initials: 'LT', name: 'Luis T.', action: 'clocked out', time: '5:04 PM', place: 'Inside geofence · Brickell office' },
  ];

  readonly timesheets = [
    { initials: 'MG', name: 'Maria Gomez', hours: '45.00 h', note: '5.00 h overtime', status: 'Approved' },
    { initials: 'CP', name: 'Carlos Perez', hours: '40.00 h', note: 'Regular hours', status: 'Submitted' },
    { initials: 'LT', name: 'Luis Torres', hours: '30.00 h', note: 'Missing Friday clock-out', status: 'Sent back' },
  ];

  readonly payStubLines = [
    { label: 'Regular · 40.00 h × $20.00', amount: '$800.00', deduction: false },
    { label: 'Overtime · 5.00 h × $30.00', amount: '$150.00', deduction: false },
    { label: 'Federal income tax', amount: '−$72.08', deduction: true },
    { label: 'Social Security', amount: '−$58.90', deduction: true },
    { label: 'Medicare', amount: '−$13.78', deduction: true },
  ];

  readonly steps = [
    { title: 'Choose your plan', text: 'Pick the plan that fits the size of your team and start a 14-day trial. Sign-up takes a few minutes.' },
    { title: 'Invite your team', text: 'Add each worker as a 1099 contractor or a W-2 employee. They complete their W-9 or W-4 from the invitation link.' },
    { title: 'Track and approve', text: 'Workers clock in from the job site. At the end of the week they submit their timesheet and you approve it.' },
    { title: 'Run payroll and print', text: 'Jornixs calculates every paycheck and fills in the tax forms. You review, pay your team and send the forms.' },
  ];

  readonly faqs: Faq[] = [
    {
      question: 'Does Jornixs work for W-2 employees as well as 1099 contractors?',
      answer: 'Yes. You choose the type when you invite each worker. Contractors complete a W-9 and are paid in full. Employees complete Form W-4, and Jornixs calculates federal income tax, Social Security, Medicare and unemployment taxes on every paycheck and prepares their pay stubs and W-2s. State income tax is not calculated yet, so W-2 payroll is intended for states without one, such as Florida and Texas.',
    },
    {
      question: 'Does Jornixs pay my employees or file my taxes for me?',
      answer: 'No. Jornixs does the calculations and the paperwork: it tells you what to pay each employee and what to deposit, and it fills in Forms W-4, W-2, 941 and 940 for you to review, print and sign. You make the payments and send the forms to the IRS and the Social Security Administration yourself.',
    },
    {
      question: 'How does geofenced clock-in work?',
      answer: 'You place each workplace on a map and set a radius around it. When a worker clocks in, Jornixs checks the location of their phone and records the punch only if they are inside that area.',
    },
    {
      question: 'Do my workers need to install an app?',
      answer: 'No. Jornixs runs in the browser on any phone, tablet or computer. Workers open the link, sign in and clock in. They can add it to their home screen so it opens like an app.',
    },
    {
      question: 'Is my information and that of my employees secure?',
      answer: 'Yes. We use password encryption and follow best security practices to protect all data. Payment information is handled directly by Stripe, one of the most secure processors in the world.',
    },
    {
      question: 'Can I cancel my subscription at any time?',
      answer: "Of course. You can cancel your subscription at any time from your account's billing panel. There are no long-term contracts.",
    },
  ];

  plans = [
    {
      name: 'Entrepreneur',
      workers: '1 to 10',
      blurb: 'For a small crew getting organized.',
      featured: false,
      features: ['Time tracking', 'Consolidated reports', 'Email support'],
      price: {
        monthly: 19,
        yearly: 160
      },
      stripePriceId: {
        monthly: 'price_1SIeqOLfOYfy0olvCdtPv8oZ',
        yearly: 'price_1SagiALfOYfy0olvfnnDY34o' // <--- FALTANTE DE STRIPE
      }
    },
    {
      name: 'Growth',
      workers: '11 to 50',
      blurb: 'For teams spread over several workplaces.',
      featured: true,
      features: ['Everything in Entrepreneur', 'Approval of hours', 'Location management'],
      price: {
        monthly: 49,
        yearly: 380
      },
      stripePriceId: {
        monthly: 'price_1SIesCLfOYfy0olvCw9ZgZur',
        yearly: 'price_1SagsQLfOYfy0olvhHkTYtn4' // <--- FALTANTE DE STRIPE
      }
    },
    {
      name: 'Corporate',
      workers: '51+',
      blurb: 'For larger operations that need every report.',
      featured: false,
      features: ['Everything in Growth', 'Detailed reports', 'PDF/Excel export'],
      price: {
        monthly: 99,
        yearly: 710
      },
      stripePriceId: {
        monthly: 'price_1SIesyLfOYfy0olvhi1gFeFz',
        yearly: 'price_1SaguNLfOYfy0olvwJPuazCO' // <--- FALTANTE DE STRIPE
      }
    }
  ];

  /** Largest annual saving among the plans, for the "Save up to N%" label next to the billing switch. */
  readonly maxAnnualSavingsPercent = Math.max(...this.plans.map(plan => this.annualSavingsPercent(plan)));

  /** Dollars saved over a year by paying annually instead of twelve monthly payments. */
  annualSavings(plan: { price: { monthly: number; yearly: number } }): number {
    return plan.price.monthly * 12 - plan.price.yearly;
  }

  /** The same saving as a whole percentage, rounded down so the page never promises more than the prices give. */
  annualSavingsPercent(plan: { price: { monthly: number; yearly: number } }): number {
    return Math.floor((this.annualSavings(plan) / (plan.price.monthly * 12)) * 100);
  }

  constructor() {
    this.addStructuredData();
  }

  /**
   * Search-engine structured data (JSON-LD). Angular drops <script> tags written in a
   * template, so the blocks are added to <head> from here; this also runs when the page
   * is prerendered, which is what crawlers read.
   */
  private addStructuredData(): void {
    const blocks = [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Jornixs',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: 'Time tracking and payroll software for 1099 contractors and W-2 employees: geofenced clock-in, automatic overtime, weekly timesheet approvals, payroll tax calculations, pay stubs, and IRS forms W-4, W-2, 941 and 940 ready to print.',
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'USD',
          lowPrice: String(Math.min(...this.plans.map(plan => plan.price.monthly))),
          highPrice: String(Math.max(...this.plans.map(plan => plan.price.monthly))),
          offerCount: String(this.plans.length),
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: this.faqs.map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ];

    blocks.forEach((data, index) => {
      const id = `jornixs-structured-data-${index}`;
      // When the browser takes over a prerendered page, replace the copy that is already there
      this.document.getElementById(id)?.remove();
      const script = this.renderer.createElement('script') as HTMLElement;
      this.renderer.setAttribute(script, 'type', 'application/ld+json');
      this.renderer.setAttribute(script, 'id', id);
      this.renderer.appendChild(script, this.renderer.createText(JSON.stringify(data).replace(/</g, '\\u003c')));
      this.renderer.appendChild(this.document.head, script);
      this.structuredData.push(script);
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Everything below runs outside Angular's zone: none of it needs change detection
    // on every scroll or pointer event, and the timer must not keep the app "unstable".
    this.zone.runOutsideAngular(() => {
      const onScroll = () => {
        const isScrolled = window.scrollY > 12;
        if (isScrolled !== this.scrolled()) {
          this.scrolled.set(isScrolled);
        }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      this.removeListeners.push(() => window.removeEventListener('scroll', onScroll));
      onScroll();

      if (reducedMotion) return;

      this.activityTimer = setInterval(() => {
        this.activityIndex.update(i => (i + 1) % this.activity.length);
      }, 3200);

      // The hero cards drift a few pixels with the pointer, each layer by a different amount
      const stage = this.heroStage?.nativeElement;
      if (stage && window.matchMedia('(pointer: fine)').matches) {
        const onMove = (event: PointerEvent) => {
          cancelAnimationFrame(this.pointerFrame);
          this.pointerFrame = requestAnimationFrame(() => {
            const rect = stage.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width - 0.5;
            const y = (event.clientY - rect.top) / rect.height - 0.5;
            stage.style.setProperty('--px', x.toFixed(3));
            stage.style.setProperty('--py', y.toFixed(3));
          });
        };
        const onLeave = () => {
          cancelAnimationFrame(this.pointerFrame);
          stage.style.setProperty('--px', '0');
          stage.style.setProperty('--py', '0');
        };
        stage.addEventListener('pointermove', onMove);
        stage.addEventListener('pointerleave', onLeave);
        this.removeListeners.push(() => {
          stage.removeEventListener('pointermove', onMove);
          stage.removeEventListener('pointerleave', onLeave);
        });
      }
    });
  }

  ngOnDestroy(): void {
    if (this.activityTimer) clearInterval(this.activityTimer);
    if (isPlatformBrowser(this.platformId)) cancelAnimationFrame(this.pointerFrame);
    this.removeListeners.forEach(remove => remove());
    this.structuredData.forEach(script => script.remove());
  }

  /** Smooth scroll to a section of this page; the link's href still works without JavaScript. */
  scrollToSection(id: string, event?: Event): void {
    event?.preventDefault();
    this.mobileNavOpen.set(false);
    if (!isPlatformBrowser(this.platformId)) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  scrollToPlans(plansSection: HTMLElement): void {
    plansSection.scrollIntoView({ behavior: 'smooth' });
  }

  // --- MÉTODO ACTUALIZADO ---
  subscribe(planPriceId: string): void {
    if (this.termsAccepted.invalid) {
      alert('You must accept the terms and conditions to continue.');
      return;
    }

    // 1. Llamamos al servicio para crear la sesión de pago en el backend
    this.paymentService.createCheckoutSession(planPriceId).subscribe({
      next: (session) => {
        // 2. Si es exitoso, redirigimos al usuario a la URL de pago de Stripe
        window.location.href = session.url;
      },
      error: (err) => {
        console.error('Error creating payment session:', err);
        alert('There was a problem starting the payment process. Please try again later.');
      }
    });
  }

  toggleFaq(index: number): void {
    this.openFaq = this.openFaq === index ? null : index;
  }

  toggleBilling() {
    this.isAnnual = !this.isAnnual;
  }

  // Método de compra
  buyPlan(priceId: string) {
    if (!priceId || priceId.includes('PON_AQUI')) {
      alert('The annual plan is not configured yet.');
      return;
    }

    this.isLoading = true;
    this.paymentService.createCheckoutSession(priceId).subscribe({
      next: (res) => {
        window.location.href = res.url;
      },
      error: (err) => {
        console.error(err);
        alert('There was a problem starting the payment. Please try again.');
        this.isLoading = false;
      }
    });
  }
}
