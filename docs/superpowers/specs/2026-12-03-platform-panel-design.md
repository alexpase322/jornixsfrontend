# Platform panel (super admin)

Date: 2026-12-03. The owner asked for "un lugar donde pueda tener una vista completa de todo" and left the
features to the builder ("dejo a tu criterio las funcionalidades"). Everything below is the builder's call.

## Intent

One private place, above all companies, where the owner of Jornixs sees everything that happens on the platform and
fixes the customer problems that today need the database or Stripe: a customer paid and got no invitation, the link
expired, the administrator changed e-mail, a company must be suspended, a plan must change, "what do they see?".

## Non-goals / anti-goals

- Not a new role inside companies. No company user can ever become platform owner from inside the app.
- Not editing hours or payroll of a customer. Viewing a company is **read only**.
- No SSN, W-4, W-9, tax-form PDFs, pay-stub PDFs, password hashes or tokens in any platform screen or response.
- No refunds and no immediate cancellation: those stay in Stripe's dashboard (a link is given).
- Nothing an existing company sees may change, except what is written here.

## Approaches considered

A. New `ROLE_SUPER_ADMIN` in `users`. Cheapest, but `users.company_id` is NOT NULL, the PostgreSQL check constraint on
   `roles.role_name` rejects a new value, and it shares login and 24 h JWTs with customers.
B. **Own identity, own tables, own security chain (chosen).**
C. Separate application. Best isolation; a second deploy to maintain.

## Identity and security

- `platform_admins`: email (lower case, unique), password_hash (nullable), totp_secret_enc (nullable), totp_confirmed_at,
  totp_last_step, recovery_hashes, password_token_hash, password_token_expires_at, created_at, last_login_at.
- Allowed e-mails come from env `PLATFORM_ADMIN_EMAILS` (comma list, property `platform.admin.emails=${PLATFORM_ADMIN_EMAILS:}`).
  Rows are created at startup; an e-mail no longer listed cannot sign in nor use an open session. Empty = panel off.
- First access: "Set or reset password" on `/platform/login` e-mails a 30-minute one-use link (hash stored). Password ≥ 12.
- Login = password, then TOTP (RFC 6238, SHA-1, 6 digits, 30 s, ±1 step, each step usable once). First login forces
  TOTP setup (QR + key) and shows 10 one-use recovery codes once. Secret encrypted AES-GCM, key = HMAC-SHA256(JWT secret,
  fixed label).
- Limits: 10 failed passwords per e-mail / 15 min; a challenge lives 5 min and dies after 5 wrong codes, and wrong codes
  also count per admin (10 / 15 min). Same message for unknown e-mail and wrong password; constant-time.
- `platform_sessions`: opaque 256-bit token (SHA-256 stored), 8 h absolute, 30 min idle, revocable, ip + user agent.
  Password change revokes all sessions. Times UTC through the `Clock` bean.
- Own `SecurityFilterChain` `@Order(1)` with `securityMatcher("/api/platform/**")`: JSON 401 `PLATFORM_SIGN_IN` for missing
  or bad sessions; deny by default; public only `/api/platform/auth/login`, `/totp/setup`, `/totp/verify`,
  `/password/request`, `/password/reset`. `Cache-Control: no-store`. A company JWT is never accepted there and a platform
  token is never accepted elsewhere. No second UserDetailsService / AuthenticationManager / PasswordEncoder bean.
  Make sure neither JWT filter nor the platform filter is also registered as a servlet filter for the wrong paths.
- CORS unchanged (no PATCH, no new headers).
- `platform_audit` (append only, written in the same transaction as the action, never async): at, admin_email, action,
  company_id, company_name, target, reason, details, ip. Sign-ins, failures and view-as included. No secrets.
- New tables use String columns, never `@Enumerated`; new columns on old tables are nullable. No entity is ever
  returned as JSON; entities never logged (Lombok cycles).

## Company suspension

- `companies.suspended_at`, `suspended_reason` (nullable, `@JsonIgnore`). Subscription status is not touched.
- Administrators of a suspended company cannot sign in and their open sessions stop: 403 `COMPANY_SUSPENDED`, message
  "This account is suspended. Please contact Jornixs support." **Workers keep working**: they can still record time (buttons
  and scan) and read their pay stubs, because their employer owes those hours. Worker registration stops.
- Scheduled e-mails skip suspended companies. View-as still works.

## Free access

`companies.free_access_until` (date, nullable). While it is today or later, the login gate does not require an active
Stripe subscription. Same field on `registration_invitations`, copied at registration, so a company can be invited
without paying. Plan limits still apply.

## View as company (read only)

- `POST /companies/{id}/view-as {reason}` → JWT for the company's first active administrator, 30 min, claims
  `authorities`, `view_as` = platform session id, `view_as_company`. Audited. Dead when the platform session is revoked/expired.
- Enforced in the JWT filter, before any controller: method must be GET (HEAD refused), path must be in an allow-list
  (the administrator GET endpoints) and not in the deny list: `/api/admin/workers/*/w4/**`, `/api/admin/payroll/forms/*/pdf`,
  `/api/admin/payroll/paystubs/**`, `/api/admin/payroll/runs/*/paystubs/**`, `/api/admin/work-locations/*/sign/**`. Else 403
  `READ_ONLY`, "You are viewing this company. Nothing can be changed or downloaded here." POST preview endpoints are refused too.
- `/api/admin/company` masks EIN (last 4) and Stripe ids in view-as.
- Viewing never counts as the administrator's login.

## Stripe

- `StripeGateway` bean wraps every Stripe call used here (mockable; `localdev` profile gets an in-memory fake). Read periods with
  `Subscription.retrieve`, never from webhook payloads. Stripe failure → ApiException 502 `STRIPE_ERROR`, nothing saved locally.
- `PlanCatalog`: priceId ↔ plan name, interval, USD amount, worker limit. `AuthService` uses it (behaviour unchanged, constructor
  signature unchanged if possible).
- Webhook keeps answering 200 but every event is stored in `stripe_events` (event_id unique, type, object_id, customer_id, email,
  stripe_created_at, received_at, status PROCESSED|IGNORED|FAILED, error, attempts). A PROCESSED event is not processed
  again. Retry from the panel re-reads the event from Stripe. Recording must survive a rolled back processing.
- `payments` gains nullable `stripe_customer_id`, `paid_at`; a second delivery of the same succeeded invoice is not stored again.
  `invoice.payment_failed` is stored with status `failed` (amount due). Company = customer id, else admin e-mail.
- Checkout for an e-mail that already has an invitation: update it (new ids, plan, 7 days, new link) instead of failing.
- Registration stores `planPriceId` from the invitation and asks Stripe for the real status (fallback: ACTIVE as today).
  A subscription event for a customer with only an invitation is IGNORED with that explanation, not an error.
- Subscription events of another subscription id of the same customer do not overwrite a company whose own
  subscription is different and still running.
- Actions: sync, change plan (Stripe proration `create_prorations`, stated in the dialog), cancel at period end, resume,
  extend trial (future date, ≤ 60 days, only while trialing), link a subscription id (must exist, not used by another company).
- "Paid without account": live Stripe subscriptions (active/trialing/past_due) whose customer is neither a company nor an
  invitation, each with "Send invitation".

## HTTP contract (`/api/platform`, JSON, UTC `LocalDateTime` strings without offset, dates `yyyy-MM-dd`)

Errors `{message, code}`. Paged = `{items, page, size, total}` (page from 0, size ≤ 100). All mutations that change a customer
take `reason` (required, 3–300 chars) unless noted, and answer 204 unless noted.

Auth
- `POST /auth/login {email,password}` → `{challenge, expiresAt, setupRequired}`; 401 `BAD_LOGIN`, 429 `TOO_MANY_ATTEMPTS`
- `POST /auth/totp/setup {challenge}` → `{secret, otpauthUri, qrDataUri}` (only when setupRequired)
- `POST /auth/totp/verify {challenge, code}` → `{token, expiresAt, email, recoveryCodes: string[]|null}`; 401 `BAD_CODE` / `CHALLENGE_EXPIRED`.
  `code` may be a recovery code.
- `POST /auth/password/request {email}` → 204 always; `POST /auth/password/reset {token,newPassword}` → 204, 400 `BAD_TOKEN`
- `GET /auth/me` → `{email, expiresAt, recoveryCodesLeft}`; `POST /auth/logout`
- `GET /auth/sessions` → `[{id, createdAt, lastUsedAt, ip, userAgent, current}]`; `DELETE /auth/sessions/{id}`
- `POST /auth/recovery-codes {code}` → `{recoveryCodes}`
- `POST /auth/totp/reset {code}` → 204 (signed in; app code or recovery code): removes the authenticator and closes every session;
  the next sign-in sets up a new one. Added after review, for a lost or stolen phone.

Overview
- `GET /overview` → `{ companies:{total,active,trialing,pastDue,canceled,inactive,suspended,freeAccess}, people:{workers,activeWorkers,invitedWorkers,administrators},
  week:{punches, workersPunching, companiesPunching}, money:{estimatedMrr, unknownPlan, paidThisMonth, paidLastMonth, failedThisMonth},
  signups:[{month:'2026-12', count}] (12), revenue:[{month, amount}] (12, USD), attention:[{code, severity:'danger'|'warning'|'info', title, detail, companyId|null, link|null}],
  recent:[{at, kind, title, companyId|null, companyName|null}] (20) }`. MRR counts ACTIVE and PAST_DUE by known price id.
  Attention: failed Stripe events, past due, canceled but used, trial ending ≤3 days (local knowledge only), no punch in 14 days,
  over plan, expired invitations, failed payments, suspended, no administrator able to sign in.

Companies
- `GET /companies` → rows `[{id,name,plan,planPriceId,subscriptionStatus,suspendedAt,freeAccessUntil,createdAt,timeZone,workersTotal,workersActive,workersInvited,
  workerLimit|null,administrators,workplaces,lastPunchAt,weekPunches,weekWorkers,lastPayDate,payrollRuns,openAlerts,pendingTimesheets,estimatedMonthly|null}]`
- `GET /companies/{id}` → `{company: row + {address,phoneNumber,einLast4,suspendedReason,stripeCustomerId,stripeSubscriptionId,logoUrl},
  administrators:[{id,fullName,email,active,createdAt,lastLoginAt}], workplaces:[{id,name,address,workers}], payrollRuns:[{id,periodStart,periodEnd,payDate,employees,grossPay,netPay}] (10),
  alerts:{open, staleShifts:[{workerName,since,workplaceName}]}, hoursThisWeek, notes:[{id,at,adminEmail,text}], payments:[PaymentRow] (12), audit:[AuditRow] (20)}`
- `PUT /companies/{id} {companyName,address,phoneNumber,ein|null (null = unchanged),reason}`; 409 `EIN_IN_USE`
- `POST /companies/{id}/suspend {reason}` · `POST /companies/{id}/reactivate {reason}` · `PUT /companies/{id}/free-access {until|null,reason}`
- `POST /companies/{id}/notes {text}` (≤2000, no reason) · `DELETE /notes/{id}` (no reason)
- `POST /companies/{id}/view-as {reason}` → `{token, expiresAt, companyId, companyName, adminName}`; 409 `NO_ADMIN`
- `GET /companies/{id}/subscription` → `{linked, available, error|null, status, planName, priceId, interval:'month'|'year'|null, amount, currency, currentPeriodEnd, trialEnd, cancelAtPeriodEnd,
  dashboardUrl, invoices:[{id,number,date,amount,currency,status,hostedUrl}] (12)}` (Stripe down → available:false, 200)
- `POST /companies/{id}/subscription/sync` · `/change-plan {priceId,reason}` · `/cancel {reason}` · `/resume {reason}` · `/extend-trial {until,reason}` · `/link {subscriptionId,reason}`
  all → the subscription body. Sync needs no reason.
- `GET /plans` → `[{priceId,name,interval,amount,workerLimit|null}]`

Users
- `POST /users/search {q,companyId|null,role:'ALL'|'ADMIN'|'WORKER',status:'ALL'|'ACTIVE'|'INVITED'|'DEACTIVATED',page,size}` → paged `[{id,fullName,email,role:'ADMIN'|'WORKER',
  status,workerType,createdAt,lastLoginAt,companyId,companyName}]`
- `POST /users/{id}/password-reset {reason}` (active users only) · `/activate` · `/deactivate` · `/sign-out-phones` · `/resend-invitation` (INVITED only) `{reason}`
- `PUT /users/{id}/email {email,reason}` (409 `EMAIL_IN_USE`; clears reset tokens, revokes phones, mails both addresses)
- Deactivating the last active administrator of a company → 409 `LAST_ADMIN`. Activating an invited (unregistered) user → 409 `NOT_REGISTERED`.
- `users.last_login_at` nullable `@JsonIgnore`, set on normal login.

Invitations (companies that have not registered)
- `GET /invitations` → `[{id,email,planName,priceId,createdAt,expiresAt,expired,paid,freeAccessUntil,emailInUse}]`
- `POST /invitations {email,priceId,freeAccessUntil,reason}` (free company) · `POST /invitations/{id}/resend {reason}` (new token, 7 days) · `DELETE /invitations/{id} {reason}` via
  `POST /invitations/{id}/cancel {reason}`; a paid one answers 409 `PAID_INVITATION`
- `GET /stripe/unlinked` → `{available,error,items:[{customerId,email,subscriptionId,status,planName,priceId,createdAt}]}` · `POST /stripe/unlinked/invite {subscriptionId,reason}`

Payments, events, audit, health
- `GET /payments?from&to&status&companyId&page&size` → paged `[{id,date,amount,currency,status,customerEmail,invoiceId,companyId,companyName}]` + `totals:[{currency,succeeded,failed}]`
- `GET /stripe-events?status&page&size` → paged `[{id,eventId,type,status,error,attempts,customerId,email,companyId,companyName,receivedAt,createdAt}]` · `POST /stripe-events/{id}/retry` → row
- `GET /audit?source=PLATFORM|COMPANY&companyId&from&to&page&size` → paged `[{id,at,actor,action,companyId,companyName,target,reason,details}]`
- `GET /health` → `{database:{ok,ms}, stripe:{ok,error}, mail:{configured}, serverTime, jvmTimeZone, startedAt, memoryUsedMb, memoryMaxMb, lastStripeEventAt, lastPunchAt}`
- `POST /health/test-email` → 204 to the signed-in admin, 502 `MAIL_ERROR` if it fails (synchronous)
- `GET /data-checks` → `[{code,severity,title,explanation,count,rows:[{companyId,companyName,detail}] (≤50)}]`: duplicate weeks, duplicate timesheets, shifts open >16 h, companies with punches and
  no time zone, workplaces without coordinates, duplicate payments, users with an empty hourly rate, over plan, companies with no Stripe ids and no free access.

## Screens (English, existing design system, all lazy, `/platform/**`, noindex, Client render)

Layout with its own header ("Platform", sections, e-mail, Sign out). Sections: **Overview** (tiles, 12-month bars in CSS/SVG,
Needs attention, recent activity) · **Companies** (search, status filter, sort, CSV export in the browser) → **company page** with
tabs Summary / Subscription / People / Activity / Notes · **Users** · **Billing** (tabs Payments, Invitations, Paid without account, Stripe
events) · **Audit** · **System** (health, data checks, my sessions, recovery codes). Public: `/platform/login`,
`/platform/reset-password?token=`. Every action opens a confirm dialog that says in plain words what happens and asks the reason.
Destructive ones (suspend, cancel) also ask to type the company name.

Frontend rules
- Platform token in `sessionStorage.platform_token`, attached only to `${apiUrl}/platform/**`; those requests never carry `auth_token`. 401 `PLATFORM_SIGN_IN`
  → clear it and go to `/platform/login`.
- View-as token in `sessionStorage` (`view_as_token`, `view_as`), takes precedence in `getToken()` for this tab; never for `/auth/*` calls, the scan page
  or `workerToken()`; its expiry or exit never touches `localStorage.auth_token`. Banner on MainLayout with Exit; Log out = Exit while viewing.
- `ngsw-bypass=true` on every platform and view-as GET (the service worker caches API answers by URL only).
- 403 `READ_ONLY` → one warning toast, no logout (object, string-JSON and Blob bodies). 403 `COMPANY_SUSPENDED` → logout once + persistent error toast.
- vercel.json rewrite and headers (`no-store`, `X-Robots-Tag: noindex`, `X-Frame-Options: DENY`) for `/platform` and `/platform/:path*`; ngsw navigationUrls exclusion; not listed in robots.txt.
- No growth of the initial bundle beyond the auth changes.

## Sessions of companies

Company JWTs also carry the user id (`uid`); a token whose id is not the one of the user that now has its e-mail is refused,
because the panel can now move an e-mail to another person. Tokens without `uid` (issued before) keep working until they expire.

## Left to the builder

Class and file names, markup, wording, caching (≤ 60 s) of the overview and companies list.

## Before release

Run `docs/sql/check-subscription-status-constraint.sql` (backend, read-only) to know whether production still has the first
version's status constraint; the backend drops that one constraint at start-up if it lacks a status. Set `PLATFORM_ADMIN_EMAILS` in Render; deploy backend before frontend; sign in and set up the second step at once; make sure the Stripe webhook
also sends `invoice.payment_failed`.
