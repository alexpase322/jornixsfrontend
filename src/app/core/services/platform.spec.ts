import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UserSearch } from '../models/platform.models';
import { PlatformService } from './platform';

const WHY = 'Asked by phone';

describe('PlatformService', () => {
  let service: PlatformService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlatformService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const company = { companyName: 'Acme', address: '1 Main St', phoneNumber: '305', ein: null, reason: WHY };
  const search: UserSearch = { q: 'ana', companyId: null, role: 'ALL', status: 'ACTIVE', page: 0, size: 25 };
  const invitation = { email: 'a@b.test', priceId: 'price_1', freeAccessUntil: '2027-01-31', reason: WHY };

  const calls: [string, (api: PlatformService) => Observable<unknown>, string, string, unknown][] = [
    ['getOverview', api => api.getOverview(), 'GET', '/overview', null],
    ['getCompanies', api => api.getCompanies(), 'GET', '/companies', null],
    ['getCompany', api => api.getCompany(7), 'GET', '/companies/7', null],
    ['updateCompany', api => api.updateCompany(7, company), 'PUT', '/companies/7', company],
    ['suspendCompany', api => api.suspendCompany(7, WHY), 'POST', '/companies/7/suspend', { reason: WHY }],
    ['reactivateCompany', api => api.reactivateCompany(7, WHY), 'POST', '/companies/7/reactivate', { reason: WHY }],
    ['setFreeAccess', api => api.setFreeAccess(7, '2027-01-31', WHY), 'PUT', '/companies/7/free-access', { until: '2027-01-31', reason: WHY }],
    ['setFreeAccess (end)', api => api.setFreeAccess(7, null, WHY), 'PUT', '/companies/7/free-access', { until: null, reason: WHY }],
    ['addNote', api => api.addNote(7, 'Called them'), 'POST', '/companies/7/notes', { text: 'Called them' }],
    ['deleteNote', api => api.deleteNote(3), 'DELETE', '/notes/3', null],
    ['viewAs', api => api.viewAs(7, WHY), 'POST', '/companies/7/view-as', { reason: WHY }],
    ['getSubscription', api => api.getSubscription(7), 'GET', '/companies/7/subscription', null],
    ['syncSubscription', api => api.syncSubscription(7), 'POST', '/companies/7/subscription/sync', {}],
    ['changePlan', api => api.changePlan(7, 'price_2', WHY), 'POST', '/companies/7/subscription/change-plan', { priceId: 'price_2', reason: WHY }],
    ['cancelSubscription', api => api.cancelSubscription(7, WHY), 'POST', '/companies/7/subscription/cancel', { reason: WHY }],
    ['resumeSubscription', api => api.resumeSubscription(7, WHY), 'POST', '/companies/7/subscription/resume', { reason: WHY }],
    ['extendTrial', api => api.extendTrial(7, '2027-01-31', WHY), 'POST', '/companies/7/subscription/extend-trial', { until: '2027-01-31', reason: WHY }],
    ['linkSubscription', api => api.linkSubscription(7, 'sub_1', WHY), 'POST', '/companies/7/subscription/link', { subscriptionId: 'sub_1', reason: WHY }],
    ['getPlans', api => api.getPlans(), 'GET', '/plans', null],
    ['searchUsers', api => api.searchUsers(search), 'POST', '/users/search', search],
    ['sendPasswordReset', api => api.sendPasswordReset(5, WHY), 'POST', '/users/5/password-reset', { reason: WHY }],
    ['activateUser', api => api.activateUser(5, WHY), 'POST', '/users/5/activate', { reason: WHY }],
    ['deactivateUser', api => api.deactivateUser(5, WHY), 'POST', '/users/5/deactivate', { reason: WHY }],
    ['signOutPhones', api => api.signOutPhones(5, WHY), 'POST', '/users/5/sign-out-phones', { reason: WHY }],
    ['resendUserInvitation', api => api.resendUserInvitation(5, WHY), 'POST', '/users/5/resend-invitation', { reason: WHY }],
    ['changeUserEmail', api => api.changeUserEmail(5, 'new@b.test', WHY), 'PUT', '/users/5/email', { email: 'new@b.test', reason: WHY }],
    ['getInvitations', api => api.getInvitations(), 'GET', '/invitations', null],
    ['createInvitation', api => api.createInvitation(invitation), 'POST', '/invitations', invitation],
    ['resendInvitation', api => api.resendInvitation(9, WHY), 'POST', '/invitations/9/resend', { reason: WHY }],
    ['cancelInvitation', api => api.cancelInvitation(9, WHY), 'POST', '/invitations/9/cancel', { reason: WHY }],
    ['getUnlinkedSubscriptions', api => api.getUnlinkedSubscriptions(), 'GET', '/stripe/unlinked', null],
    ['inviteUnlinked', api => api.inviteUnlinked('sub_1', WHY), 'POST', '/stripe/unlinked/invite', { subscriptionId: 'sub_1', reason: WHY }],
    ['getPayments', api => api.getPayments({ page: 0, size: 25 }), 'GET', '/payments?page=0&size=25', null],
    ['getPayments (filters)', api => api.getPayments({ from: '2026-11-01', to: '2026-11-30', status: 'failed', companyId: 7, page: 1, size: 50 }), 'GET',
      '/payments?from=2026-11-01&to=2026-11-30&status=failed&companyId=7&page=1&size=50', null],
    ['getPayments (empty filters)', api => api.getPayments({ from: '', to: null, status: undefined, companyId: null, page: 0, size: 25 }), 'GET',
      '/payments?page=0&size=25', null],
    ['getStripeEvents', api => api.getStripeEvents({ status: 'FAILED', page: 0, size: 25 }), 'GET', '/stripe-events?status=FAILED&page=0&size=25', null],
    ['retryStripeEvent', api => api.retryStripeEvent(11), 'POST', '/stripe-events/11/retry', {}],
    ['getAudit', api => api.getAudit({ source: 'PLATFORM', companyId: 7, from: '2026-11-01', to: null, page: 0, size: 25 }), 'GET',
      '/audit?source=PLATFORM&companyId=7&from=2026-11-01&page=0&size=25', null],
    ['getHealth', api => api.getHealth(), 'GET', '/health', null],
    ['sendTestEmail', api => api.sendTestEmail(), 'POST', '/health/test-email', {}],
    ['getDataChecks', api => api.getDataChecks(), 'GET', '/data-checks', null],
  ];

  for (const [name, call, method, path, body] of calls) {
    it(`${name} follows the contract`, () => {
      call(service).subscribe();
      const req = http.expectOne(`${environment.apiUrl}/platform${path}`);
      expect(req.request.method).toBe(method);
      expect(req.request.body).toEqual(body);
      req.flush(null);
    });
  }
});
