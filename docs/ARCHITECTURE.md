# Architecture

```mermaid
flowchart LR
  B["Browser<br/>React 19, Vite, Tailwind"] -->|JSON over /api| M
  subgraph S["Node.js, Express 5"]
    M["Middleware<br/>CORS, rate limit, auth, role"] --> R["Routes"]
    R --> V["Services<br/>data loading, transactions"]
    V --> D["Domain rules<br/>matching, schedule, risk, workflow, challenges"]
    V --> A["Database adapter"]
  end
  A --> MY[("MySQL")]
  A -.local demo only.-> SQ[("SQLite, built into Node")]
```

| Folder | Holds |
| --- | --- |
| `SkillMint-Backend/domain` | Pure rules with no database access. This is where to change a weight or a risk check |
| `SkillMint-Backend/services` | Loading, saving and notifications |
| `SkillMint-Backend/routes` | One file per area of the API |
| `SkillMint-Backend/db` | Schema, migration, seed data, database adapter |
| `SkillMint-Frontend/src/components` | Design system and shared parts |
| `SkillMint-Frontend/src/pages` | Screens |
| `legacy/skillswap` | The original project, unchanged |

The folder names `SkillMint-Backend` and `SkillMint-Frontend` come from the original repository.

## Decisions

- **MySQL is the main database.** SQLite is used only when no MySQL server is configured. If a configured server is unreachable, the API answers 503, retries every 10 seconds and never switches silently. A visitor may then choose an offline demo, which uses a separate local file and cannot open live accounts.
- **Two workspaces, demo and live, share the tables.** Every query is limited to the user's own workspace. Reset deletes demo users only.
- **Status changes check the current status as they write.** Two people acting at once cannot both succeed. Each change adds a history row.
- **Matching runs on request.** Nothing is cached, so a score is never out of date. This suits hundreds of open gigs; thousands would need a filtered query first.

## Database

`users`, `skills` and `messages` come from SkillSwap. The rest is new. This diagram shows the main relationships.

```mermaid
erDiagram
  users ||--o| student_profiles : has
  users ||--o| availability : has
  users ||--o{ exam_periods : lists
  users ||--o| employer_profiles : has
  users ||--o{ student_skills : claims
  skill_catalog ||--o{ student_skills : names
  users ||--o{ skill_evidence : proves
  users ||--o{ challenge_submissions : attempts
  users ||--o{ gigs : posts
  gigs ||--o{ gig_requirements : needs
  skill_catalog ||--o{ gig_requirements : names
  gigs ||--o{ applications : receives
  users ||--o{ applications : sends
  applications ||--o{ application_history : records
  applications ||--o{ work_submissions : contains
  applications ||--o{ simulated_payments : creates
  users ||--o{ earning_milestones : reaches
  users ||--o{ payout_methods : saves
  users ||--o{ withdrawals : requests
  withdrawals ||--o{ withdrawal_events : records
  gigs ||--o{ teams : attracts
  teams ||--o{ team_members : includes
  teams ||--o{ team_tasks : plans
  teams ||--o{ team_messages : discusses
```

`practice_challenges` lists the seven challenges and `challenge_submissions` points to it. The grading rules stay in code, because they are functions.

Also: `revoked_tokens` (sessions ended by logging out), `files`, `gig_views`, `verification_records`, `notifications`, `reports` and `blocks`.

Added to original tables: `users.full_name`, `users.account_type`, `users.workspace`, `users.suspended` and `messages.is_read`. Existing rows stay valid. Migration only adds.

Unique keys prevent duplicate applications, duplicate payments for the same person and gig, and repeated milestones.

### Names in the project brief

Existing tables were kept instead of creating a second copy under another name.

| In the brief | In the database |
| --- | --- |
| `skills` | `skill_catalog` (`skills` holds the original SkillSwap posts) |
| `application_status_history` | `application_history` |
| `payments` | `simulated_payments` |
| `student_availability` | `availability` and `exam_periods` |
| `gig_reports` | `reports` |
| The other 15 | The same name |

## Application lifecycle

```mermaid
stateDiagram-v2
  [*] --> applied
  applied --> under_review
  under_review --> shortlisted
  shortlisted --> selected
  selected --> in_progress
  in_progress --> submitted
  submitted --> revision_requested
  revision_requested --> submitted
  submitted --> approved
  approved --> payment_pending : automatic
  payment_pending --> payment_received
  payment_received --> [*]
```

An employer may skip ahead to shortlisted or selected, and may reject before selecting. A student may withdraw until work starts. The rules are in `SkillMint-Backend/domain/workflow.js`.

## Simulated withdrawals

No money moves and no bank is contacted.

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> processing
  processing --> successful
  processing --> failed
  failed --> refunded
```

- **Balance.** Available = received payments - open withdrawals - successful withdrawals. It is worked out each time and never stored, so it cannot drift. Pending payments do not count.
- **Reserving.** An amount is held from the request until it succeeds or is refunded.
- **Duplicates.** Each request has its own key, unique per student. Sending it again returns the same withdrawal. The student's row is locked while the balance is checked, so two requests cannot spend the same money.
- **Refunds.** Each change checks the status it starts from, and each status is recorded once, so a refund cannot happen twice.
- **Timing.** A transfer takes a few seconds and moves on when the wallet is next read. A bank name or UPI handle containing "fail" shows the failure and refund.
- **Fee.** None at present. It is one number in `SkillMint-Backend/domain/wallet.js`.
- **First ₹500** reads payments only, so withdrawing does not change it.

### Before any real payout

- A licensed payment provider that handles payouts, with a signed agreement. The provider, not this app, should hold bank details.
- Identity and bank account checks run by that provider, and a fresh sign-in check before each withdrawal.
- Age eligibility, with a guardian's consent where the law asks for it.
- Signed provider callbacks, daily reconciliation, limits, fraud review, an audit log and a way to handle disputes.
- Legal and tax advice for each place it runs in.

## API

All addresses start with `/api`. Send `Authorization: Bearer <token>` for everything except health, meta, signup, login and demo login. Errors return `{ "message": "..." }` with 400 for bad input, 401 for no session, 403 for the wrong role, 404 for not found or not yours, 409 for a conflict, 422 for not eligible, 429 for too many requests and 503 when the database is down.

| Area | Endpoints |
| --- | --- |
| General | `GET /health`, `GET /meta` |
| Account | `POST /auth/register` (or `/auth/signup`), `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Student | `/students` works the same as `/student`. `GET, PUT /student/profile`; `PUT /student/availability`; `POST /student/exams`; `DELETE /student/exams/:id`; `GET, POST, PUT /student/skills`; `POST /student/dna`; `POST /student/onboarding`; `GET /student/home`; `GET /student/mission`; `POST /student/mission/seen`; `GET /student/earnings` |
| Passport | `GET /skill-passport`; `GET /challenges`; `GET /challenges/:id`; `POST /challenges/:id/submit`; `GET /student/passport`; `GET /student/challenges/:id`; `POST /student/challenges/:id/submit`; `POST /student/evidence`; `PATCH, DELETE /student/evidence/:id` |
| Gigs | `GET, POST /gigs`; `GET /gigs/mine`; `GET, PUT, DELETE /gigs/:id` (delete takes the listing down and keeps the row); `POST /gigs/review`; `POST /gigs/:id/status`; `GET /gigs/:id/applicants` |
| Applications | `GET, POST /applications`; `GET /applications/my`; `GET /employer/applications`; `GET /applications/:id`; `POST, PATCH /applications/:id/status`; `POST /applications/:id/submit-work` (or `/submissions`) |
| Work | `PATCH /work/:id/approve`; `PATCH /work/:id/request-revision` |
| Payments | `GET /payments/my`; `PATCH /payments/:id/status` (employer only); `GET /earnings/summary` |
| Wallet, student only | `GET /wallet`; `GET /wallet/transactions`; `GET, POST /wallet/methods`; `DELETE /wallet/methods/:id`; `POST /wallet/withdrawals`; `GET /wallet/withdrawals/:id` |
| Employer | `GET /employer/dashboard`; `GET, PUT /employer/profile`; `POST /employer/verification`; `GET /employer/talent`; `POST /employer/invite` |
| Teams | `GET, POST /teams`; `GET /teams/:id`; `GET /teams/:id/suggestions`; `POST /teams/:id/invite`, `/respond`, `/agree`, `/leave`, `/tasks`, `/messages`; `PUT /teams/:id/plan`; `PATCH /teams/:id/tasks/:taskId` |
| Social | `GET /messages`; `GET, POST /messages/:userId`; `GET /notifications`; `POST /notifications/read`; `GET, POST /reports`; `GET, POST /blocks`; `DELETE /blocks/:id`; `POST /files`; `GET /files/:id` |
| Admin | `GET /admin/overview`; `POST /admin/reports/:id`, `/admin/gigs/:id/remove`, `/admin/verifications/:id`, `/admin/users/:id/suspend` |
| Demo mode only | `POST /demo/login`, `POST /demo/reset`, `GET /demo/journey` |

`GET /gigs` accepts `q`, `skill`, `minPay`, `maxPay`, `maxMinutes`, `risk`, `type`, `sort`, and the switches `first`, `beginner`, `remote`, `flexible`, `campus`, `eligible` and `verified`.

## Security and privacy

- Passwords are hashed with bcrypt. Sessions are signed tokens that last 12 hours, and logging out ends them on the server.
- The account is reloaded on each request, so a suspension applies at once.
- Roles, ownership and status changes are checked on the server.
- Queries use parameters. Input has length and type limits.
- Emails are never returned to other users. Employers see a first name and initial until they select someone.
- Messages need a working relationship, and blocking stops them.
- Files are checked by content, limited to 3 MB, and served only to people allowed to see that work.
- Production requires `JWT_SECRET`. Secrets are read from the environment only.
- The app never asks for identity documents, real bank details or a phone number. Saved payment methods are for practice: the browser checks the account number and IFSC code but sends only the names and the last 4 characters, and the server refuses a longer number.

Tokens are kept in browser storage so that a student and an employer can be open in two tabs. The content security policy blocks outside scripts, but a production release should move to secure cookies.
