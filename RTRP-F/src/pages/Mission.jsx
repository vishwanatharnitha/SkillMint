import { Check } from 'lucide-react';
import { cx, rupees, when } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { GigCard } from '../components/gig';
import { MissionTicket } from '../components/shared';
import { Celebration } from '../components/Celebration';
import { Loaded, PageHead, Section } from '../components/ui';

export default function Mission() {
  const mission = useLoad('/student/mission');
  return (
    <>
      <PageHead title="First ₹500 Mission">Only received payments count. Applications and expected money never do.</PageHead>
      <Loaded state={mission}>
        {(m) => (
          <div className="space-y-10">
            {m.celebrate && <Celebration onDone={mission.reload} />}
            <MissionTicket mission={m} next={m.next && { title: m.next.gig.title, body: `${m.next.why} Estimated time: ${m.next.gig.match.effort}. Expected payment: ${rupees(m.next.gig.payment)}.`, cta: 'View this gig', to: `/gigs/${m.next.gig.id}` }} />
            <Section title="Milestones">
              <ol className="grid gap-3 sm:grid-cols-5">
                {m.milestones.map((x) => <li key={x.code} className={cx('rounded-xl border p-4', x.reachedAt ? 'border-transparent bg-win-soft' : 'border-dashed border-edge')}><span className={cx('flex size-7 items-center justify-center rounded-full', x.reachedAt ? 'bg-win text-on' : 'border-2 border-edge')}>{x.reachedAt && <Check size={16} strokeWidth={3} aria-label="Reached" />}</span><p className="mt-3 font-semibold leading-snug">{x.label}</p><p className="mt-0.5 text-sm text-soft">{x.reachedAt ? when(x.reachedAt) : x.detail}</p></li>)}
              </ol>
            </Section>
            {m.options.length > 0 && <Section title={m.remaining ? 'Ways to move forward' : 'Keep earning'}><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{m.options.slice(0, 3).map((g) => <GigCard key={g.id} gig={g} />)}</div></Section>}
          </div>
        )}
      </Loaded>
    </>
  );
}
