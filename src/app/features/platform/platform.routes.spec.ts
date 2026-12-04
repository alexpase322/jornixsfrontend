import { Component } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { authInterceptor } from '../../core/interceptors/auth-interceptor';
import { PlatformSession } from '../../core/services/platform-session';
import { platformRoutes } from './platform.routes';

@Component({ template: 'outside' })
class Outside {}

function inMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString().slice(0, 19);
}

describe('platform routes', () => {
  let harness: RouterTestingHarness;
  let router: Router;

  async function open(url: string): Promise<string> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return router.url;
  }

  function signIn(minutes = 60): void {
    TestBed.inject(PlatformSession).open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(minutes) });
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'platform', children: platformRoutes }, { path: '**', component: Outside }]),
      ],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  for (const url of ['/platform', '/platform/companies', '/platform/companies/7', '/platform/users', '/platform/billing', '/platform/audit', '/platform/system']) {
    it(`${url} needs the platform session`, async () => {
      await open(url);
      expect(router.parseUrl(router.url).queryParams['next']).toBe(url);
      expect(router.url.split('?')[0]).toBe('/platform/login');
    });

    it(`${url} opens with it`, async () => {
      signIn();
      expect(await open(url)).toBe(url);
      expect(harness.routeNativeElement!.textContent).toContain('owner@example.test');
    });
  }

  it('a company session, or the view of a company, opens nothing', async () => {
    const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
    localStorage.setItem('auth_token', `${part({ alg: 'none' })}.${part({ authorities: ['ROLE_ADMINISTRADOR'] })}.x`);
    sessionStorage.setItem('view_as_token', 'view');
    sessionStorage.setItem('view_as', JSON.stringify({ expiresAt: inMinutes(5), companyId: 7, companyName: 'Acme', adminName: 'Ana' }));
    expect(await open('/platform/companies')).toContain('/platform/login?next=');
    expect(localStorage.getItem('auth_token')).not.toBeNull();
  });

  it('an expired session is cleared', async () => {
    signIn(-1);
    expect(await open('/platform')).toContain('/platform/login');
    expect(sessionStorage.getItem('platform_token')).toBeNull();
  });

  it('an unknown address of the panel goes to the overview', async () => {
    signIn();
    expect(await open('/platform/nothing/here')).toBe('/platform');
  });

  it('goes back to where the session ended', async () => {
    signIn();
    expect(await open('/platform/login?next=%2Fplatform%2Fcompanies%2F7')).toBe('/platform/companies/7');
  });

  for (const next of ['https://evil.test', '//evil.test', '/admin/dashboard', '/platformx', '/platform/login?next=x']) {
    it(`does not follow ${next}`, async () => {
      signIn();
      expect(await open(`/platform/login?next=${encodeURIComponent(next)}`)).toBe('/platform');
    });
  }

  it('keeps its pages out of search engines, and only them', async () => {
    const meta = TestBed.inject(Meta);
    meta.updateTag({ name: 'robots', content: 'index, follow' });
    await open('/platform/login');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    await harness.navigateByUrl('/somewhere');
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    meta.removeTag('name="robots"');
  });

  it('signs out from the header', async () => {
    signIn();
    await open('/platform/users');
    const button = Array.from(harness.routeNativeElement!.querySelectorAll('button')).find(item => item.textContent!.includes('Sign out'))!;
    button.click();
    await harness.fixture.whenStable();
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/platform/auth/logout`).flush(null);
    expect(sessionStorage.getItem('platform_token')).toBeNull();
    expect(router.url).toBe('/platform/login');
  });

  it('marks the open section', async () => {
    signIn();
    await open('/platform/companies/7');
    harness.detectChanges();
    const active = Array.from(harness.routeNativeElement!.querySelectorAll('nav .is-active')).map(item => item.textContent);
    expect(active).toEqual(['Companies']);
  });
});
