import { Injectable, computed, signal, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { jwtDecode } from 'jwt-decode';
import { environment } from '../../../environments/environment';
import { AuthResponse, CompanyRegistrationRequest, LoginRequest, RegistrationCompletionRequest } from '../models/auth.models';
import { InviteRequest } from '../models/admin.models';
import { RegistrationInfo } from '../models/payroll.models';
import { ForgotPasswordRequest } from '../models/auth.models';
import { ResetPasswordRequest } from '../models/auth.models';
import { ViewAsGrant } from '../models/platform.models';
import { NotificationService } from './notification';
import { parseUtc } from '../../shared/utils/utc-time';

interface DecodedToken {
  authorities?: string[];
  exp?: number;
}

/** A company the platform owner is looking at in this tab, read only. */
export type ViewAs = Omit<ViewAsGrant, 'token'>;

const VIEW_AS_TOKEN_KEY = 'view_as_token';
const VIEW_AS_KEY = 'view_as';

// Pages shown with the token of the viewed company
const VIEWED_PAGES = /^\/(admin|worker|profile|timesheet-history)(?=[/?#]|$)/;

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly AUTH_URL = `${environment.apiUrl}/auth`;
  private platformId = inject(PLATFORM_ID);
  private http = inject(HttpClient);
  private router = inject(Router);
  private notifications = inject(NotificationService);

  // Kept per tab and over the session of localStorage, which it never touches
  private viewAsSignal = signal<ViewAs | null>(this.storedViewAs());
  public viewAs = this.viewAsSignal.asReadonly();

  private isAuthenticatedSignal = signal<boolean>(false);
  public isAuthenticated = computed(() => !!this.viewAs() || this.isAuthenticatedSignal());

  private userRoleSignal = signal<string | null>(null);
  public userRole = computed(() => this.viewAs() ? 'ROLE_ADMINISTRADOR' : this.userRoleSignal());

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.initializeAuthState();
    }
  }

  // --- MÉTODOS DE API ---

  login(credentials: LoginRequest): Observable<AuthResponse> {
    this.dropViewAs();
    this.clearSession(false);

    return this.http.post<AuthResponse>(`${this.AUTH_URL}/login`, credentials).pipe(
      tap(response => {
        const role = this.handleAuthenticationSuccess(response.token);

        if (role === 'ROLE_ADMINISTRADOR') {
          this.router.navigate(['/admin/dashboard']);
        } else if (role === 'ROLE_TRABAJADOR') {
          this.router.navigate(['/worker/dashboard']);
        } else {
          this.clearSession(false);
          this.router.navigate(['/login']);
        }
      }),
      catchError(error => {
        this.clearSession(false);
        return throwError(() => error);
      })
    );
  }

  /** Who is registering with this invitation link: decides between the W-9 and the W-4 form. */
  getRegistrationInfo(token: string): Observable<RegistrationInfo> {
    return this.http.get<RegistrationInfo>(`${this.AUTH_URL}/registration-info`, { params: { token } });
  }

  inviteWorker(data: InviteRequest): Observable<string> {
    return this.http.post(`${this.AUTH_URL}/invite`, data, { responseType: 'text' });
  }

  /** While viewing a company this only ends the view: the session of this browser is someone's own. */
  logout(): void {
    if (this.viewAs()) {
      this.exitViewAs();
      return;
    }
    this.clearSession();
  }

  // --- VIEW AS COMPANY (platform panel) ---

  /** Opens the company of the grant in this tab, read only. */
  startViewAs(grant: ViewAsGrant): void {
    const { token, ...view } = grant;
    sessionStorage.setItem(VIEW_AS_TOKEN_KEY, token);
    sessionStorage.setItem(VIEW_AS_KEY, JSON.stringify(view));
    this.viewAsSignal.set(view);
    // Inside the app: a full load of /admin/dashboard first paints the log in page
    this.router.navigate(['/admin/dashboard']);
  }

  /** Back to the company in the platform panel. */
  exitViewAs(): void {
    const view = this.viewAs();
    this.removeViewAsToken();
    // Still viewing, without a token, until the page is left: it must not go on with another session
    this.router.navigate(view ? ['/platform/companies', view.companyId] : ['/platform'])
      .finally(() => this.dropViewAs());
  }

  /** Ends the view without going anywhere. */
  dropViewAs(): void {
    this.removeViewAsToken();
    this.viewAsSignal.set(null);
  }

  /** The time of the view is over, or it is being left. */
  isViewAsOver(): boolean {
    const view = this.viewAs();
    return !!view && !(this.getToken() && parseUtc(view.expiresAt).getTime() > Date.now());
  }

  /** The view is over, by time or closed by the server. True when a page of the company is open. */
  endViewAs(): boolean {
    if (!VIEWED_PAGES.test(this.router.url)) {
      this.dropViewAs();
      return false;
    }
    // Without the token it is already being left
    if (this.getToken()) {
      this.notifications.warning('The view ended. Open the company again from the platform panel.');
      this.exitViewAs();
    }
    return true;
  }

  private removeViewAsToken(): void {
    if (isPlatformBrowser(this.platformId)) {
      sessionStorage.removeItem(VIEW_AS_TOKEN_KEY);
      sessionStorage.removeItem(VIEW_AS_KEY);
    }
  }

  private storedViewAs(): ViewAs | null {
    if (!isPlatformBrowser(this.platformId) || !sessionStorage.getItem(VIEW_AS_TOKEN_KEY)) {
      return null;
    }
    try {
      return JSON.parse(sessionStorage.getItem(VIEW_AS_KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  // --- MÉTODOS DE AYUDA PARA EL TOKEN ---

  /** The token of the company being viewed in this tab, otherwise the session of this browser. */
  getToken(): string | null {
    return this.viewAs() ? sessionStorage.getItem(VIEW_AS_TOKEN_KEY) : this.sessionToken();
  }

  /** The session of this browser, whatever this tab is viewing. */
  sessionToken(): string | null {
    if (isPlatformBrowser(this.platformId)) {
      return localStorage.getItem('auth_token');
    }
    return null;
  }
  
  /** The token of a worker session that has not expired, or null. */
  workerToken(): string | null {
    return this.getRoleFromToken() === 'ROLE_TRABAJADOR' ? this.sessionToken() : null;
  }

  // --- ESTE ES EL MÉTODO CLAVE CORREGIDO ---
  private getRoleFromToken(): string | null {
    const token = this.sessionToken();

    if (typeof token !== 'string' || token === '') {
      return null;
    }

    try {
      const decodedToken = jwtDecode<DecodedToken>(token);

      if (this.isTokenExpired(decodedToken)) {
        this.clearSession(false);
        return null;
      }

      if (decodedToken.authorities && decodedToken.authorities.length > 0) {
        return decodedToken.authorities[0];
      }

      console.error('Could not find role in token. Payload:', decodedToken);
      this.clearSession(false);
      return null;
    } catch (error) {
      console.error('Stored token is invalid. Forcing sign out.', error);
      this.clearSession(false);
      return null;
    }
  }

  private saveToken(token: string): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem('auth_token', token);
    }
  }

  private removeToken(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('auth_token');
    }
  }

  private hasToken(): boolean {
    return !!this.sessionToken();
  }

  private saveRole(role: string | null): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (role) {
      localStorage.setItem('role', role);
      return;
    }

    localStorage.removeItem('role');
  }

  private clearSession(redirectToLogin: boolean = true): void {
    this.removeToken();
    this.saveRole(null);
    this.isAuthenticatedSignal.set(false);
    this.userRoleSignal.set(null);

    if (redirectToLogin) {
      this.router.navigate(['/login']);
    }
  }

  private initializeAuthState(): void {
    const role = this.getRoleFromToken();
    this.userRoleSignal.set(role);
    this.isAuthenticatedSignal.set(!!role && this.hasToken());
    this.saveRole(role);
  }

  private handleAuthenticationSuccess(token: string): string | null {
    this.saveToken(token);
    const role = this.getRoleFromToken();
    this.userRoleSignal.set(role);
    this.isAuthenticatedSignal.set(!!role);
    this.saveRole(role);
    return role;
  }

  private isTokenExpired(decodedToken: DecodedToken): boolean {
    if (!decodedToken.exp) {
      return false;
    }

    const currentUnixTime = Math.floor(Date.now() / 1000);
    return decodedToken.exp <= currentUnixTime;
  }

  completeRegistration(data: RegistrationCompletionRequest): Observable<AuthResponse> {
    this.dropViewAs();
    return this.http.post<AuthResponse>(`${this.AUTH_URL}/complete-registration`, data).pipe(
      tap(response => {
        const role = this.handleAuthenticationSuccess(response.token);

        if (role === 'ROLE_TRABAJADOR') {
          this.router.navigate(['/worker/dashboard']);
        } else {
          this.clearSession(false);
          this.router.navigate(['/login']);
        }
      }),
      catchError(error => {
        this.clearSession(false);
        return throwError(() => error);
      })
    );
  }

  registerCompany(data: CompanyRegistrationRequest): Observable<AuthResponse> {
    this.dropViewAs();
    return this.http.post<AuthResponse>(`${this.AUTH_URL}/register-company`, data).pipe(
      tap(response => {
        const role = this.handleAuthenticationSuccess(response.token);

        if (role === 'ROLE_ADMINISTRADOR') {
          this.router.navigate(['/admin/dashboard']);
        } else {
          this.clearSession(false);
          this.router.navigate(['/login']);
        }
      }),
      catchError(error => {
        this.clearSession(false);
        return throwError(() => error);
      })
    );
  }

  requestPasswordReset(data: ForgotPasswordRequest): Observable<string> {
    return this.http.post(`${this.AUTH_URL}/forgot-password`, data, { responseType: 'text' });
  }

  resetPassword(data: ResetPasswordRequest): Observable<string> {
    return this.http.post(`${this.AUTH_URL}/reset-password`, data, { responseType: 'text' });
  }
}
