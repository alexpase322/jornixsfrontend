import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { PlatformResetPasswordComponent } from './reset-password';

const URL = `${environment.apiUrl}/platform/auth/password/reset`;

describe('PlatformResetPasswordComponent', () => {
  let fixture: ComponentFixture<PlatformResetPasswordComponent>;
  let http: HttpTestingController;
  let replaceState: jasmine.Spy;

  function open(token?: string): void {
    TestBed.configureTestingModule({
      imports: [PlatformResetPasswordComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    replaceState = spyOn(TestBed.inject(Location), 'replaceState');
    fixture = TestBed.createComponent(PlatformResetPasswordComponent);
    fixture.detectChanges();
  }

  function save(password: string, repeated = password): void {
    fixture.componentInstance.form.setValue({ password, repeated });
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function text(): string {
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  beforeEach(() => sessionStorage.clear());
  afterEach(() => http.verify());

  it('takes the token out of the address and saves the password', () => {
    open('one-use');
    expect(replaceState).toHaveBeenCalledOnceWith('/platform/reset-password');
    save('twelve chars');
    const req = http.expectOne(URL);
    expect(req.request.body).toEqual({ token: 'one-use', newPassword: 'twelve chars' });
    req.flush(null);
    expect(text()).toContain('The password was saved.');
  });

  it('refuses short and different passwords', () => {
    open('one-use');
    save('eleven char');
    expect(text()).toContain('at least 12 characters');
    save('twelve chars', 'twelve charz');
    expect(text()).toContain('are not the same');
    http.expectNone(URL);
  });

  it('shows that the link no longer works', async () => {
    open('used');
    save('twelve chars');
    http.expectOne(URL).flush({ code: 'BAD_TOKEN', message: 'The link no longer works.' }, { status: 400, statusText: 'Bad' });
    await new Promise(resolve => setTimeout(resolve));
    expect(text()).toContain('The link no longer works.');
  });

  it('needs the link', () => {
    open();
    expect(text()).toContain('opens from the link');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });
});
