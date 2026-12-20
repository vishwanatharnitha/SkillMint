# Product

## The problem

Most paid work asks for experience. Students get experience by doing paid work. A first-year student can be good at slides, spreadsheets or captions and still have nothing to put on an application.

A list of gigs does not solve this. It leaves the student with five unanswered questions:

1. **Do I have a skill anyone would pay for?** Students rarely count everyday work as skill.
2. **How do I prove it?** An empty resume says nothing, so employers skip it.
3. **Is this listing safe?** First-time earners are easy targets for fee scams.
4. **Can I fit it around college?**
5. **What should I do next?** After one rejection, most people stop.

We have not run user research or a survey. These are assumptions from the brief, and the first thing to test.

## The idea

Make the first ₹500 the goal. It is small enough to reach in one or two gigs. It also changes what a student can say about themselves: someone chose them, accepted their work and paid them.

## Journeys

**Student.** Skill DNA → practice challenge → Skill Passport → matched gigs → check the risk and the schedule → apply with proof → deliver → get paid (simulated) → next gig.

**Employer.** Smart Gig Builder → applicants ordered by relevant proof → compare side by side → select → review the work → ask for changes or approve → record payment. College, age and photos are left out of the evaluation.

**First ₹500.** Only received payments count. The mission suggests a gig that pays at least what is left, or else the best match. Each approval also adds employer-approved proof, which makes the next application stronger.

**Team.** One student starts a team for a gig that needs several skills. The app suggests people who bring what is missing and have opted in. Everyone must accept, then agree to the responsibilities and the split. Any change to the plan needs new agreement. Payment is divided by the agreed shares.

## How matching works

Eligibility comes first. A student needs to cover at least half of the required skills, and must meet the experience and age rules. Then each gig gets a score out of 100:

| Part | Points | Based on |
| --- | --- | --- |
| Skills | 35 | Required skills on the profile. A closely related skill earns half credit |
| Proof of skill | 20 | Strongest evidence for each required skill |
| Availability | 20 | Free time before the deadline, after college hours and exams |
| Experience | 10 | Experience the gig asks for |
| Interests | 10 | Category the student said they enjoy |
| Work preferences | 5 | Remote or on-site, and minimum pay |

The same inputs always give the same score, and the student sees every line. A high-risk listing is never recommended, whatever its score.

Evidence is weighted by how it was checked: employer-approved work counts most, then auto-checked answers, then format checks with self-review, then self-review alone. Creative quality is never scored by a machine.

## Why it is different

| Usual gig board | SkillMint |
| --- | --- |
| Starts from a resume | Starts from what you already do |
| Shows a match percentage | Shows how each point was earned |
| Says "verified" | Says what was checked and what could not be |
| Ends at "applied" | Continues to paid, then to the next gig |
| Rejection is a dead end | Rejection opens Skill Bridge |

## Why people would use it

**Students** get a first step that takes ten minutes, and a record that grows with each gig.

**Employers** see work samples instead of identical empty resumes, and get help writing a gig that a beginner can finish.

**Student Tribe** could give its student community a reason to return beyond listings: a shared, measurable first milestone. Clubs, fests and student startups are natural first employers because their tasks are small and real.

## Feasibility

The prototype is a standard React, Express and MySQL application with no paid services. A pilot would need real payments through a licensed provider, email verification, a verification process run by people, and a moderation rota.

## Next

1. Test the five assumptions above with students and campus clubs.
2. Pilot on one campus with club and fest gigs.
3. Add payments held until approval, through a licensed provider.
4. Add more challenges, written with the employers who use them.
5. Add Hindi and other Indian languages.

Useful measures: time from signup to first application, share of students who reach ₹500, time to second gig, and reports per hundred listings.
