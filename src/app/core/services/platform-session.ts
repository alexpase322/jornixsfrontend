import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PlatformSignIn } from '../models/platform.models';
import { parseUtc } from '../../shared/utils/utc-time';

const TOKEN_KEY = 'platform_token';
const INFO_KEY = 'platform_session';

interface SessionInfo {
  email: string;
  expiresAt: string;
}

/**
 * The platform session of this browser tab. Kept apart from PlatformAuthService so the interceptor,
 * which every page loads, brings nothing else of the platform panel with it.
 */
@Injectable({
  providedIn: 'root'
})
export class PlatformSession {
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private info = signal<SessionInfo | null>(this.stored());

  token(): string | null {
    return this.isBrowser ? sessionStorage.getItem(TOKEN_KEY) : null;
  }

  email(): string | null {
    return this.info()?.email ?? null;
  }

  /** There is a token and its 8 hours are not over. The server may still have closed it. */
  isOpen(): boolean {
    const expiresAt = this.info()?.expiresAt;
    return !!this.token() && !!expiresAt && parseUtc(expiresAt).getTime() > Date.now();
  }

  open(signIn: Pick<PlatformSignIn, 'token' | 'email' | 'expiresAt'>): void {
    const info = { email: signIn.email, expiresAt: signIn.expiresAt };
    sessionStorage.setItem(TOKEN_KEY, signIn.token);
    sessionStorage.setItem(INFO_KEY, JSON.stringify(info));
    this.info.set(info);
  }

  clear(): void {
    if (this.isBrowser) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(INFO_KEY);
    }
    this.info.set(null);
  }

  private stored(): SessionInfo | null {
    if (!this.isBrowser) {
      return null;
    }
    try {
      return JSON.parse(sessionStorage.getItem(INFO_KEY) ?? 'null');
    } catch {
      return null;
    }
  }
}
