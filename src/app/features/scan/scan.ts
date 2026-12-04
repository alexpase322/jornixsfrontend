import { Component, HostListener, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { CommonModule, Location, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/services/auth';
import { ScanService, newScanId } from '../../core/services/scan';
import { FixAction, PunchAction, ScanLocation, ScanPosition, ScanResult, ScanSign } from '../../core/models/scan.models';
import { parseUtc } from '../../shared/utils/utc-time';

type Phase = 'loading' | 'locating' | 'confirm' | 'signIn' | 'choose' | 'result' | 'location' | 'changed' | 'notFound' | 'error' | 'done';

/** Why a clock-in was not accepted where the phone is. */
type LocationProblem = 'denied' | 'unavailable' | 'outside' | 'notPrecise';

/** One step that can record time; repeated with the position when the API asks for it. */
type Step = (position?: ScanPosition) => Observable<ScanResult>;

/** Address shown once a scan is answered: reloading it records nothing. */
const DONE = 'done';

// After this long an answer is stale and is not shown again when the page comes back to the front
const RESULT_LIFETIME_MS = 10 * 60 * 1000;

const LOCATION_TIMEOUT_MS = 6000;
// The 6 seconds above only start once the permission question is answered
const LOCATION_PROMPT_TIMEOUT_MS = 45000;
// To clock in: a precise position first, then whatever the phone can give
const CLOCK_IN_PRECISE: PositionOptions = { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 };
const CLOCK_IN_ROUGH: PositionOptions = { enableHighAccuracy: false, timeout: 10000, maximumAge: 10000 };
const CLOCK_IN_LOCATION_TIMEOUT_MS = 75000;
const PERMISSION_DENIED = 1;

const NETWORK_ERROR = 'We could not reach Jornixs. Check your connection and try again.';

/** Opened by scanning a workplace sign: records clock-in, lunch and clock-out on the worker's own phone. */
@Component({
  selector: 'app-scan',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './scan.html',
})
export class ScanComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private location = inject(Location);
  private meta = inject(Meta);
  private authService = inject(AuthService);
  private scanService = inject(ScanService);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // A scan always loads the document: reached from another page of the app (Back button, link), it is not a scan
  private reachedInsideApp = inject(Router).navigated;

  private token = '';
  private started = false;
  private destroyed = false;
  private previousRobots: string | null = null;
  private answeredAt = 0;
  private locatedLogs = new Set<number>();
  // Repeats the last failed call, with the same scan id
  private retryCall: (() => void) | null = null;
  // Where "Cancel" on the sign-in form goes back to
  private phaseBeforeSwitch: Phase = DONE;

  phase = signal<Phase>('loading');
  busy = signal(false);
  sign = signal<ScanSign | null>(null);
  result = signal<ScanResult | null>(null);
  errorMessage = signal<string | null>(null);
  canRetry = signal(false);
  canCancelSwitch = signal(false);
  showPassword = signal(false);
  locationProblem = signal<LocationProblem>('unavailable');
  // What the API answered about the place
  locationMessage = signal<string | null>(null);

  signInForm = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  readonly locationTitles: Record<LocationProblem, string> = {
    denied: 'Allow your location to clock in',
    unavailable: 'We could not find your location',
    outside: 'You are not at the workplace',
    notPrecise: 'Your location is not precise enough',
  };

  readonly choiceLabels: Record<PunchAction, string> = {
    CLOCK_IN: 'Clock in',
    START_LUNCH: 'Start lunch',
    END_LUNCH: 'End lunch',
    CLOCK_OUT: 'Clock out',
    LEAVE_FROM_LUNCH: "I'm leaving — I forgot to scan back",
  };

  readonly fixLabels: Record<FixAction, string> = {
    FORGOT_CLOCK_IN: "I'm leaving, I forgot to clock in",
    LEAVE_FROM_LUNCH: "I'm leaving, I forgot to scan back",
    CHANGE_TO_LUNCH: "Change it: I'm starting lunch",
    CHANGE_TO_CLOCK_OUT: "Change it: I'm clocking out",
  };

  workerName = computed(() => this.result()?.workerName ?? this.sign()?.workerName ?? null);
  workplaceName = computed(() => this.result()?.workplaceName ?? this.sign()?.workplaceName ?? null);

  /** Big words of the result. */
  headline = computed(() => {
    switch (this.result()?.eventType) {
      case 'INGRESO': return 'Clocked in';
      case 'INICIO_ALMUERZO': return 'Lunch started';
      case 'FINAL_ALMUERZO': return 'Lunch ended';
      case 'SALIDA': return 'Clocked out';
      default: return 'Already recorded';
    }
  });

  /** Green while working, amber at lunch, blue when the shift is over. */
  resultClass = computed(() => {
    switch (this.result()?.eventType) {
      case 'INGRESO':
      case 'FINAL_ALMUERZO':
        return 'bg-emerald-400';
      case 'INICIO_ALMUERZO':
        return 'bg-amber-300';
      default:
        return 'bg-accent-400';
    }
  });

  localTime = computed(() => this.formatLocal({ hour: 'numeric', minute: '2-digit' }));
  localDate = computed(() => this.formatLocal({ weekday: 'long', month: 'long', day: 'numeric' }));

  /** What screen readers hear when the screen changes. */
  announcement = computed(() => {
    const result = this.result();
    switch (this.phase()) {
      case 'loading': return 'Loading';
      case 'locating': return 'Checking your location. Allow it if your phone asks.';
      case 'location': return `${this.locationTitles[this.locationProblem()]}. ${this.locationMessage() ?? ''} Nothing was recorded.`;
      case 'confirm': return 'Tap the button to record your time.';
      case 'signIn': return 'Sign in to record your time.';
      case 'choose': return `${result?.workerName}, choose what to record. ${result?.notice ?? ''}`;
      case 'result': return this.describeResult();
      case 'changed': return 'Your time changed in the meantime. Scan the sign again.';
      case 'notFound': return 'This sign is no longer valid.';
      case 'done': return 'Scan the sign to record your time.';
      default: return '';
    }
  });

  ngOnInit(): void {
    this.previousRobots = this.meta.getTag('name="robots"')?.content ?? null;
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });

    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.isBrowser) {
      return;
    }
    if (this.token === DONE) {
      this.phase.set(DONE);
      return;
    }
    this.startWhenVisible();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.previousRobots) {
      this.meta.updateTag({ name: 'robots', content: this.previousRobots });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  /** A page that comes back from the browser's memory does not show an old answer. */
  @HostListener('window:pageshow', ['$event'])
  onPageShow(event: PageTransitionEvent): void {
    if (event.persisted && this.hasAnswer()) {
      this.phase.set(DONE);
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') {
      return;
    }
    if (!this.started && this.token !== DONE) {
      this.startWhenVisible();
    } else if (this.hasAnswer() && !this.busy() && Date.now() - this.answeredAt > RESULT_LIFETIME_MS) {
      this.phase.set(DONE);
    }
  }

  /** A page the browser opens ahead of time, or in a background tab, must not punch. */
  private startWhenVisible(): void {
    if (this.started || document.visibilityState === 'hidden') {
      return;
    }
    this.started = true;
    this.loadSign();
  }

  private loadSign(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.phase.set('loading');
    this.scanService.getSign(this.token).subscribe({
      next: sign => {
        this.sign.set(sign);
        if (sign.signedIn) {
          this.busy.set(false);
          this.scanOrConfirm();
        } else {
          this.linkOrSignIn();
        }
      },
      error: err => this.handleError(err, () => this.loadSign()),
    });
  }

  /** Uses the worker session of this browser, if there is one; otherwise asks for the password. */
  private linkOrSignIn(): void {
    const jwt = this.authService.workerToken();
    if (!jwt) {
      this.busy.set(false);
      this.phase.set('signIn');
      return;
    }
    this.scanService.link(this.token, jwt).subscribe({
      next: sign => {
        this.sign.set(sign);
        this.busy.set(false);
        this.scanOrConfirm();
      },
      error: err => {
        if (this.isNetworkError(err)) {
          this.handleError(err, () => this.loadSign());
          return;
        }
        this.busy.set(false);
        this.phase.set('signIn');
      },
    });
  }

  /** A reloaded or restored tab, or Back inside the app, was not opened by scanning, so it asks first. */
  private scanOrConfirm(): void {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (this.reachedInsideApp || navigation?.type === 'reload' || navigation?.type === 'back_forward') {
      this.phase.set('confirm');
    } else {
      this.scan();
    }
  }

  // --- Steps that can record time: each one has its own scan id ---

  scan(): void {
    const scanId = newScanId();
    this.runStep(position => this.scanService.scan(this.token, scanId, position), 'loading');
  }

  choose(action: PunchAction): void {
    const scanId = newScanId();
    this.runStep(position => this.scanService.punch(this.token, scanId, action, position));
  }

  applyFix(action: FixAction): void {
    const timeLogId = this.result()?.timeLogId;
    if (timeLogId == null) return;
    const scanId = newScanId();
    this.runStep(() => this.scanService.fix(this.token, scanId, timeLogId, action));
  }

  retry(): void {
    if (this.busy()) return;
    this.retryCall?.();
  }

  private runStep(call: Step, phase?: Phase): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    if (phase) {
      this.phase.set(phase);
    }
    call().subscribe({
      next: result => {
        this.busy.set(false);
        this.showAnswer(result);
      },
      error: err => {
        if (this.errorCode(err) === 'LOCATION_REQUIRED') {
          this.busy.set(false);
          this.runStepHere(call);
        } else {
          this.handleError(err, () => this.runStep(call, phase));
        }
      },
    });
  }

  /** Clocking in is only accepted at the workplace: finds the phone and repeats the step with its position. */
  private runStepHere(call: Step): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.phase.set('locating');
    this.retryCall = () => this.runStepHere(call);
    this.locate(
      position => call(position).subscribe({
        next: result => {
          this.busy.set(false);
          this.showAnswer(result);
        },
        error: err => this.handleError(err, () => this.runStepHere(call)),
      }),
      problem => {
        this.busy.set(false);
        this.showLocationProblem(problem);
      }
    );
  }

  private showLocationProblem(problem: LocationProblem, message: string | null = null): void {
    this.locationProblem.set(problem);
    this.locationMessage.set(message);
    this.phase.set('location');
  }

  private showAnswer(result: ScanResult): void {
    // From here on a reload or a restored tab opens a page that records nothing
    this.location.replaceState(`/s/${DONE}`);
    this.answeredAt = Date.now();
    this.retryCall = null;
    this.result.set(result);
    this.phase.set(result.status === 'CHOOSE' ? 'choose' : 'result');
    if (result.status !== 'CHOOSE' && result.timeLogId != null) {
      if (result.eventType === 'INGRESO') {
        // Accepted with its position
        this.locatedLogs.add(result.timeLogId);
      }
      this.reportLocation(result.timeLogId);
    }
  }

  private handleError(err: unknown, retryCall: () => void): void {
    this.busy.set(false);
    const response = err instanceof HttpErrorResponse ? err : null;
    const code = this.errorCode(err);

    if (this.isNetworkError(err)) {
      this.retryCall = retryCall;
      this.canRetry.set(true);
      this.showError(NETWORK_ERROR);
    } else if (response?.status === 404) {
      this.phase.set('notFound');
    } else if (code === 'OUTSIDE_AREA') {
      this.showLocationProblem('outside', response?.error?.message);
    } else if (code === 'LOCATION_NOT_PRECISE') {
      this.showLocationProblem('notPrecise', response?.error?.message);
    } else if (code === 'LOCATION_REQUIRED') {
      this.showLocationProblem('unavailable');
    } else if (code === 'STATE_CHANGED') {
      this.phase.set('changed');
    } else if (response?.status === 401) {
      this.canCancelSwitch.set(false);
      this.phase.set('signIn');
    } else {
      this.canRetry.set(false);
      this.showError(response?.error?.message || 'Your time could not be recorded. Please scan the sign again.');
    }
  }

  /** With an answer on screen the error is shown under it, so its buttons are not lost. */
  private showError(message: string): void {
    this.errorMessage.set(message);
    if (!this.hasAnswer()) {
      this.phase.set('error');
    }
  }

  private errorCode(err: unknown): string | undefined {
    return err instanceof HttpErrorResponse ? err.error?.code : undefined;
  }

  /** No answer from the API: offline, timed out, or the server or a proxy failed. */
  private isNetworkError(err: unknown): boolean {
    return !(err instanceof HttpErrorResponse) || err.status === 0 || err.status >= 500;
  }

  private hasAnswer(): boolean {
    return this.phase() === 'choose' || this.phase() === 'result';
  }

  // --- Sign-in ---

  signIn(): void {
    if (this.busy()) return;
    if (this.signInForm.invalid) {
      this.signInForm.markAllAsTouched();
      return;
    }
    const { email, password } = this.signInForm.getRawValue();
    this.busy.set(true);
    this.errorMessage.set(null);
    this.scanService.signIn(this.token, email.trim(), password).subscribe({
      next: sign => {
        this.sign.set(sign);
        this.result.set(null);
        this.signInForm.reset();
        this.showPassword.set(false);
        this.canCancelSwitch.set(false);
        this.busy.set(false);
        this.scan();
      },
      error: err => {
        this.busy.set(false);
        if (err?.status === 404) {
          this.phase.set('notFound');
          return;
        }
        this.errorMessage.set(this.signInError(err));
      },
    });
  }

  private signInError(err: any): string {
    if (this.isNetworkError(err)) {
      return NETWORK_ERROR;
    }
    if (err.error?.message) {
      return err.error.message;
    }
    switch (err.error?.code) {
      case 'WRONG_COMPANY': return 'This sign belongs to another company.';
      case 'TOO_MANY_ATTEMPTS': return 'Too many attempts. Wait 15 minutes and try again.';
      default: return 'The e-mail or the password is not correct.';
    }
  }

  switchUser(): void {
    if (this.busy()) return;
    this.phaseBeforeSwitch = this.phase();
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.canCancelSwitch.set(true);
    this.phase.set('signIn');
  }

  cancelSwitch(): void {
    if (this.busy()) return;
    this.errorMessage.set(null);
    this.canCancelSwitch.set(false);
    this.phase.set(this.phaseBeforeSwitch);
  }

  // --- Location to clock in: needed before the time is recorded ---

  private locate(found: (position: ScanPosition) => void, failed: (problem: LocationProblem) => void): void {
    if (!navigator.geolocation) {
      failed('unavailable');
      return;
    }
    let finished = false;
    const finish = (action: () => void) => {
      if (finished) return;
      finished = true;
      clearTimeout(limit);
      if (!this.destroyed) {
        action();
      }
    };
    // The permission question can stay unanswered
    const limit = setTimeout(() => finish(() => failed('unavailable')), CLOCK_IN_LOCATION_TIMEOUT_MS);
    const success = ({ coords }: GeolocationPosition) =>
      finish(() => found({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }));
    const failure = (error: GeolocationPositionError) =>
      finish(() => failed(error.code === PERMISSION_DENIED ? 'denied' : 'unavailable'));

    navigator.geolocation.getCurrentPosition(
      success,
      error => {
        if (error.code === PERMISSION_DENIED) {
          failure(error);
        } else {
          navigator.geolocation.getCurrentPosition(success, failure, CLOCK_IN_ROUGH);
        }
      },
      CLOCK_IN_PRECISE
    );
  }

  // --- Location of the other records: asked after the time is recorded, never blocks the answer ---

  private reportLocation(timeLogId: number): void {
    if (this.locatedLogs.has(timeLogId)) return;
    this.locatedLogs.add(timeLogId);

    let sent = false;
    const send = (data: Omit<ScanLocation, 'timeLogId'>) => {
      if (sent) return;
      sent = true;
      this.scanService.sendLocation(this.token, { timeLogId, ...data }).subscribe({ error: () => {} });
    };

    if (!navigator.geolocation) {
      send({ denied: true });
      return;
    }
    setTimeout(() => send({ denied: true }), LOCATION_PROMPT_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => send({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      () => send({ denied: true }),
      { enableHighAccuracy: true, timeout: LOCATION_TIMEOUT_MS }
    );
  }

  // --- Display ---

  formatMinutes(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) {
      return `${rest} min`;
    }
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }

  private describeResult(): string {
    const result = this.result();
    const already = result?.status === 'ALREADY_RECORDED' && result.eventType ? 'Already recorded: ' : '';
    const time = this.localTime() ? ` at ${this.localTime()}` : '';
    return `${already}${this.headline()}${time}. ${result?.workerName}, ${result?.workplaceName}. ${result?.notice ?? ''}`;
  }

  /** The recorded time in the sign's time zone. */
  private formatLocal(options: Intl.DateTimeFormatOptions): string {
    const result = this.result();
    if (!result?.timestamp) {
      return '';
    }
    const date = parseUtc(result.timestamp);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    try {
      return date.toLocaleString('en-US', { ...options, timeZone: result.timeZone ?? undefined });
    } catch {
      return date.toLocaleString('en-US', options);
    }
  }
}
