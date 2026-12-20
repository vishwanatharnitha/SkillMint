/* Workspace pages that bring together results from other parts of the app. */
import { useEffect, useState } from 'react';
import { Dna, Route } from 'lucide-react';
import { post } from '../lib/api';
import { LEVELS, rupees } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { Strands } from '../components/SkillDna';
import { Button, Empty, ErrorState, Loaded, Loading, PageHead, Section } from '../components/ui';

function DnaResult({ student }) {
  const [state, setState] = useState({});
  const answers = student.profile.dna;
  useEffect(() => {
    let live = true;
    post('/student/dna', { answers }).then((data) => live && setState({ data }), (error) => live && setState({ error }));
    return () => { live = false; };
  }, [answers]);
  if (state.error) return <ErrorState error={state.error} />;
  if (!state.data) return <Loading rows={2} />;
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Section title="Where your skills come from"><Strands strands={state.data.strands} /></Section>
      <Section title="Your skills"><ul className="card divide-y divide-line">{student.skills.map((s) => <li key={s.skill_id} className="p-4"><span className="flex justify-between gap-3"><span className="font-semibold">{s.name}</span><span className="text-sm text-mute">{LEVELS[s.proficiency]}</span></span>{s.reason && <span className="block text-sm text-mute">{s.reason}</span>}</li>)}</ul></Section>
    </div>
  );
}
export function SkillDna() {
  const state = useLoad('/student/profile');
  const ready = state.data && Object.values(state.data.profile.dna || {}).some((n) => n > 0);
  return (
    <>
      <PageHead title="Skill DNA" action={ready && <Button variant="outline" to="/onboarding">Retake</Button>}>The skills behind your everyday activities.</PageHead>
      <Loaded state={state} rows={2}>{(student) => (ready ? <DnaResult student={student} /> : <Empty icon={Dna} title="Find your skills" action={<Button to="/onboarding">Start Skill DNA</Button>}>Tell us what you already do, and we suggest skills.</Empty>)}</Loaded>
    </>
  );
}

export function SkillBridgeList() {
  const state = useLoad('/gigs');
  return (
    <>
      <PageHead title="Skill Bridge">Gigs that are almost within reach, and what is missing.</PageHead>
      <Loaded state={state} rows={2}>
        {({ gigs }) => {
          const near = gigs.filter((g) => !g.match.eligible && !g.applicationId && g.risk.level !== 'high').sort((a, b) => b.match.coverage - a.match.coverage || b.match.score - a.match.score).slice(0, 8);
          return near.length ? (
            <ul className="card divide-y divide-line">
              {near.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5"><div className="min-w-56 flex-1"><p className="font-bold">{g.title}</p><p className="text-sm text-mute">{g.match.blockers[0]?.text}</p></div><span className="num text-sm text-mute">{g.match.coverage}% of skills</span><span className="num w-16 text-right font-bold">{rupees(g.payment)}</span><Button small variant="outline" to={`/gigs/${g.id}`} aria-label={`See steps for ${g.title}`}>See steps</Button></li>
              ))}
            </ul>
          ) : <Empty icon={Route} title="No gaps to bridge" action={<Button to="/gigs?eligible=1">See gigs you can apply for</Button>}>Nothing is waiting on a missing skill right now.</Empty>;
        }}
      </Loaded>
    </>
  );
}
