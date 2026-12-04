import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth';
import { MainLayoutComponent } from './main-layout';

@Component({ template: '' })
class Page {}

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;
  let auth: AuthService;
  let router: Router;

  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  const OWN = `${part({ alg: 'none' })}.${part({ authorities: ['ROLE_ADMINISTRADOR'] })}.x`;

  function text(): string {
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  function button(label: string): HTMLButtonElement | undefined {
    fixture.detectChanges();
    return Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(item => item.textContent!.trim() === label);
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('auth_token', OWN);
    TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Page }])],
    });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(MainLayoutComponent);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  function view(): void {
    auth.startViewAs({
      token: 'view-token', expiresAt: new Date(Date.now() + 1_800_000).toISOString().slice(0, 19),
      companyId: 7, companyName: 'Acme', adminName: 'Ana Ruiz',
    });
  }

  it('looks as always for a company', () => {
    expect(text()).not.toContain('Viewing');
    expect(text()).toContain('Log out');
    expect(button('Exit')).toBeUndefined();
  });

  it('says which company is being viewed, and exits to the panel', async () => {
    view();
    expect(text()).toContain('Viewing Acme as Ana Ruiz · read only');
    expect(text()).toContain('W-2 Payroll');
    expect(text()).not.toContain('Log out');
    button('Exit')!.click();
    await fixture.whenStable();
    expect(router.url).toBe('/platform/companies/7');
    expect(auth.viewAs()).toBeNull();
    expect(text()).not.toContain('Viewing');
    expect(localStorage.getItem('auth_token')).toBe(OWN);
  });

  it('logging out while viewing is the same as exiting', async () => {
    view();
    fixture.componentInstance.logout();
    await fixture.whenStable();
    expect(auth.viewAs()).toBeNull();
    expect(router.url).toBe('/platform/companies/7');
    expect(localStorage.getItem('auth_token')).toBe(OWN);
  });
});
