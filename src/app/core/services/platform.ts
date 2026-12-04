import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuditRow, AuditSearch, CreateInvitationRequest, DataCheck, Paged, PaymentPage, PaymentSearch,
  PlatformCompanyDetail, PlatformCompanyRow, PlatformHealth, PlatformInvitation, PlatformOverview, PlatformPlan,
  PlatformSubscription, PlatformUser, StripeEventRow, StripeEventSearch, UnlinkedSubscriptions, UpdateCompanyRequest,
  UserSearch, ViewAsGrant
} from '../models/platform.models';

/** Data and actions of the platform panel. Every action on a customer carries the reason for it. */
@Injectable({
  providedIn: 'root'
})
export class PlatformService {
  private readonly PLATFORM_URL = `${environment.apiUrl}/platform`;
  private http = inject(HttpClient);

  // --- Overview ---

  getOverview(): Observable<PlatformOverview> {
    return this.http.get<PlatformOverview>(`${this.PLATFORM_URL}/overview`);
  }

  // --- Companies ---

  getCompanies(): Observable<PlatformCompanyRow[]> {
    return this.http.get<PlatformCompanyRow[]>(`${this.PLATFORM_URL}/companies`);
  }

  getCompany(id: number): Observable<PlatformCompanyDetail> {
    return this.http.get<PlatformCompanyDetail>(this.company(id));
  }

  updateCompany(id: number, data: UpdateCompanyRequest): Observable<void> {
    return this.http.put<void>(this.company(id), data);
  }

  suspendCompany(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.company(id)}/suspend`, { reason });
  }

  reactivateCompany(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.company(id)}/reactivate`, { reason });
  }

  /** null ends the free access. */
  setFreeAccess(id: number, until: string | null, reason: string): Observable<void> {
    return this.http.put<void>(`${this.company(id)}/free-access`, { until, reason });
  }

  addNote(companyId: number, text: string): Observable<void> {
    return this.http.post<void>(`${this.company(companyId)}/notes`, { text });
  }

  deleteNote(noteId: number): Observable<void> {
    return this.http.delete<void>(`${this.PLATFORM_URL}/notes/${noteId}`);
  }

  /** Pass the answer to AuthService.startViewAs(). */
  viewAs(companyId: number, reason: string): Observable<ViewAsGrant> {
    return this.http.post<ViewAsGrant>(`${this.company(companyId)}/view-as`, { reason });
  }

  // --- Subscription of a company ---

  getSubscription(companyId: number): Observable<PlatformSubscription> {
    return this.http.get<PlatformSubscription>(`${this.company(companyId)}/subscription`);
  }

  syncSubscription(companyId: number): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'sync', {});
  }

  changePlan(companyId: number, priceId: string, reason: string): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'change-plan', { priceId, reason });
  }

  cancelSubscription(companyId: number, reason: string): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'cancel', { reason });
  }

  resumeSubscription(companyId: number, reason: string): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'resume', { reason });
  }

  extendTrial(companyId: number, until: string, reason: string): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'extend-trial', { until, reason });
  }

  linkSubscription(companyId: number, subscriptionId: string, reason: string): Observable<PlatformSubscription> {
    return this.subscriptionAction(companyId, 'link', { subscriptionId, reason });
  }

  getPlans(): Observable<PlatformPlan[]> {
    return this.http.get<PlatformPlan[]>(`${this.PLATFORM_URL}/plans`);
  }

  // --- Users ---

  searchUsers(search: UserSearch): Observable<Paged<PlatformUser>> {
    return this.http.post<Paged<PlatformUser>>(`${this.PLATFORM_URL}/users/search`, search);
  }

  sendPasswordReset(userId: number, reason: string): Observable<void> {
    return this.userAction(userId, 'password-reset', reason);
  }

  activateUser(userId: number, reason: string): Observable<void> {
    return this.userAction(userId, 'activate', reason);
  }

  deactivateUser(userId: number, reason: string): Observable<void> {
    return this.userAction(userId, 'deactivate', reason);
  }

  signOutPhones(userId: number, reason: string): Observable<void> {
    return this.userAction(userId, 'sign-out-phones', reason);
  }

  resendUserInvitation(userId: number, reason: string): Observable<void> {
    return this.userAction(userId, 'resend-invitation', reason);
  }

  changeUserEmail(userId: number, email: string, reason: string): Observable<void> {
    return this.http.put<void>(`${this.PLATFORM_URL}/users/${userId}/email`, { email, reason });
  }

  // --- Companies that have not registered yet ---

  getInvitations(): Observable<PlatformInvitation[]> {
    return this.http.get<PlatformInvitation[]>(`${this.PLATFORM_URL}/invitations`);
  }

  /** Invites a company that does not pay until the given date. */
  createInvitation(data: CreateInvitationRequest): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/invitations`, data);
  }

  resendInvitation(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/invitations/${id}/resend`, { reason });
  }

  cancelInvitation(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/invitations/${id}/cancel`, { reason });
  }

  getUnlinkedSubscriptions(): Observable<UnlinkedSubscriptions> {
    return this.http.get<UnlinkedSubscriptions>(`${this.PLATFORM_URL}/stripe/unlinked`);
  }

  inviteUnlinked(subscriptionId: string, reason: string): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/stripe/unlinked/invite`, { subscriptionId, reason });
  }

  // --- Payments, Stripe events, audit ---

  getPayments(search: PaymentSearch): Observable<PaymentPage> {
    return this.http.get<PaymentPage>(`${this.PLATFORM_URL}/payments`, { params: this.params({ ...search }) });
  }

  getStripeEvents(search: StripeEventSearch): Observable<Paged<StripeEventRow>> {
    return this.http.get<Paged<StripeEventRow>>(`${this.PLATFORM_URL}/stripe-events`, { params: this.params({ ...search }) });
  }

  retryStripeEvent(id: number): Observable<StripeEventRow> {
    return this.http.post<StripeEventRow>(`${this.PLATFORM_URL}/stripe-events/${id}/retry`, {});
  }

  getAudit(search: AuditSearch): Observable<Paged<AuditRow>> {
    return this.http.get<Paged<AuditRow>>(`${this.PLATFORM_URL}/audit`, { params: this.params({ ...search }) });
  }

  // --- System ---

  getHealth(): Observable<PlatformHealth> {
    return this.http.get<PlatformHealth>(`${this.PLATFORM_URL}/health`);
  }

  sendTestEmail(): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/health/test-email`, {});
  }

  getDataChecks(): Observable<DataCheck[]> {
    return this.http.get<DataCheck[]>(`${this.PLATFORM_URL}/data-checks`);
  }

  // --- Helpers ---

  private company(id: number): string {
    return `${this.PLATFORM_URL}/companies/${id}`;
  }

  private subscriptionAction(companyId: number, action: string, body: object): Observable<PlatformSubscription> {
    return this.http.post<PlatformSubscription>(`${this.company(companyId)}/subscription/${action}`, body);
  }

  private userAction(userId: number, action: string, reason: string): Observable<void> {
    return this.http.post<void>(`${this.PLATFORM_URL}/users/${userId}/${action}`, { reason });
  }

  /** Filters left empty are not sent. */
  private params(values: Record<string, string | number | null | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(values)) {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(name, value);
      }
    }
    return params;
  }
}
