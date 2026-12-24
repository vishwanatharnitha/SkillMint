<img src="SkillMint-Frontend/public/icon.svg" alt="SkillMint logo" width="72">

# SkillMint

**Discover. Prove. Earn.**

Zero Experience. Real Skills. Real Opportunities.

Students need experience to get work, and work to get experience. SkillMint gives a student with an empty resume a path from "I make the slides for group projects" to their first ₹500.

Built for Student Tribe Product Hackathon 2026, Challenge 02: st. GIGS. This is an independent entry, not an official Student Tribe product. It is built on an earlier project, SkillSwap; [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) says exactly what is old and what is new.

| ![Home page](docs/screenshots/landing.jpg) | ![First ₹500 Mission at 40%](docs/screenshots/mission.jpg) |
| --- | --- |
| ![Trust Radar on a risky listing](docs/screenshots/trust-radar.jpg) | ![Employer reviewing skill evidence](docs/screenshots/applicants.jpg) |

**Live:** https://skillmint.vercel.app. One Vercel project runs the frontend and the backend, with a free TiDB Cloud Starter database (MySQL-compatible). [Deployment](docs/DEPLOYMENT.md) has the steps.

## Run it

You need Node.js 22.13 or newer, and MySQL 8 for the live workspace. Without MySQL settings the app uses a local SQLite database, so you can still try everything.

```bash
npm run setup
npm run build
npm start
```

Open **http://localhost:5000**. The API is at http://localhost:5000/api, and http://localhost:5000/api/health says which database is connected.

For development with live reload, use `npm run dev` and open http://localhost:5173.

### Open it on a phone

Connect the phone to the same Wi-Fi, find your computer's address with `ipconfig` (IPv4 Address), and open `http://<that address>:5000`. Windows may ask you to allow Node.js through the firewall. Anyone on that network can open the app while it is running, so use a network you trust.

### Use MySQL

1. Copy `SkillMint-Backend/.env.example` to `SkillMint-Backend/.env`.
2. Fill in `DB_HOST`, `DB_USER`, `DB_PASSWORD` and `JWT_SECRET`. The database is named `skillmint_db` unless you change `DB_NAME`.
3. Run `npm start`.

The server creates the database if its user is allowed to, then adds missing tables and columns. It never drops anything. To create the tables by hand, run `SkillMint-Backend/db/mysql_init.sql`.

| Variable | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_SSL`, `DB_SSL_CA` | TLS for a hosted database, and its CA file if it has its own |
| `JWT_SECRET` | Signs sessions. Required in production |
| `PORT` | Backend port, 5000 by default |
| `FRONTEND_URL` | Frontend address allowed by CORS, when hosted separately |
| `DEMO_MODE` | Turns the demo accounts on or off |
| `VITE_API_BASE_URL` (in `SkillMint-Frontend/.env`) | API address, only when it is not on the same site |

### Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Backend tests on a temporary SQLite database |
| `npm --prefix "SkillMint-Backend" run test:mysql` | The same tests on your MySQL server, in a separate `skillmint_test` database |
| `npm run lint` | Frontend lint |
| `npm run seed` | Resets the demo workspace only |
| `npm --prefix "SkillMint-Backend" run migrate` | Adds missing tables and columns |
| `npm --prefix "SkillMint-Backend" run create-admin` | Creates an admin for the live workspace |

## Try the demo

Choose **Log in**, then **Ananya Rao** under "Open a demo account". The **Demo** button in the top bar names the next step of the story and switches between student and employer for you. It also lists all 17 steps, every account, and the reset button. The full walkthrough is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

### Demo accounts

Everyone is fictional. You can open these accounts without a password from the login page, or log in with the password `First500Demo!`.

| Email | Who |
| --- | --- |
| `ananya@demo.first500.test` | First-year student with no experience |
| `rhea@demo.first500.test` | Employer, Campus Canvas Events |
| `rohan@demo.first500.test` | Student part of the way to ₹500 |
| `zoya@demo.first500.test` | Designer, open to teams |
| `meera@demo.first500.test` | Writer, open to teams |
| `admin@demo.first500.test` | Moderator |

Demo and live accounts are kept apart. Resetting the demo never touches a live account.

## What it does

- **Skill DNA** turns everyday activities into skills, with the reason for each.
- **Skill Passport** keeps what you say apart from what you have shown, and labels how each piece of proof was checked.
- **Explained matching** scores every gig out of 100 with fixed weights and shows the points.
- **First ₹500 Mission** counts only received payments and suggests the next gig.
- **Earnings** shows the balance, with simulated bank or UPI withdrawals, receipts and history.
- **Trust Radar** runs ten checks on each listing and says what it found.
- **Campus Mode** plans work around college hours and exams.
- **Skill Bridge** shows what is missing for a gig and how to get it.
- **Team-Up Gigs** let students combine skills and agree on responsibilities and shares before applying.
- **First Opportunity Mode** lists small, clear, paid gigs that need no experience.
- **Smart Gig Builder** checks clarity and risk while an employer writes.

Around these sits the full lifecycle: apply, review, shortlist, select, start, submit, revise, approve and pay. There are also messages, notifications, reports, blocking and moderation.

## What is simulated

- **Payments and withdrawals.** No money moves and no bank is contacted. Amounts are records. Use made-up account details: only the names and the last 4 characters are saved. [What a real payout would need](docs/ARCHITECTURE.md#before-any-real-payout).
- **Employer verification.** "Demo-verified" means an admin account in this app pressed Approve.
- **People, organisations and gigs** in the demo workspace are invented.
- **Skill checks** are practice exercises. They are not certificates.
- **Trust Radar** reports patterns in a listing. It cannot promise that a gig is safe.
- There is no AI model. Matching, Skill DNA and the gig summary are fixed rules.

## Known limitations

- The live site runs on free plans: Vercel Hobby and TiDB Cloud Starter (5 GiB, monthly request limit). The first request after a quiet spell is slower.
- There is no email, so no address verification or password reset.
- Messages refresh every few seconds; they are not pushed.
- Rate limits are held in memory, so they apply per server instance.
- Uploaded files are stored in the database, up to 3 MB each, and are not virus-scanned.
- In demo mode, anyone can reset the demo workspace.
- Age group is self-declared.
- English only.

## How it fits together

```
Browser (React, Vite)  --fetch-->  Express API (/api)  --mysql2 pool-->  MySQL (skillmint_db)
```

- **Frontend:** every page loads and saves through [`src/lib/api.js`](SkillMint-Frontend/src/lib/api.js).
- **Backend:** routes check the session, role and ownership, then run parameterised queries. Steps that change several tables run in one transaction.
- **Live and demo workspaces** share the tables but never see each other's accounts or gigs.
- **If MySQL goes down,** the app says so, keeps trying to reconnect, and offers the demo as a choice. It never swaps live data for sample data by itself.

[Architecture](docs/ARCHITECTURE.md) has the tables and every API address.

## Documentation

| Document | Contents |
| --- | --- |
| [Product](docs/PRODUCT.md) | Problem, journeys, matching, why it is different, what comes next |
| [Design](docs/DESIGN.md) | Design system, navigation, states, accessibility |
| [Architecture](docs/ARCHITECTURE.md) | System, database, API, security |
| [Requirements](docs/REQUIREMENTS.md) | Each requirement and where to see it |
| [Test report](docs/TEST_REPORT.md) | What was tested, what was found, what was not tested |
| [Demo script](docs/DEMO_SCRIPT.md) | Five-minute walkthrough for the jury |
| [Deployment](docs/DEPLOYMENT.md) | Render, Vercel and hosted MySQL |
| [Contributions](docs/CONTRIBUTIONS.md) | Attribution and changelog |

## License

ISC, the license named in the original project's README.
