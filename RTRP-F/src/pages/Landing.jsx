/* The homepage, for visitors and signed-in students: hero, mission, three gigs. */
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { useApp, useLoad } from '../lib/hooks';
import { rupees } from '../lib/format';
import { GigCard } from '../components/gig';
import { MissionTicket } from '../components/shared';
import { Celebration } from '../components/Celebration';
import { Button, Empty, Loaded } from '../components/ui';

// Shown before login. These match the fictional demo listings.
const SAMPLE = [
  ['College event poster design', 200, 'Canva', '1 hr 15 min'],
  ['Spreadsheet cleaning for fest registrations', 300, 'Spreadsheets & Excel', '1 hr 30 min'],
  ['Presentation redesign for a club pitch', 250, 'Presentation design', '2 hr'],
];
const TITLE = 'Turn Your Skills into Earnings.'.split(' ');
const GRID = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3';

function Hero({ children }) {
  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pb-20 sm:pt-24">
      <h1 className="!animate-none !text-4xl !leading-[1.1] sm:!text-5xl">{TITLE.map((w, i) => <span key={w}><span className="word" style={{ animationDelay: `${i * 0.09}s` }}>{w}</span> </span>)}</h1>
      <p className="mx-auto mt-5 max-w-xl text-lg text-mute">Discover opportunities, prove your skills and start your earning journey.</p>
      <div className="rise mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </section>
  );
}
function MissionSection({ children }) {
  return (
    <section className="bg-brand-soft">
      <div className="glide mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div><h2 className="!text-2xl">First ₹500 Mission</h2><p className="mt-1 max-w-xl text-soft">Your first earning opportunity starts here, even with zero professional experience.</p></div>
          {!children && <Button to="/signup">Start your mission</Button>}
        </div>
        {children && <div className="mt-6">{children}</div>}
      </div>
    </section>
  );
}
function Featured({ more, children }) {
  return (
    <section className="glide mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2"><h2 className="!text-2xl">Featured Opportunities</h2><Link {...more} className="link inline-flex shrink-0 items-center gap-1.5">View All Gigs<ArrowRight size={16} aria-hidden /></Link></div>
      {children}
    </section>
  );
}

export default function Landing() {
  const explore = { to: '/login', state: { to: '/gigs' } };
  return (
    <>
      <Hero><Button {...explore}>Explore Gigs</Button><Button variant="outline" to="/signup?as=employer">Hire Talent</Button></Hero>
      <MissionSection />
      <Featured more={explore}>
        <div className={GRID}>
          {SAMPLE.map(([title, pay, skill, time]) => (
            <article key={title} className="card flex flex-col p-5">
              <h3 className="text-base leading-snug">{title}</h3>
              <p className="num mt-3 text-2xl font-bold">{rupees(pay)}</p>
              <dl className="mt-3 space-y-1 text-sm">{[['Skill', skill], ['Time', time]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-mute">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
              <div className="mt-auto pt-5"><Button small variant="outline" className="w-full" to="/login" state={{ to: `/gigs?q=${encodeURIComponent(title)}` }} aria-label={`View Gig: ${title}`}>View Gig</Button></div>
            </article>
          ))}
        </div>
      </Featured>
    </>
  );
}

export function StudentHome() {
  const { user } = useApp();
  const state = useLoad('/student/home');
  return (
    <>
      <Hero><Button to="/gigs">Explore Gigs</Button><Button variant="outline" to="/workspace">My Workspace</Button></Hero>
      <MissionSection><Loaded state={state} rows={1}>{({ mission, next }) => <>{mission.celebrate && <Celebration onDone={state.reload} />}<MissionTicket mission={mission} next={next} /></>}</Loaded></MissionSection>
      {!state.error && (
        <Featured more={{ to: '/gigs' }}>
          <Loaded state={state} rows={1}>
            {({ top }) => (top.length ? <div className={GRID}>{top.slice(0, 3).map((g) => <GigCard key={g.id} gig={g} plain />)}</div>
              : <Empty icon={Search} title="No strong matches right now">{user.workspace === 'live' ? 'Employers have not posted matching gigs yet.' : 'You can still browse every gig.'}</Empty>)}
          </Loaded>
        </Featured>
      )}
    </>
  );
}
