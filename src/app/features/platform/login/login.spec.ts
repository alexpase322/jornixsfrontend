import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { PlatformSignIn } from '../../../core/models/platform.models';
import { PlatformLoginComponent } from './login';

const URL = `${environment.apiUrl}/platform/auth`;
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const COMPANY_SESSION = `${btoa('{}')}.${btoa(JSON.stringify({ authorities: ['ROLE_ADMINISTRADOR'] }))}.x`;
const LATER = new Date(Date.now() + 3_600_000).toISOString().slice(0, 19);

describe('PlatformLoginComponent', () => {
  let fixture: ComponentFixture<PlatformLoginComponent>;
  let component: PlatformLoginComponent;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  function open(next?: string): void {
    TestBed.configureTestingModule({
      imports: [PlatformLoginComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(next ? { next } : {}) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(PlatformLoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function find<T extends Element>(selector: string): T | null {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector);
  }

  function text(): string {
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  function type(selector: string, value: string): void {
    const input = find<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function click(label: string): void {
    fixture.detectChanges();
    const all: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const button = all.find(item => item.textContent!.includes(label));
    if (!button) {
      throw new Error(`No button "${label}"`);
    }
    button.click();
    fixture.detectChanges();
  }

  /** Error messages are read with a promise. */
  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function password(setupRequired = false): void {
    type('#email', 'owner@example.test');
    type('#password', 'a long password');
    click('Continue');
    const req = http.expectOne(`${URL}/login`);
    expect(req.request.body).toEqual({ email: 'owner@example.test', password: 'a long password' });
    req.flush({ challenge: 'ch', expiresAt: LATER, setupRequired });
    fixture.detectChanges();
  }

  function answer(recoveryCodes: string[] | null): PlatformSignIn {
    return { token: 'opaque', expiresAt: LATER, email: 'owner@example.test', recoveryCodes };
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('signs in with password and code', () => {
    localStorage.setItem('auth_token', COMPANY_SESSION);
    open('/platform/companies/7');
    password();
    expect(component.passwordForm.value.password).toBe('');
    expect(sessionStorage.length).toBe(0);
    type('#code', '123 456');
    click('Sign in');
    const req = http.expectOne(`${URL}/totp/verify`);
    expect(req.request.body).toEqual({ challenge: 'ch', code: '123456' });
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush(answer(null));
    expect(sessionStorage.getItem('platform_token')).toBe('opaque');
    expect(navigate).toHaveBeenCalledOnceWith('/platform/companies/7');
    expect(localStorage.getItem('auth_token')).toBe(COMPANY_SESSION);
  });

  it('sends nothing without e-mail and password, and only once', () => {
    open();
    click('Continue');
    expect(text()).toContain('Enter a valid e-mail address.');
    type('#email', 'owner@example.test');
    type('#password', 'x');
    component.submitPassword();
    component.submitPassword();
    http.expectOne(`${URL}/login`).flush({ challenge: 'ch', expiresAt: LATER, setupRequired: false });
  });

  for (const [status, code, message] of [[401, 'BAD_LOGIN', 'Wrong e-mail or password.'], [429, 'TOO_MANY_ATTEMPTS', 'Wait 15 minutes.']] as const) {
    it(`shows why the password was refused (${code})`, async () => {
      open();
      type('#email', 'owner@example.test');
      type('#password', 'wrong');
      click('Continue');
      http.expectOne(`${URL}/login`).flush({ code, message }, { status, statusText: 'No' });
      await settle();
      expect(text()).toContain(message);
      expect(component.step()).toBe('password');
      expect(component.busy()).toBeFalse();
      expect(navigate).not.toHaveBeenCalled();
      expect(sessionStorage.length).toBe(0);
    });
  }

  it('asks again after a wrong code, and from the start when the challenge is over', async () => {
    open();
    password();
    type('#code', '000000');
    click('Sign in');
    http.expectOne(`${URL}/totp/verify`).flush({ code: 'BAD_CODE', message: 'Wrong code.' }, { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(text()).toContain('Wrong code.');
    expect(component.step()).toBe('code');
    expect(component.codeForm.value.code).toBe('');

    type('#code', '000001');
    click('Sign in');
    http.expectOne(`${URL}/totp/verify`).flush({ code: 'CHALLENGE_EXPIRED', message: 'Sign in again.' }, { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(component.step()).toBe('password');
    expect(text()).toContain('Sign in again.');
    expect(sessionStorage.length).toBe(0);
  });

  it('accepts a recovery code as it was written', () => {
    open();
    password();
    click('Use a recovery code');
    expect(text()).toContain('recovery codes you saved');
    type('#code', ' abcd-efgh ');
    click('Sign in');
    const req = http.expectOne(`${URL}/totp/verify`);
    expect(req.request.body.code).toBe('abcd-efgh');
    req.flush(answer(null));
    expect(navigate).toHaveBeenCalledOnceWith('/platform');
  });

  it('sets up the second step, and does not open the session until the recovery codes are kept', () => {
    open();
    password(true);
    const setup = http.expectOne(`${URL}/totp/setup`);
    expect(setup.request.body).toEqual({ challenge: 'ch' });
    setup.flush({ secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/Jornixs', qrDataUri: PIXEL });
    expect(text()).toContain('JBSWY3DPEHPK3PXP');
    expect(find<HTMLImageElement>('img[alt^="Code to scan"]')!.src).toBe(PIXEL);
    expect(find('a[href^="otpauth:"]')).not.toBeNull();

    type('#code', '123456');
    click('Finish setup');
    http.expectOne(`${URL}/totp/verify`).flush(answer(['aaaa-1111', 'bbbb-2222']));
    expect(text()).toContain('aaaa-1111');
    expect(text()).toContain('bbbb-2222');
    expect(text()).not.toContain('JBSWY3DPEHPK3PXP');
    expect(sessionStorage.length).toBe(0);

    click('Open the panel');
    expect(navigate).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);

    find<HTMLInputElement>('input[type=checkbox]')!.click();
    click('Open the panel');
    expect(sessionStorage.getItem('platform_token')).toBe('opaque');
    expect(navigate).toHaveBeenCalledOnceWith('/platform');
    expect(component.recoveryCodes()).toEqual([]);
  });

  it('copies the key', async () => {
    open();
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    password(true);
    http.expectOne(`${URL}/totp/setup`).flush({ secret: 'KEY', otpauthUri: 'otpauth://x', qrDataUri: PIXEL });
    click('Copy key');
    await settle();
    expect(write).toHaveBeenCalledOnceWith('KEY');
    expect(text()).toContain('Copied');
  });

  describe('keyboard focus', () => {
    const focused = () => {
      fixture.detectChanges();
      return document.activeElement;
    };

    /** Rendered by itself after each event, as in the app: the focus moves after that render. */
    function openAsInTheApp(): void {
      open();
      fixture.autoDetectChanges();
    }

    it('stays where it is when the page opens', () => {
      openAsInTheApp();
      expect(fixture.nativeElement.contains(focused())).toBeFalse();
    });

    it('goes to the code, and back to the e-mail', () => {
      openAsInTheApp();
      password();
      expect(focused()).toBe(find('#code'));
      click('Start again');
      expect(focused()).toBe(find('#email'));
    });

    it('goes to the code of the setup, then to the title over the recovery codes', () => {
      openAsInTheApp();
      password(true);
      http.expectOne(`${URL}/totp/setup`).flush({ secret: 'KEY', otpauthUri: 'otpauth://x', qrDataUri: PIXEL });
      expect(focused()).toBe(find('#code'));
      type('#code', '123456');
      click('Finish setup');
      http.expectOne(`${URL}/totp/verify`).flush(answer(['aaaa-1111']));
      expect(focused()).toBe(find('h1'));
      expect(focused()!.textContent).toContain('Keep your recovery codes');
    });

    it('goes to the e-mail of the link, then to the title that says it was sent', () => {
      openAsInTheApp();
      type('#email', 'owner@example.test');
      click('Set or reset password');
      expect(focused()).toBe(find('#request-email'));
      click('Send the link');
      http.expectOne(`${URL}/password/request`).flush(null);
      expect(focused()).toBe(find('h1'));
      expect(focused()!.textContent).toContain('Check your e-mail');
    });

    it('does nothing when the page was left before the answer', () => {
      openAsInTheApp();
      type('#email', 'owner@example.test');
      type('#password', 'a long password');
      click('Continue');
      fixture.destroy();
      http.expectOne(`${URL}/login`).flush({ challenge: 'ch', expiresAt: LATER, setupRequired: false });
      TestBed.tick();
      expect(component.step()).toBe('code');
    });
  });

  it('does not leave a step while it is being checked', async () => {
    const button = (label: string) => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))
      .find(item => item.textContent!.trim() === label)!;
    open();
    type('#email', 'owner@example.test');
    type('#password', 'a long password');
    click('Continue');
    expect(button('Set or reset password').disabled).toBeTrue();
    click('Set or reset password');
    http.expectOne(`${URL}/login`).flush({ challenge: 'ch', expiresAt: LATER, setupRequired: false });
    expect(component.step()).toBe('code');
    type('#code', '000000');
    expect(button('Start again').disabled).toBeFalse();
    click('Sign in');
    expect(button('Start again').disabled).toBeTrue();
    http.expectOne(`${URL}/totp/verify`).flush({ code: 'BAD_CODE', message: 'Wrong code.' }, { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(button('Start again').disabled).toBeFalse();

    click('Start again');
    expect(button('Set or reset password').disabled).toBeFalse();
    password(true);
    http.expectOne(`${URL}/totp/setup`).flush({ secret: 'KEY', otpauthUri: 'otpauth://x', qrDataUri: PIXEL });
    type('#code', '123456');
    click('Finish setup');
    expect(button('Start again').disabled).toBeTrue();
    http.expectOne(`${URL}/totp/verify`).flush(answer(['aaaa-1111']));
    expect(text()).toContain('aaaa-1111');
  });

  it('asks for the link to set the password, and says the same for any address', () => {
    open();
    type('#email', 'someone@example.test');
    click('Set or reset password');
    expect(component.requestForm.value.email).toBe('someone@example.test');
    click('Send the link');
    const req = http.expectOne(`${URL}/password/request`);
    expect(req.request.body).toEqual({ email: 'someone@example.test' });
    req.flush(null);
    expect(text()).toContain('If that address can use this panel');
  });
});
