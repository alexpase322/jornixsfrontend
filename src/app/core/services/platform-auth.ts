import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  PlatformChallenge, PlatformMe, PlatformSessionRow, PlatformSignIn, RecoveryCodes, TotpSetup
} from '../models/platform.models';
import { AuthService } from './auth';
import { PlatformSession } from './platform-session';

/** Sign-in of the platform panel. Has nothing to do with the sessions of companies and workers. */
@Injectable({
  providedIn: 'root'
})
export class PlatformAuthService {
  private readonly AUTH_URL = `${environment.apiUrl}/platform/auth`;
  private http = inject(HttpClient);
  private router = inject(Router);
  private session = inject(PlatformSession);
  private authService = inject(AuthService);

  // --- First step: password ---

  login(email: string, password: string): Observable<PlatformChallenge> {
    return this.http.post<PlatformChallenge>(`${this.AUTH_URL}/login`, { email, password });
  }

  requestPassword(email: string): Observable<void> {
    return this.http.post<void>(`${this.AUTH_URL}/password/request`, { email });
  }

  /** The server closes every session, so the one of this tab is forgotten too. */
  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.AUTH_URL}/password/reset`, { token, newPassword }).pipe(
      tap(() => this.session.clear())
    );
  }

  // --- Second step: authenticator app ---

  setupTotp(challenge: string): Observable<TotpSetup> {
    return this.http.post<TotpSetup>(`${this.AUTH_URL}/totp/setup`, { challenge });
  }

  /** "code" may be a recovery code. The session only opens with openSession(). */
  verifyTotp(challenge: string, code: string): Observable<PlatformSignIn> {
    return this.http.post<PlatformSignIn>(`${this.AUTH_URL}/totp/verify`, { challenge, code });
  }

  // --- Session ---

  openSession(signIn: PlatformSignIn): void {
    this.session.open(signIn);
  }

  isSignedIn(): boolean {
    return this.session.isOpen();
  }

  email(): string | null {
    return this.session.email();
  }

  me(): Observable<PlatformMe> {
    return this.http.get<PlatformMe>(`${this.AUTH_URL}/me`);
  }

  /** Leaves this tab at once; the server closes the session, and with it any view of a company. */
  signOut(): void {
    this.http.post<void>(`${this.AUTH_URL}/logout`, {}).subscribe({ error: () => {} });
    this.leave();
  }

  private leave(): void {
    this.session.clear();
    this.authService.dropViewAs();
    this.router.navigate(['/platform/login']);
  }

  getSessions(): Observable<PlatformSessionRow[]> {
    return this.http.get<PlatformSessionRow[]>(`${this.AUTH_URL}/sessions`);
  }

  revokeSession(id: number): Observable<void> {
    return this.http.delete<void>(`${this.AUTH_URL}/sessions/${id}`);
  }

  /** Replaces the recovery codes. "code" is one of the authenticator app, or a recovery code. */
  renewRecoveryCodes(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(`${this.AUTH_URL}/recovery-codes`, { code });
  }

  /**
   * Removes the authenticator app and the recovery codes: the next sign-in sets up a new one. "code" is one of the
   * app, or a recovery code. The server closes every session, so this tab goes back to the sign-in.
   */
  resetTotp(code: string): Observable<void> {
    return this.http.post<void>(`${this.AUTH_URL}/totp/reset`, { code }).pipe(tap(() => this.leave()));
  }
}
