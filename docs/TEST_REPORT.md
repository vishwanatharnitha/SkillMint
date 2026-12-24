# Test report

Run on 20 December 2026, on Windows 11 on MySQL 8.4.6 and on the built-in SQLite database, in Microsoft Edge and the Chromium-based browser pane of the Claude desktop app.

## Results

| Check | Result |
| --- | --- |
| Backend tests on SQLite (`npm test`) | 29 of 29 passed |
| Backend tests on MySQL (`npm run test:mysql`) | 29 of 29 passed. The workflow tests use MySQL; the upgrade and outage tests set up their own database |
| Frontend lint | No problems |
| Frontend build | Succeeded. 131 kB of script after compression |
| `vercel.json` against Vercel's official schema | Valid |
| The live workflow through a local copy of the `vercel.json` routes, with the Vercel entry and production settings, on MySQL | Passed |
| Three copies of the app preparing the database at the same moment | Set up once |
| `npm audit`, both projects | 0 vulnerabilities |
| Clean install, build and production start from a fresh copy | Passed |
| Production without `JWT_SECRET` | Refuses to start, as intended |
| MySQL stopped while the app runs | Answers 503 with a clear message, then reconnects by itself. Saved rows were still there |
| Upgrade of a database with the original SkillSwap tables | Rows kept, on SQLite and MySQL |
| `mysql_init.sql` on an empty MySQL database | Every table created |

## Live workflow in the browser, on MySQL

Run in Edge against the running app, with two new accounts in the live workspace.

| Steps | Result |
| --- | --- |
| Register a student and an employer. Duplicate email and wrong password are refused | Passed |
| Employer logs in and publishes a ₹200 gig | Passed |
| Student logs in, finds it, applies, and cannot apply twice | Passed |
| Employer sees the applicant and selects them | Passed |
| Student sees the Selected status and a notification, then submits work | Passed |
| Employer sees the work, approves it and records the simulated payment | Passed |
| Student earnings rise by ₹200 and First ₹500 shows 40%, ₹300 to go | Passed |
| The same after a page refresh, and after logging out and in | Passed |
| With MySQL unreachable: clear message, and a labelled demo only if chosen | Passed |

The automated tests add: two applications, two approvals or three payments sent at the same moment count once; another employer gets 404 for someone else's gig, work and payment; a student gets 403 for approving work or marking a payment.

## Simulated withdrawals

| Check | Where | Result |
| --- | --- | --- |
| Empty, zero, negative, decimal and excessive amounts are refused | Browser, API | Passed |
| Mismatched account numbers and a bad UPI ID are refused | Browser | Passed |
| A full account number sent to the server is refused | API | Passed |
| ₹120 of ₹200: Requested, Processing, Successful, then a receipt | Browser | Passed |
| Three quick clicks on Confirm make one withdrawal | Browser | Passed |
| The same request three times at once makes one withdrawal | API | Passed |
| Three requests at once for the whole balance: one accepted, two refused | API | Passed |
| A failed transfer is refunded once, even when read four times at once | Browser, API | Passed |
| Another student, an employer and a visitor cannot see or use a wallet | API | Passed |
| First ₹500 stays the same after withdrawing | Browser, API | Passed |
| History after a refresh, a new login and a database reconnect | Browser, API | Passed |
| Bank form, review and status fit a 360 px phone screen | Browser | Passed |

The API checks ran on SQLite and MySQL. The browser checks ran on MySQL.

## Used in the browser

- The 17-step story from ₹0 to ₹500, twice, including a request for changes. The second run was on the final build.
- Trust Radar on a risky listing, Skill Bridge, search, sort and filters.
- A team of three: invitations, consent, a 40/30/30 split, agreement, tasks, chat, application and shortlist.
- Employer comparison, talent search, gig builder (publishing blocked for a fee, then allowed), messages.
- Moderation screens. The decisions themselves are covered by the API tests.
- Signup in the live workspace, wrong password, login, logout, demo reset.
- The message shown when the server cannot be reached.
- 37 pages at 360, 768, 1024, 1366 and 1920 px wide, in headless Edge: no sideways scrolling, every control named, one main heading each, no text below WCAG AA contrast. This was run on the white design with red accents, with the full story from sign-up to the first payment.
- The story up to ₹200 again on the SkillMint design, with no page errors.
- Opening the app through the computer's Wi-Fi address, from the same computer.

On the final build, the only console error in the story was the expected one from submitting a challenge without its self-review.

## Live site, on Vercel with TiDB Cloud

Tested on 24 December 2026 at https://skillmint.vercel.app, with the database in TiDB Cloud Starter over TLS. `/api/health` returned `{"status":"ok","database":"mysql","connected":true}`.

- The browser workflow above passed all 51 checks on the live site: registration, login, a new gig, applying, selection, submitted work, approval, the simulated payment, the wallet, bank and UPI withdrawals with a refund, and the First ₹500 Mission after a refresh and a new login. It also opened a demo account and its gigs.
- 37 pages at five screen sizes had no layout problems and no browser errors.
- The only console errors were the expected refusals of a duplicate email (409) and a wrong password (401).
- The test accounts and their data were deleted from the live database afterwards. Only the fictional demo workspace is left.

## Found and fixed

| Problem | Fix |
| --- | --- |
| MySQL 8 refused the login without TLS | Key exchange is now allowed when MySQL is on the same computer. Remote servers need TLS |
| The README said the server creates the database, but it did not | It does now |
| A configured MySQL server that was down was replaced by SQLite | It now reports the outage |
| Logging out left the session valid for up to 12 hours | Logging out ends it on the server |
| Switching account from the demo guide opened the wrong page | The account change now finishes before the page change |
| The guide could store the employer's session as the student's | Each session is kept with its own user |
| The home page was blank after a demo reset | Onboarding now shows there directly |
| The guide had no way back to the final celebration | Added |
| The guide pointed to the employer after a change request | It now points to the student |
| Weekday office gigs were planned for weekends | Fixed, with a regression test |
| Two pages scrolled sideways on a phone | Fixed |
| The celebration appeared at the top of the screen | Centred |
| Employers could see wording written for students | Separate wording |
| Vercel rejected the space in the `RTRP -B` folder name | The folders are now `SkillMint-Backend` and `SkillMint-Frontend` |
| On TiDB, approving work failed: a join condition cannot contain a subquery | Both such queries were rewritten, and they still pass on MySQL and SQLite |
| On TiDB, a balance could be read from before another withdrawal finished | Transactions read committed data |

## Not tested

- Hosts other than Vercel, such as Render
- Firefox, Safari or a physical phone
- A screen reader
- Load or many people at once
- Choosing a file through the upload button. The API tests cover uploads
- Team payment in the browser. The API tests cover it
