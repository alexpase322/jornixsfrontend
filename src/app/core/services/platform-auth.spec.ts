import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { authInterceptor } from '../interceptors/auth-interceptor';
import { PlatformSignIn } from '../models/platform.models';
import { AuthService } from './auth';
import { PlatformAuthService } from './platform-auth';

const URL = `${environment.apiUrl}/platform/auth`;
const COMPANY_SESSION = `${btoa('{}')}.${btoa(JSON.stringify({ authorities: ['ROLE_ADMINISTRADOR'] }))}.x`;
const SIGN_IN: PlatformSignIn = {
  token: 'opaque', email: 'owner@example.test', recoveryCodes: null,
  expiresAt: new Date(Date.now() + 3_600_000).toISOString().slice(0, 19),
};

describe('PlatformAuthService', () => {
  let service: PlatformAuthService;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(PlatformAuthService);
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  const calls: [string, (api: PlatformAuthService) => Observable<unknown>, string, string, unknown][] = [
    ['login', api => api.login('a@b.test', 'secret'), 'POST', '/login', { email: 'a@b.test', password: 'secret' }],
    ['setupTotp', api => api.setupTotp('c'), 'POST', '/totp/setup', { challenge: 'c' }],
    ['verifyTotp', api => api.verifyTotp('c', '123456'), 'POST', '/totp/verify', { challenge: 'c', code: '123456' }],
    ['requestPassword', api => api.requestPassword('a@b.test'), 'POST', '/password/request', { email: 'a@b.test' }],
    ['resetPassword', api => api.resetPassword('t', 'long enough one'), 'POST', '/password/reset', { token: 't', newPassword: 'long enough one' }],
    ['me', api => api.me(), 'GET', '/me', null],
    ['getSessions', api => api.getSessions(), 'GET', '/sessions', null],
    ['revokeSession', api => api.revokeSession(4), 'DELETE', '/sessions/4', null],
    ['renewRecoveryCodes', api => api.renewRecoveryCodes('123456'), 'POST', '/recovery-codes', { code: '123456' }],
    ['resetTotp', api => api.resetTotp('123456'), 'POST', '/totp/reset', { code: '123456' }],
  ];

  for (const [name, call, method, path, body] of calls) {
    it(`${name} follows the contract`, () => {
      call(service).subscribe();
      const req = http.expectOne(item => item.url === URL + path);
      expect(req.request.method).toBe(method);
      expect(req.request.body).toEqual(body);
      req.flush(null);
    });
  }

  it('does not open the session by itself after the code', () => {
    service.verifyTotp('c', '123456').subscribe();
    http.expectOne(`${URL}/totp/verify`).flush({ ...SIGN_IN, recoveryCodes: ['a'] });
    expect(service.isSignedIn()).toBeFalse();
    expect(sessionStorage.length).toBe(0);
  });

  it('never touches the session of a company', () => {
    localStorage.setItem('auth_token', COMPANY_SESSION);
    service.openSession(SIGN_IN);
    expect(service.isSignedIn()).toBeTrue();
    expect(service.email()).toBe('owner@example.test');
    expect(TestBed.inject(AuthService).getToken()).toBe(COMPANY_SESSION);
    expect(localStorage.getItem('auth_token')).toBe(COMPANY_SESSION);
  });

  it('signs out at once, with the token of the session it closes, and drops the view', () => {
    service.openSession(SIGN_IN);
    sessionStorage.setItem('view_as_token', 'view');
    localStorage.setItem('auth_token', COMPANY_SESSION);
    service.signOut();

    expect(service.isSignedIn()).toBeFalse();
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('auth_token')).toBe(COMPANY_SESSION);
    expect(navigate).toHaveBeenCalledWith(['/platform/login']);

    const req = http.expectOne(`${URL}/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer opaque');
    req.flush({ code: 'PLATFORM_SIGN_IN', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('leaves the panel when the authenticator is removed, not when it could not be removed', () => {
    service.openSession(SIGN_IN);
    sessionStorage.setItem('view_as_token', 'view');
    localStorage.setItem('auth_token', COMPANY_SESSION);
    service.resetTotp('000000').subscribe({ error: () => {} });
    http.expectOne(`${URL}/totp/reset`).flush({ code: 'BAD_CODE', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    expect(service.isSignedIn()).toBeTrue();
    expect(navigate).not.toHaveBeenCalled();

    service.resetTotp('123456').subscribe();
    const req = http.expectOne(`${URL}/totp/reset`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer opaque');
    req.flush(null);
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('auth_token')).toBe(COMPANY_SESSION);
    expect(navigate).toHaveBeenCalledOnceWith(['/platform/login']);
  });

  it('forgets the session of this tab when the password changes, not when it could not be changed', () => {
    service.openSession(SIGN_IN);
    service.resetPassword('bad', 'long enough one').subscribe({ error: () => {} });
    http.expectOne(`${URL}/password/reset`).flush({ code: 'BAD_TOKEN', message: 'x' }, { status: 400, statusText: 'Bad' });
    expect(service.isSignedIn()).toBeTrue();
    service.resetPassword('good', 'long enough one').subscribe();
    http.expectOne(`${URL}/password/reset`).flush(null);
    expect(service.isSignedIn()).toBeFalse();
  });
});
