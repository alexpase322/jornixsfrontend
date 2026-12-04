import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { aUser } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { PlatformUsersComponent } from './users';

describe('PlatformUsersComponent', () => {
  let page: TestPage;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PlatformUsersComponent);
    fixture.detectChanges();
    page = new TestPage(fixture, http);
  });

  afterEach(() => http.verify());

  it('searches the people of every company', () => {
    const items = [aUser(), aUser({ id: 4, fullName: 'Ana Ruiz', role: 'ADMIN', companyId: 8, companyName: 'Other Inc' })];
    const request = page.answer('POST', 'users/search', { items, page: 0, size: 25, total: 2 });
    expect(request.request.body).toEqual({ q: '', companyId: null, role: 'ALL', status: 'ALL', page: 0, size: 25 });
    expect(page.root.querySelector('h1')!.textContent).toBe('Users');
    expect(page.all('tbody a').map(link => link.getAttribute('href'))).toEqual(['/platform/companies/7', '/platform/companies/8']);
  });

  it('says why it could not be loaded', async () => {
    await page.refuse('POST', 'users/search', 'Try later.', 500);
    expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Try later.');
  });
});
