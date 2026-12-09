# 0002. Lean Release 1: cheaper messaging, rules before AI, and the open Sprint 0 decisions

- Status: Accepted (2026-12-09)
- Date: 2026-12-09
- Deciders: Mathias (Product Owner, backend and AWS)
- Amends: [ADR 0001](0001-backend-redesign.md), sections 1, 4, 6 and 8

## Context

ADR 0001 kept the serverless core and cut its cost. Since then the backend has been
restructured (handler, service, rules, repository), every `Scan` is gone, the API runs on
the HTTP API, and the SLA watchdog runs every minute. A review of the code against the
full requirement set found that the core loop of Release 1 is still missing these
pieces:

- **Priority levels** (BR-004) and the **SLA hours per priority** (BR-007). No priority
  exists in the backend today, and S7, S8, S9 and the watchdog all depend on it.
- **Zones and crew groups** (BR-005). Reports go to the nearest single crew member
  within 25 km, not to a group in the report's zone.
- Duplicate grouping (BR-003), the 100 m completion check (BR-006), the 200 m check-in
  (BR-008), the rejected-report flag (BR-013).
- A queue with a dead-letter queue (NFR-008, NFR-009), idempotency and resumable upload
  (FR-006, FR-007), a signed device token for guests (SEC-002), phone code sign-in
  (SEC-001), blurring before public display (SEC-008) and an audit log (SEC-009).

The review also found that messaging still dominated the cost estimate, and that ADR 0001
left several Sprint 0 decisions open (#56). This record settles them.

We are early in development. **The development account stays under $10 a month.**

## Decision

### 1. Sign-in: guests by default, SMS code for accounts

Most citizens report as guests, identified by a **signed device token** (SEC-002) that
the backend issues on first launch and rate-limits per device. Guests track reports by
code and receive push notifications on that device. A guest never costs a message.

Citizens who want an account (history, points, marketplace) sign in with a **one-time
code sent by SMS through a Cameroonian provider**. That is the default, as in the
original requirement (FR-001, SEC-001). Other methods are options the user may choose:

| Method                              | Cost per sign-in                  | Status                                         |
| ----------------------------------- | --------------------------------- | ---------------------------------------------- |
| SMS code through a local provider   | about $0.03 to $0.04 (17–22 FCFA) | **Default**, Release 1                         |
| Email and password                  | $0                                | Option, exists today                           |
| Email code                          | about $0.0001 (SES)               | Option, added when users ask for it            |
| WhatsApp code                       | about $0.004 (Rest of Africa)     | Option, after Meta Business verification (#54) |
| Passkey, after a first code sign-in | $0                                | Option, added when users ask for it            |

- Code sign-in runs through Cognito custom authentication triggers (Essentials tier), so
  each method added later reaches the same user. Codes are six digits, valid five
  minutes, three attempts (SEC-001), and rate-limited per phone number.
- **No AWS SMS and no Telegram.** A text to Cameroon through AWS costs about $0.288,
  roughly eight times a local route.
- **SMS goes through one adapter** (`backend/lambda/shared/sms.ts`, the SRS's SMS gateway
  adapter), with two local providers configured so one can stand in for the other. Local
  routes have known delivery problems to MTN numbers, and each provider needs an
  approved sender name (Orange about 5 working days, MTN about 15).
- **Long sessions.** The citizen app client keeps refresh tokens for 180 days, so most
  account holders receive about two codes a year. Admins sign in through their own app
  client with short sessions and authenticator-app (TOTP) MFA, which is free and needs
  no SMS.

This replaces the WhatsApp-first order in ADR 0001, section 1. WhatsApp stays an option,
so Meta Business verification (#54) is no longer on the critical path.

### 2. Notifications: push, in-app and crew email, no SMS

- Reporters, guests included, get push and in-app messages through the Expo push
  service (S12).
- **Crews get email as well as push and in-app messages** for every task assigned to
  them (automatic or by an admin), the 24-hour reminder and the overdue alert. Email goes
  through SES at about $0.10 per 1,000. Today only tasks an admin creates send an email;
  automatic assignment sends nothing.
- **Crews are online by necessity.** Check-in within 200 m (BR-008) and the completion
  photo (BR-006) both need mobile data, so an "offline" crew cannot close a task whatever
  message they receive. The council keeps crew group leads on a data bundle, and the SMS
  fallback to crews in ADR 0001 is dropped.
- SES must leave its sandbox, with a verified sending domain, before crews outside the
  team can receive email.
- "New report in your area" (FR-028) goes only to citizens of that zone who opted in,
  at most once a day per person, built from the feed index. Today the code writes one
  notification row and sends one push to **every** citizen for every report; that is
  removed.
- Notification rows expire after 90 days through a DynamoDB TTL.

### 3. Processing pipeline: rules assign, AI only raises priority

- `POST /v2/reports` with an `Idempotency-Key`, upload by pre-signed link, then
  `POST /v2/reports/{id}/submit` puts the report on an **SQS queue with a dead-letter
  queue**. One worker Lambda runs, in order: file checks and moderation, zone lookup,
  duplicate check, rule priority, task creation and group assignment.
- **Assignment never waits for image analysis.** The rule engine sets the category's
  default priority and assigns. Image analysis runs from a second queue and may only
  raise the priority afterwards, written with a conditional check so a late result
  cannot overwrite a newer one. This meets the 60-second target (NFR-003) without a
  timeout race, and the platform works the same with every AI module off.
- **No Step Functions** in Release 1. Two queues and two functions are enough while the
  steps are few; a state machine comes back if steps need separate retries and history.
- The EventBridge bus has no consumer today and its event is sent without waiting for
  the result. The bus stays only if a consumer is added in the same change; otherwise it
  is removed.
- Each report stores the time of submit and of assignment, so the 60-second target can
  be measured before each release.

### 4. Zones from a boundary file, not geocoding

- Zones are polygons in a GeoJSON file kept with the code. The worker finds a report's
  zone with a point-in-polygon check; no paid call is involved.
- Assignment follows BR-005 inside the zone: fewest Urgent and High tasks, then fewest
  tasks, then longest idle.
- Duplicates (BR-003): a geohash index on reports (precision 7, about 150 m cells); the
  worker queries the report's cell and its eight neighbours for open reports of the same
  category from the last 72 hours, then keeps those within 50 m.
- Google Geocoding leaves the assignment path. It may remain, behind the same secret,
  for showing a readable address, and is skipped when the secret is missing (as today).
  This amends ADR 0001, section 8.

### 5. Image analysis in Release 1: Rekognition, once per report

- Release 1 uses **Rekognition** label and moderation detection, as story S7 already
  says. Moderation is needed anyway (SEC-010).
- One analysis per report, on at most two photos, cached by checksum. Duplicates are not
  analysed. At $0.002 per photo this costs about $6 to $12 a month at pilot size.
- **Nova Lite (ADR 0001, section 6) is not used in production yet.** The requirements
  send images only to vision components until a privacy review approves a multimodal
  language model. Imele's benchmark (#55) still compares both, so the review and the
  Release 2 choice have data.

### 6. Media, encryption and public views

- **Public views show no photos in Release 1**: the public feed and the tracking page
  show category, status and an approximate map position. This meets the blurring
  requirement (SEC-008) at no cost. Blurring of faces and number plates arrives with the
  first public photo, in Release 2.
- Media is **not deleted after 90 days**. It moves to S3 Glacier Instant Retrieval: the
  photos are completion evidence and, with consent, training data, and keeping them costs
  cents a month. This replaces the `expire-media-90d` rule.
- The media bucket uses **SSE-KMS with the AWS-managed key and S3 Bucket Keys**, which
  meets "AES-256 with KMS" (SEC-005) without a customer-managed key. DynamoDB keeps its
  default encryption. ADR 0001, section 7a, still applies for customer-managed keys.
- An **append-only audit log** table records admin actions and automatic decisions
  (SEC-009): actor, time, before, after, correlation id.
- The S3 CORS rule names the portal's origin instead of `*`. The apps sign in with SRP,
  and the plain password flow (`USER_PASSWORD_AUTH`) is turned off.

### 7. Environments, branches and tracking

| Branch        | Deploys to                                         | How                                   |
| ------------- | -------------------------------------------------- | ------------------------------------- |
| `development` | `dev` stage, development account                   | On every merge                        |
| `testing`     | `staging` stage, as a stack set in the dev account | On promotion; torn down after testing |
| `main`        | `prod` stage, production account                   | On promotion, after a manual approval |

- Two AWS accounts, not three. Staging exists while a release is tested (load test,
  restore drill, acceptance) and is then destroyed; its tables already use `DESTROY`.
- GitHub Actions deploys through an OIDC role per account, so no AWS keys are stored in
  GitHub.
- Before the first load test, ask AWS to raise the Lambda concurrency quota: new
  accounts can start well below the 1,000 the load target needs.
- **GitHub Issues is the only tracker.** The Jira sections of the Agile SRS are
  superseded (see CONTRIBUTING.md, section 4).

### 8. Decisions closed from #56

| ID    | Decision                                                                                                                                |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| STACK | Keep Expo for the citizen and crew app and Vite for the admin portal, not Next.js PWAs. Push, camera and the offline queue already work |
| D-15  | No global version prefix on the core API. Only routes that change get one (`/v2/reports`)                                               |
| D-01  | Python is approved for the AI module's functions only. The core stays TypeScript                                                        |
| AG-1  | Core loop first. AI modules arrive from Release 2, one per release, each behind a switch                                                |
| SMS   | Settled by section 1 above                                                                                                              |

### 9. Ground rules for the AI releases (Release 2 onwards)

These keep the AI work from adding fixed monthly costs before it has users:

- The AI module is a **separate CDK app in this repository** with its own pipeline, so it
  deploys without redeploying the applications.
- Core services call it through **SQS or IAM-authorised Lambda invocation**. There is no
  public route and no extra API gateway.
- **No always-on costs**: no OpenSearch Serverless collection for the knowledge base (it
  bills even when idle; use S3 Vectors or an index file in S3), no Rekognition Custom
  Labels (billed per hour of inference), no real-time SageMaker endpoint. A custom vision
  model runs on CPU in a Lambda container.
- Bounding boxes before segmentation masks: masks need far more labelling work, and the
  YOLO-family licence (AGPL) must be reviewed first.

## Estimated monthly cost

| Item                                   | Development  | Pilot (about 100 reports a day) | Requirement baseline (about 500 a day) |
| -------------------------------------- | ------------ | ------------------------------- | -------------------------------------- |
| API Gateway, Lambda, DynamoDB, SQS, S3 | under $1     | $3 to $6                        | about $15                              |
| Logs, alarms, secrets                  | about $3     | $2 to $4                        | about $5                               |
| Rekognition (1 or 2 photos per report) | under $1     | $6 to $12                       | $30 to $60                             |
| SMS sign-in codes, local provider      | about $1     | $9 to $16                       | $42 to $72                             |
| Crew email (SES)                       | $0           | under $0.10                     | under $0.50                            |
| Push, Cognito (up to 10,000 users)     | $0           | $0                              | $0                                     |
| **Total**                              | **under $6** | **about $20 to $38**            | **about $92 to $152**                  |

Pilot assumptions: 2,000 active citizens, about half with accounts, 50 crew, 3,000
reports a month. Sign-in codes: about 300 to 400 a month (new accounts, sessions of 180
days, retries). Development stays under the **$10 budget**: set `MONTHLY_BUDGET_USD=10`
with `BUDGET_ALERT_EMAIL`, which alerts at 80% and when the forecast passes the limit.

## Consequences

- Messaging stops being the main cost. At pilot size it falls from about $35 to $60 a
  month (ADR 0001 with SMS fallbacks) to about $9 to $16, all of it sign-in codes.
- With no AWS SMS, people without data depend on the local providers. If both fail, the
  code cannot be sent by text; the user can still report as a guest, or sign in with
  email and password.
- Local SMS needs a registered business, approved sender names and payment by mobile
  money or airtime. The same registration serves the WhatsApp option later (#54).
- Public views have no photos until blurring is built.
- Release 1 depends on new backend work: priority, zones and groups, the queue and
  worker, the device token, the audit log. These become issues under epics #24 to #30.
- Staging is not always available. Anyone testing a release deploys it first.

## Follow-up issues

1. Deploy from GitHub Actions with OIDC; development, testing and main mapped as above.
2. Notifications: remove the every-citizen fan-out, add zone digests and the TTL; email
   crews on automatic assignment and overdue alerts.
3. Storage: Glacier Instant Retrieval instead of expiry, SSE-KMS with Bucket Keys, CORS
   origin, SRP only.
4. Priority model and SLA hours per priority; zones file; crew groups; `config` table
   (S14 backend).
5. Audit log table.
6. `/v2/reports`, device token, queue and worker with dead-letter queue (S1, S2, S6, S8).
7. SMS code sign-in through the local adapter (S15); email code, WhatsApp and passkeys
   later, as options.
8. Alarms on function errors and queue depth; raise the Lambda concurrency quota.

## Sources

Prices were checked on 2026-12-09.

- WhatsApp rates for Rest of Africa: https://developers.facebook.com/docs/whatsapp/pricing,
  https://www.useinvent.com/whatsapp-pricing/cameroon
- Orange SMS API Cameroon prices and terms (the listed offer was withdrawn on
  2026-12-01; ask Orange for its replacement): https://developer.orange.com/apis/sms-cm/pricing
- Reseller SMS prices for Cameroon: https://budgetsms.net/sms-gateway-pricing/cm/cameroon,
  https://www.sent.dm/resources/cameroon-sms-pricing
- Local aggregators to ask for quotes: https://celcomafrica.com/bulk-sms-cameroon,
  https://github.com/camoo/sms
- AWS SMS prices per country: https://aws.amazon.com/end-user-messaging/pricing/
- Amazon Cognito pricing and passkeys: https://aws.amazon.com/cognito/pricing/
- Amazon Rekognition pricing: https://aws.amazon.com/rekognition/pricing/
- S3 storage classes: https://aws.amazon.com/s3/pricing/
