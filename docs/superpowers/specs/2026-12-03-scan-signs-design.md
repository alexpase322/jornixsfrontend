# Scan signs: clock in by scanning a QR or NFC card

Date: 2026-12-03. Status: approach A accepted by the owner ("inicia a trabajar", "vamos con lo del qr");
the defaults below are proposals that the owner can still change before release.

## Intent

A worker scans one sign at the workplace with their own phone and their clock-in, lunch and clock-out
are recorded. Hours, overtime, reports and payroll keep coming from the same time logs, so nothing else
has to be entered. The word that matters is *simple*.

## Goals / non-goals / anti-goals

- Goal: one link per workplace (same link for QR and NFC), no per-worker cards, no hardware.
- Goal: what is scanned is paid correctly, including evenings, Sundays and night shifts.
- Non-goal (v1): kiosk/tablet, PIN, rotating QR, secure NFC tags, offline mode, native app, Web NFC writing.
- Anti-goal: recording time the worker did not intend (a restored browser tab, a double tap, a guess), or
  silently losing time that was worked.
- Anti-goal: changing the totals of weeks that are already paid.

## Approaches considered

A. One static sign per workplace + own phone and login (**chosen**). No hardware; weaker proof of presence.
B. Shared tablet with badge/PIN. Better proof of place; hardware, single point of failure, buddy punching.
C. Rotating QR / secure NFC. Best against copied links; needs a tablet or special tags.

## Defaults taken (owner may change)

1. One smart sign; the phone asks "Start lunch / Clock out" while working. Two-code poster: later.
2. Location (changed by the owner on 2026-12-03, "necesito que ahí me valide también la geolocalización"):
   a **clock-in** by scan is refused outside the radius of the scanned workplace or without a location, as the
   dashboard button does; up to 100 m of the phone's margin of error count for the worker. **Lunch and
   clock-out** are always recorded, and flagged when they are outside or without location, so worked time is
   never lost.
3. Workers keep today's self-correction, but each one shows in "Needs attention".
4. A worker may scan at any workplace of their own company.
5. Open shift older than 16 h = forgotten clock-out.
6. Payroll warns about unresolved alerts; it does not block.
7. Remembered phone: 90 days, renewed on each use, punch-only.

## Rules

Timestamps stay UTC `LocalDateTime` in the database.

### Company time zone
- `companies.time_zone` (IANA id, nullable) and `companies.time_zone_since` (UTC, set the first time a zone
  is saved, not moved by later edits). Null zone = today's behaviour (UTC).
- Local date of an event = UTC date when there is no zone or the event is before `time_zone_since`;
  otherwise the date in the zone. So past weeks keep their days.
- A sign cannot be created before the company has a zone.

### Work weeks and shifts
- A shift = a clock-in and everything up to its clock-out. Closing events (lunch start/end, clock-out) take
  the **work week and the workplace of the shift's clock-in**. The clock-in takes the week (Mon–Sun) of its
  local date.
- The day of a shift = local date of its clock-in (also in `WorkedTime`).
- Reports select by work week and by the shift's day, never by raw timestamp range: a week partly inside
  the range contributes only the shifts whose day is inside. A week must never be counted twice by two
  consecutive ranges. 1099 uses whole weeks by end date, as payroll does.
- Creating a week or timesheet is serialized (row lock on the company / worker) so two first scans on
  Monday cannot create duplicates. No unique constraint is added now: production must be checked first
  (read-only SQL is in `docs/sql/check-duplicate-weeks.sql` of the backend).
- The once-per-UTC-day clock-in rule is removed.

### Recording (one service for buttons and scan)
`PunchService` locks the worker row, reads the last event (ignoring rows in the future; ties by id) and:

| State | Scan does |
|---|---|
| Out (no events or clocked out) | clock in automatically; if the last clock-out was under 30 min ago, ask first |
| Working | ask: Start lunch / Clock out (Clock out first when lunch was already taken in this shift) |
| On lunch, 20 min to 3 h | end lunch automatically |
| On lunch, under 20 min or over 3 h | ask: End lunch / "I'm leaving — I forgot to scan back" |
| Open shift older than 16 h | close it with an automatic clock-out one second after its last event (0 extra time), alert MISSING_CLOCK_OUT, then treat as Out |

- Clock-out always takes one tap. Nothing is recorded by a GET.
- Last scan event under 2 minutes ago: record nothing, answer "already recorded".
- Within 10 minutes the worker can fix the event just scanned (only if it is their latest event and came
  from a scan): clock-in → "I'm leaving, I forgot to clock in" (becomes a clock-out + MISSING_CLOCK_IN
  alert); lunch end → "I'm leaving, I forgot to scan back" (becomes a clock-out + MISSING_LUNCH_END alert);
  lunch start ↔ clock-out.
- A closing event is never refused because the week was submitted. A clock-in by scan in a submitted,
  rejected or approved week is recorded with alert LOCKED_WEEK. Dashboard buttons keep refusing clock-in
  (not closing events) in a locked week.
- A timesheet with an open shift cannot be submitted.
- Every request carries a client `scanId` (UUID); repeating it returns the first answer.
- `scan_events` is append-only evidence (worker, phone, workplace, time, outcome, coordinates, distance).
- Subscription state never blocks a punch.

### Alerts ("Needs attention")
Types: MISSING_CLOCK_OUT, MISSING_CLOCK_IN, MISSING_LUNCH_END, OUTSIDE_AREA, NO_LOCATION,
OTHER_WORKPLACE, LOCKED_WEEK, SHARED_PHONE, WORKER_EDIT. Open until an administrator resolves them.
The list also computes open shifts older than 16 h from data (someone who never scans again).

### Corrections
- The correction modal converts device-local ↔ UTC. Future times are refused.
- A corrected closing event takes the week and workplace of its shift; a corrected clock-in takes the week
  of its local date. Both the old and new week must be editable.

### Scan security
- Sign token: 128 random bits, URL-safe; can be replaced (old link dies at once).
- Phone credential: 256 random bits in an HttpOnly, Secure, SameSite=Lax cookie `jx_scan`, `Path=/scan-api`;
  only its SHA-256 is stored. Valid only for `/api/scan/**`. Rejected if the worker is inactive, not a
  worker, or of another company than the sign. Revoked on password reset and by the administrator.
- `/scan-api/*` on the website is proxied to `/api/scan/*` (Vercel rewrite; dev-server proxy locally), so the
  cookie is first-party. Every POST needs header `X-Jornixs-Scan: 1`.
- Sign-in: 10 failed attempts per e-mail per 15 min; same message for every failure.
- Path rules: `/api/payments/cancel-subscription`, `/api/payments/create-portal-session` and
  `/api/auth/invite` need ROLE_ADMINISTRADOR (the existing `@PreAuthorize` is inert). A bad JWT no longer
  breaks the request, and a deactivated user's JWT no longer works.

## HTTP contract

All JSON. Errors: `{ "message": "..." , "code": "..." }` (`code` optional). Times are UTC `LocalDateTime`
strings without offset, as in the rest of the API.

Scan (public path, backend `/api/scan`, browser `/scan-api`), `Cache-Control: no-store`:

- `GET /{token}` → `{ workplaceName, companyName, signedIn: boolean, workerName: string|null, timeZone }`;
  404 code `SIGN_NOT_FOUND`. Records nothing. `signedIn` is true only for a worker of the sign's company.
- `POST /{token}/sign-in` `{ email, password }` → same body as GET with the cookie set; 401 `BAD_LOGIN`,
  403 `WRONG_COMPANY`, 429 `TOO_MANY_ATTEMPTS`.
- `POST /{token}/link` with `Authorization: Bearer <worker JWT>` → same as sign-in (silent linking when the
  browser already has a worker session); 401 otherwise.
- `POST /{token}/scan` `{ scanId, position? }` → ScanResult; position = `{ latitude, longitude, accuracy }`
- `POST /{token}/punch` `{ scanId, action, position? }` → ScanResult; action ∈ CLOCK_IN, START_LUNCH, END_LUNCH,
  CLOCK_OUT, LEAVE_FROM_LUNCH; 409 `STATE_CHANGED` when no longer allowed.
- A scan or punch that clocks in without being at the workplace: 409 `LOCATION_REQUIRED`, `OUTSIDE_AREA` or
  `LOCATION_NOT_PRECISE`. Nothing is stored, so the same `scanId` is repeated with a position.
- `POST /{token}/fix` `{ scanId, timeLogId, action }` → ScanResult; action ∈ FORGOT_CLOCK_IN,
  LEAVE_FROM_LUNCH, CHANGE_TO_LUNCH, CHANGE_TO_CLOCK_OUT.
- `POST /{token}/location` `{ timeLogId, latitude?, longitude?, accuracy?, denied? }` → 204. Once per log.
- `POST /sign-out` → 204, revokes this phone and clears the cookie.
- 401 `NOT_LINKED` from scan/punch/fix/location when the phone is not linked.

Each user step (scan, punch, fix) uses its own new `scanId`; a retry of the same step reuses it.

ScanResult:
```
{ status: "RECORDED" | "ALREADY_RECORDED" | "CHOOSE",
  workerName, workplaceName, timeZone,
  timeLogId: number|null, eventType: "INGRESO"|"INICIO_ALMUERZO"|"FINAL_ALMUERZO"|"SALIDA"|null,
  timestamp: string|null,
  choices: [action...],            // CHOOSE only, most likely first
  fixes: [fix action...],          // RECORDED / ALREADY_RECORDED
  lunchMinutes: number|null,       // when lunch just ended
  shiftMinutes: number|null,       // paid minutes of the shift, when it just ended
  notice: string|null }            // e.g. yesterday has no clock-out
```

Admin (`ROLE_ADMINISTRADOR`):
- `GET|PUT /api/admin/company/time-zone` `{ timeZone: string|null }` (PUT: 400 on an unknown zone)
- `GET /api/admin/work-locations/{id}/sign` → `{ url: string|null, createdAt: string|null, timeZone: string|null }`
- `POST .../sign` (create if missing; 400 code `TIME_ZONE_REQUIRED`), `POST .../sign/replace` → same body
- `GET .../sign/qr` → image/png; `GET .../sign/pdf` → application/pdf (letter size, printable poster)
- `GET /api/admin/time-alerts` → open alerts newest first
  `[{ id: number|null, type, workerId, workerName, workplaceName, date, createdAt, detail, resolvable }]`
  (computed open shifts have `id: null, resolvable: false`)
- `POST /api/admin/time-alerts/{id}/resolve` → 204
- `GET /api/admin/workers/{id}/phones` → `[{ id, label, createdAt, lastUsedAt }]`; `DELETE .../phones` → 204

Sign URL = `${frontend.base.url}/s/<token>`.

## Screens (English, existing design system)

- `/s/:token` (no layout, loads alone, noindex): phone-first. Sign-in form → result in large text with
  colour, "Not <name>? Switch user". After a scan is answered the address is replaced with `/s/done`, so a
  restored or reloaded tab cannot punch; `/s/done` opened directly says "Scan the sign to record your time".
  Location is asked **before** a clock-in and **after** any other record.
- Workplaces: button "Scan sign" → modal: time zone (first time), QR, link, Copy, Download printable sign,
  Replace link (confirm), short NFC instructions (NFC Tools → Write → URL).
- Admin dashboard: "Needs attention" card with count → `/admin/attention` list with Resolve and link to the
  worker's detailed report.
- Worker edit: linked phones with "Sign out all phones". Company settings: time zone.

## Left to the builder

Class and file names, markup, test layout, exact wording.

## Must be proven before release (cannot be done from a computer)

Real iPhone (Safari, also with Chrome as default) and Android: cookie survives through the Vercel proxy and
is still there days later. Render plan must not sleep. Read-only duplicate check in production.
