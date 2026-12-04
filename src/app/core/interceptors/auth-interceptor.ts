import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth';
import { NotificationService } from '../services/notification';
import { PlatformSession } from '../services/platform-session';
import { environment } from '../../../environments/environment';

interface ErrorBody {
  code?: string;
  message?: string;
}

const READ_ONLY = 'You are viewing this company. Nothing can be changed or downloaded here.';
const SUSPENDED = 'This account is suspended. Please contact Jornixs support.';

// The service worker caches API answers by URL only, whoever asked for them
const NO_SW_CACHE = { 'ngsw-bypass': 'true' };

/**
 * Decides which session a request travels with:
 * - the platform panel: the platform token, never a company's;
 * - any other API request: the company being viewed in this tab, otherwise the session of this browser;
 * - anything else (scan pages, third parties): untouched.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }
  return isUnder(req.url, '/platform') ? platformRequest(req, next) : companyRequest(req, next);
};

/** True for that path of the API and everything below it, not for names that only start like it. */
function isUnder(url: string, path: string): boolean {
  const base = environment.apiUrl + path;
  return url.startsWith(base) && ['', '/', '?'].includes(url.charAt(base.length));
}

function platformRequest(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const session = inject(PlatformSession);
  const authService = inject(AuthService);
  const router = inject(Router);

  // Signing in does not use the session that may still be open
  const signingIn = ['/login', '/totp/setup', '/totp/verify', '/password'].some(path => isUnder(req.url, `/platform/auth${path}`));
  const token = signingIn ? null : session.token();

  const request = req.clone({ headers: req.headers.delete('Authorization') });
  return next(prepare(request, token, true)).pipe(
    catchError(error => readBody(error).pipe(switchMap(body => {
      // A late answer to an earlier session must not close the one opened since
      if (error.status === 401 && body?.code === 'PLATFORM_SIGN_IN' && session.token() === token) {
        session.clear();
        authService.dropViewAs();
        // Only once when several requests are refused together
        if (token && !router.url.startsWith('/platform/login')) {
          router.navigate(['/platform/login'], { queryParams: { next: router.url } });
        }
      }
      return throwError(() => error);
    })))
  );
}

function companyRequest(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const authService = inject(AuthService);
  const notifications = inject(NotificationService);

  const inviting = isUnder(req.url, '/auth/invite');
  const publicAuth = isUnder(req.url, '/auth') && !inviting;
  let viewing = !!authService.viewAs() && !publicAuth;

  if (viewing && authService.isViewAsOver()) {
    if (authService.endViewAs()) {
      // Never goes on with the session of this browser, which belongs to somebody else
      return throwError(() => refusal(req, { code: 'VIEW_ENDED', message: 'The view ended.' }));
    }
    viewing = false;
  }

  // The server refuses these too. Inviting is below /auth, where the token of the view is never sent.
  if (viewing && req.method !== 'GET') {
    notifications.warning(READ_ONLY);
    return throwError(() => refusal(req, { code: 'READ_ONLY', message: READ_ONLY }));
  }

  const token = viewing ? authService.getToken() : authService.sessionToken();

  return next(prepare(req, token, viewing)).pipe(
    catchError(error => readBody(error).pipe(switchMap(body => {
      if (error.status === 403 && body?.code === 'READ_ONLY') {
        const message = body.message || READ_ONLY;
        notifications.warning(message);
        // Pages read the message from an object, whatever kind of answer they asked for
        return throwError(() => refusal(req, { code: 'READ_ONLY', message }));
      }

      // Log in and registration show the message in their own form. The session is compared so that
      // several refusals log out once, and a late one does not close a newer session.
      if (error.status === 403 && body?.code === 'COMPANY_SUSPENDED' && !viewing && !publicAuth
          && token && token === authService.sessionToken() && !authService.viewAs()) {
        authService.logout();
        notifications.error(body.message || SUSPENDED, 0);
      }

      // A view closed by the server is answered without explanation, like any unknown token
      const unexplained = !body?.code && !body?.message;
      if (viewing && (error.status === 401 || (error.status === 403 && unexplained))
          && token && authService.viewAs() && authService.getToken() === token) {
        authService.endViewAs();
      }
      return throwError(() => error);
    })))
  );
}

function prepare(req: HttpRequest<unknown>, token: string | null, privateAnswer: boolean): HttpRequest<unknown> {
  return req.clone({
    ...(token ? { setHeaders: { Authorization: `Bearer ${token}` } } : {}),
    ...(privateAnswer && req.method === 'GET' ? { setParams: NO_SW_CACHE } : {}),
  });
}

function refusal(req: HttpRequest<unknown>, error: ErrorBody): HttpErrorResponse {
  return new HttpErrorResponse({ status: 403, statusText: 'Forbidden', url: req.url, error });
}

/** The error the API answered: an object, JSON as text, or JSON in a Blob, depending on the request. */
function readBody(error: unknown): Observable<ErrorBody | null> {
  const body = error instanceof HttpErrorResponse && [401, 403].includes(error.status) ? error.error : null;
  return from(body instanceof Blob ? body.text().then(parse) : [parse(body)]);
}

function parse(body: unknown): ErrorBody | null {
  if (typeof body !== 'string') {
    return body && typeof body === 'object' ? body : null;
  }
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}
