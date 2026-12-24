# Attribution and contributions

## Original project

SkillMint starts from **SkillSwap**, https://github.com/Gopulucky/RTRP, a platform where students trade skills for time credits. Its README names the ISC license.

Check that the hackathon rules allow building on an earlier project, and declare it when you submit. We have not seen a rule either way.

## What was already there

- React, Vite and Tailwind frontend; Express and MySQL backend
- Signup and login with hashed passwords and tokens
- `users`, `skills` and `messages` tables
- Skill listing and browsing, direct messages, profiles, time credits

## What is kept

- The technology stack and the two-folder layout
- The three original tables, with a few added columns
- The approach to passwords and tokens

The screens, routes and styling were rewritten. Time credits, the skill marketplace and video links are not part of the new app.

## What is new

| Area | Work |
| --- | --- |
| Product | Student, employer and admin roles; the full gig lifecycle; everything listed under What it does in the README |
| Backend | Domain rules for matching, scheduling, risk, workflow and challenges; 25 new tables; 73 endpoints; demo workspace |
| Frontend | Design system, all screens, mobile navigation, demo guide |
| Quality | 20 automated tests, lint fixes, documentation, deployment configuration |

This work was written with the help of Claude, an AI coding assistant. Mention that if the hackathon asks about AI tools.

## Problems fixed from the original

- A fixed fallback secret for signing sessions. Production now requires its own.
- The skill list returned users' email addresses.
- Users could add time credits to their own account.
- The setup SQL dropped existing tables. Setup now only adds.
- `npm audit` listed 20 frontend and 9 backend vulnerabilities. It now lists none.
- Lint reported 16 problems. It now reports none.

## Changelog

**1.6.0**

- Live on Vercel at https://skillmint.vercel.app, with a free TiDB Cloud database.
- The app folders are now `SkillMint-Backend` and `SkillMint-Frontend`.
- Removed the archived copy of the original project. It is in the Git history and at the original repository.

**1.5.0**

- Simulated wallet in Earnings: balance, four-step withdrawal, receipt and transaction history, with refunds for failed transfers.
- Practice payment methods in Privacy and settings. An employer sees the newest one, partly hidden, while a payment is due.
- Vercel setup: `vercel.json` with a frontend and a backend service on one domain, and a backend entry that prepares the database on the first request.
- New tables: `payout_methods`, `withdrawals` and `withdrawal_events`.

**1.4.0**

- Live workspace runs on MySQL in `skillmint_db`, with automatic setup and reconnection. Tested on a real server.
- New: server-side logout, `practice_challenges` table, earnings summary, work approval and payment endpoints, and the endpoint names from the project brief.
- A database outage is shown clearly, with an optional labelled demo.
- New accounts go to the live workspace unless the demo is chosen. No design changes.

**1.3.0**

- Softer light theme: white background with one red accent.
- Page, text and card animations that respect the reduced-motion setting.

**1.2.0**

- New white and crimson design in place of the dark violet one.
- Top bar with four links in place of the sidebar. Other features moved into My Workspace, Applicants and Profile.
- Shorter homepage. New Earnings, Skill DNA, Skill Bridge, Manage Gigs, Applicants, About, Help and Privacy pages, built on the existing API.

**1.1.0**
- Renamed the product from its working title, st. FIRST500, to SkillMint, with a new logo, tagline and home page heading. The First ₹500 Mission keeps its name.
- New dark violet design, modelled on the original SkillSwap screens, with a collapsible sidebar.

**1.0.0**
- Rebuilt SkillSwap as st. FIRST500.
- Archived the original project in `legacy/skillswap`.
