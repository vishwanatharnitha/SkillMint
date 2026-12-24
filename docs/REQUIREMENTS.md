# Requirement coverage

"API test" means an automated test in `SkillMint-Backend/test`. "Browser" means it was used in the running app. See the [test report](TEST_REPORT.md).

## Required

| Requirement | Where | Checked by |
| --- | --- | --- |
| Personalised gig discovery | Home, Explore Gigs | API test, browser |
| Search, sort and filters | Explore Gigs | API test, browser |
| Explainable matching | Gig page, Why you are seeing this | API test, browser |
| Skill-based profiles | Onboarding, Profile, Skill Passport | API test, browser |
| Guided application, no duplicates | Apply, three steps | API test, browser |
| Application tracking | My Applications, Progress | API test, browser |
| Employer evaluation and comparison | Gig applicants, Compare | API test, browser |
| Submission, changes and approval | My Applications, Gig applicants | API test, browser |
| Completion and simulated payment | Gig applicants, First ₹500 | API test, browser |
| Simulated withdrawal, refund and history | Earnings | API test, browser |
| Student, employer and admin roles | Signup, Demo guide | API test, browser |
| Messages, notifications, reports | Messages, Notifications, Moderation | API test, browser |

## Innovations

| Feature | Where | Checked by |
| --- | --- | --- |
| Skill DNA | Onboarding | Domain test, browser |
| Proof-of-Skill Passport | Skill Passport, seven challenges | Domain test; slide and spreadsheet challenges in the browser |
| First ₹500 Mission | First ₹500 | API test, browser |
| Gig Trust Radar | Every gig page | Domain test, browser |
| Campus Mode | Campus Mode | Domain and API tests; browser view only |
| Skill Bridge | Gigs you cannot apply for yet | API test, browser |
| Team-Up Gigs | Team-Up | API test to payment; browser to shortlist |
| First Opportunity Mode | Explore Gigs, First opportunities | API test |
| Smart Gig Builder | Create gig | API test, browser |
| Opportunity explainability | Gig page | Domain test, browser |

## Judging criteria

| Criterion | Points | Best evidence |
| --- | --- | --- |
| Problem definition | 15 | [Product](PRODUCT.md), home page |
| UX | 20 | Onboarding, guided application, next step on every screen |
| UI | 15 | Mission ticket, Trust Radar, [Design](DESIGN.md) |
| Functional prototype | 25 | The 17-step story, [Test report](TEST_REPORT.md) |
| Product thinking | 15 | Explained scores, labelled proof, [Product](PRODUCT.md) |
| Presentation | 10 | [Demo script](DEMO_SCRIPT.md), built-in demo guide |

## Not complete

- Deployment: configuration is ready, but nothing is hosted.
- MySQL: tested on a local MySQL 8.4.6 server, not on a hosted one.
