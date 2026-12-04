import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { ViewAsGrant } from '../models/platform.models';
import { AuthService } from './auth';

@Component({ template: '' })
class Page {}

function jwt(role: string, seconds = 3600): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${part({ alg: 'none' })}.${part({ authorities: [role], exp: Math.floor(Date.now() / 1000) + seconds })}.x`;
}

const GRANT: ViewAsGrant = {
  token: 'view-token',
  expiresAt: new Date(Date.now() + 1_800_000).toISOString().slice(0, 19),
  companyId: 7,
  companyName: 'Acme',
  adminName: 'Ana Ruiz',
};

describe('AuthService', () => {
  const WORKER = jwt('ROLE_TRABAJADOR');

  function create(): AuthService {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Page }])]
    });
    return TestBed.inject(AuthService);
  }

  function nextTask(): Promise<unknown> {
    return new Promise(resolve => setTimeout(resolve));
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should be created', () => {
    expect(create()).toBeTruthy();
  });

  describe('view as company', () => {
    it('takes precedence in this tab and opens the dashboard', () => {
      localStorage.setItem('auth_token', WORKER);
      const service = create();
      expect(service.userRole()).toBe('ROLE_TRABAJADOR');

      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      service.startViewAs(GRANT);

      expect(service.getToken()).toBe('view-token');
      expect(service.sessionToken()).toBe(WORKER);
      expect(service.userRole()).toBe('ROLE_ADMINISTRADOR');
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.viewAs()).toEqual({ expiresAt: GRANT.expiresAt, companyId: 7, companyName: 'Acme', adminName: 'Ana Ruiz' });
      expect(navigate).toHaveBeenCalledWith(['/admin/dashboard']);
      expect(localStorage.getItem('auth_token')).toBe(WORKER);
      expect(localStorage.getItem('role')).toBe('ROLE_TRABAJADOR');
      expect(sessionStorage.getItem('view_as')).not.toContain('view-token');
    });

    it('survives a reload of the tab, whatever the session of this browser is', () => {
      sessionStorage.setItem('view_as_token', 'view-token');
      sessionStorage.setItem('view_as', JSON.stringify({ expiresAt: GRANT.expiresAt, companyId: 7, companyName: 'Acme', adminName: 'Ana Ruiz' }));
      localStorage.setItem('auth_token', WORKER);
      const service = create();
      expect(service.viewAs()?.companyName).toBe('Acme');
      expect(service.getToken()).toBe('view-token');
      expect(localStorage.getItem('auth_token')).toBe(WORKER);
      expect(localStorage.getItem('role')).toBe('ROLE_TRABAJADOR');
    });

    it('needs both the token and what it opens', () => {
      sessionStorage.setItem('view_as', JSON.stringify(GRANT));
      const service = create();
      expect(service.viewAs()).toBeNull();
      expect(service.isAuthenticated()).toBeFalse();
    });

    it('is ignored when what is stored is broken', () => {
      sessionStorage.setItem('view_as_token', 'view-token');
      sessionStorage.setItem('view_as', '{broken');
      localStorage.setItem('auth_token', WORKER);
      const service = create();
      expect(service.viewAs()).toBeNull();
      expect(service.getToken()).toBe(WORKER);
    });

    it('never gives its token to the scan page', () => {
      const service = create();
      service.startViewAs(GRANT);
      expect(service.workerToken()).toBeNull();
      localStorage.setItem('auth_token', WORKER);
      expect(service.workerToken()).toBe(WORKER);
    });

    it('goes on when the session of this browser expires', () => {
      const service = create();
      service.startViewAs(GRANT);
      localStorage.setItem('auth_token', jwt('ROLE_TRABAJADOR', -1));
      expect(service.workerToken()).toBeNull();
      expect(service.isAuthenticated()).toBeTrue();
      expect(service.userRole()).toBe('ROLE_ADMINISTRADOR');
      expect(service.getToken()).toBe('view-token');
    });

    it('exits to the company of the panel and gives back the session', async () => {
      localStorage.setItem('auth_token', WORKER);
      const service = create();
      const router = TestBed.inject(Router);
      service.startViewAs(GRANT);
      await router.navigateByUrl('/admin/dashboard');
      service.exitViewAs();
      expect(sessionStorage.length).toBe(0);
      expect(service.getToken()).toBeNull();
      await nextTask();
      expect(router.url).toBe('/platform/companies/7');
      expect(service.viewAs()).toBeNull();
      expect(service.getToken()).toBe(WORKER);
      expect(service.userRole()).toBe('ROLE_TRABAJADOR');
      expect(localStorage.getItem('auth_token')).toBe(WORKER);
    });

    it('logging out only ends the view', async () => {
      localStorage.setItem('auth_token', WORKER);
      const service = create();
      service.startViewAs(GRANT);
      service.logout();
      await nextTask();
      expect(service.viewAs()).toBeNull();
      expect(localStorage.getItem('auth_token')).toBe(WORKER);
      expect(service.isAuthenticated()).toBeTrue();

      service.logout();
      expect(localStorage.getItem('auth_token')).toBeNull();
    });

    it('is over by its time, which is UTC', () => {
      const service = create();
      service.startViewAs(GRANT);
      expect(service.isViewAsOver()).toBeFalse();
      service.startViewAs({ ...GRANT, expiresAt: new Date(Date.now() - 1000).toISOString().slice(0, 19) });
      expect(service.isViewAsOver()).toBeTrue();
      service.dropViewAs();
      expect(service.isViewAsOver()).toBeFalse();
    });

    it('a new log in is used instead of the view', () => {
      const service = create();
      service.startViewAs(GRANT);
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      service.login({ email: 'a@b.test', password: 'x' }).subscribe();
      TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/auth/login`).flush({ token: WORKER });
      expect(service.viewAs()).toBeNull();
      expect(service.getToken()).toBe(WORKER);
      expect(sessionStorage.length).toBe(0);
    });

    it('a registration is used instead of the view', () => {
      const service = create();
      const http = TestBed.inject(HttpTestingController);
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

      service.startViewAs(GRANT);
      service.completeRegistration({} as any).subscribe();
      http.expectOne(`${environment.apiUrl}/auth/complete-registration`).flush({ token: WORKER });
      expect(service.getToken()).toBe(WORKER);

      const admin = jwt('ROLE_ADMINISTRADOR');
      service.startViewAs(GRANT);
      service.registerCompany({} as any).subscribe();
      http.expectOne(`${environment.apiUrl}/auth/register-company`).flush({ token: admin });
      expect(service.viewAs()).toBeNull();
      expect(service.getToken()).toBe(admin);
    });
  });
});
