import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react';
import { post } from '../lib/api';
import { LEVELS } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { AvailabilityForm } from '../components/availability';
import { Strands } from '../components/SkillDna';
import { Button, Choice, Input, Loaded, Progress, Select } from '../components/ui';

const AVAILABILITY = ['college_start', 'college_end', 'free_start', 'free_end', 'days', 'weekend', 'weekend_start', 'weekend_end', 'max_hours_week'];

function Flow({ student }) {
  const { meta, refresh } = useApp();
  const { busy, run } = useAction();
  const navigate = useNavigate();
  const top = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(student.profile.dna || {});
  const [dna, setDna] = useState(null);
  const [skills, setSkills] = useState([]);
  const [p, setP] = useState({ college: student.profile.college || '', course: student.profile.course || '', year_of_study: student.profile.year_of_study || 1, age_band: student.profile.age_band, interests: student.profile.interests, work_mode: student.profile.work_mode, experience_level: student.profile.experience_level });
  const [av, setAv] = useState(Object.fromEntries(AVAILABILITY.map((k) => [k, student.availability[k]])));
  const go = (n) => { setStep(n); top.current?.focus(); window.scrollTo(0, 0); };
  const answered = Object.values(answers).filter((n) => n > 0).length;
  const left = meta.skills.filter((s) => !skills.some((x) => x.skillId === s.id));

  async function analyse() {
    const result = await run('dna', () => post('/student/dna', { answers }));
    if (!result) return;
    setDna(result);
    setSkills(result.suggestions.map((s) => ({ ...s })));
    // Suggest interests from the two strongest areas. The student can change them.
    if (!p.interests.length) setP({ ...p, interests: [...result.strands].filter((s) => s.share > 0).sort((a, b) => b.share - a.share).slice(0, 2).map((s) => s.name) });
    go(1);
  }
  async function finish() {
    const ok = await run('save', () => post('/student/onboarding', { answers, skills: skills.map(({ skillId, proficiency }) => ({ skillId, proficiency })), profile: p, availability: av }), 'Your Skill DNA is ready.');
    if (ok) { await refresh(); navigate('/'); }
  }
  const titles = ['What do you already do?', 'Your Skill DNA', 'When can you work?', 'A little about you'];
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm font-semibold text-mute">Step {step + 1} of 4</p>
      <Progress value={((step + 1) / 4) * 100} label={`Step ${step + 1} of 4`} className="mt-2" />
      <h1 ref={top} tabIndex={-1} className="mt-7 outline-none">{titles[step]}</h1>
      {step === 0 && (
        <>
          <p className="mt-2 text-soft">No marks and no right answers. Think about the last few months.</p>
          <ul className="mt-6 space-y-3">
            {meta.activities.map((a) => (
              <li key={a.id} className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <span className="min-w-52 flex-1 font-semibold">{a.label}</span>
                <Choice hideLabel quiet={0} label={a.label} options={meta.frequency.map((f, i) => [i, f])} value={answers[a.id] || 0} onChange={(n) => setAnswers({ ...answers, [a.id]: n })} />
              </li>
            ))}
          </ul>
          <div className="mt-7 flex items-center justify-end gap-4"><p className="text-sm text-mute">{answered ? `${answered} chosen` : 'Choose at least one'}</p><Button disabled={!answered} busy={busy === 'dna'} onClick={analyse}>Show my skills<ArrowRight size={17} aria-hidden /></Button></div>
        </>
      )}
      {step === 1 && dna && (
        <>
          <p className="mt-2 text-soft">These are suggestions from your answers. Remove what does not fit, and set an honest level.</p>
          <div className="mt-6"><Strands strands={dna.strands} /></div>
          <ul className="mt-4 space-y-3">
            {skills.map((s) => (
              <li key={s.skillId} className="card p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="text-lg font-semibold">{s.name}</p><p className="text-soft">{s.reason || 'You added this skill.'}</p></div><button type="button" aria-label={`Remove ${s.name}`} onClick={() => setSkills(skills.filter((x) => x !== s))} className="-m-1 rounded-lg p-2 text-mute hover:bg-risk-soft hover:text-ink"><X size={18} /></button></div>
                <div className="mt-3"><Choice hideLabel label={`Level for ${s.name}`} options={Object.entries(LEVELS).map(([k, t]) => [Number(k), t])} value={s.proficiency} onChange={(proficiency) => setSkills(skills.map((x) => (x === s ? { ...x, proficiency } : x)))} /></div>
              </li>
            ))}
          </ul>
          {!skills.length && <p className="mt-4 rounded-lg bg-warn-soft p-4 text-warn">Keep or add at least one skill to continue.</p>}
          <div className="mt-4 flex items-end gap-2"><Plus size={18} className="mb-3.5 text-mute" aria-hidden /><Select className="flex-1" label="Add another skill" value="" onValue={(id) => { const s = meta.skills.find((x) => x.id === id); if (s) setSkills([...skills, { skillId: id, name: s.name, proficiency: 1 }]); }} options={[['', 'Choose a skill'], ...left.map((s) => [s.id, s.name])]} /></div>
          <Nav back={() => go(0)} next={() => go(2)} disabled={!skills.length} />
        </>
      )}
      {step === 2 && (
        <form onSubmit={(e) => { e.preventDefault(); go(3); }}>
          <p className="mt-2 text-soft">We only suggest gigs that fit around college. Change this any time in Campus Mode.</p>
          <div className="card mt-6 p-5 sm:p-6"><AvailabilityForm value={av} onChange={setAv} /></div>
          <Nav back={() => go(1)} />
        </form>
      )}
      {step === 3 && (
        <form onSubmit={(e) => { e.preventDefault(); finish(); }}>
          <p className="mt-2 text-soft">Employers do not see your college while they evaluate you.</p>
          <div className="card mt-6 space-y-5 p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2"><Input label="College (optional)" maxLength={160} value={p.college} onValue={(college) => setP({ ...p, college })} /><Input label="Course (optional)" maxLength={120} value={p.course} onValue={(course) => setP({ ...p, course })} /></div>
            <Select label="Year of study" value={p.year_of_study} onValue={(n) => setP({ ...p, year_of_study: Number(n) })} options={[1, 2, 3, 4, 5].map((n) => [n, `Year ${n}`])} />
            <Choice label="Your age group" options={[['18plus', '18 or over'], ['under18', 'Under 18']]} value={p.age_band} onChange={(age_band) => setP({ ...p, age_band })} />
            {p.age_band === 'under18' && <p className="text-sm text-mute">You will see remote gigs only. Please talk to a parent or guardian before you accept work.</p>}
            <Choice label="Work you would enjoy" multiple options={meta.categories.map((c) => [c, c])} value={p.interests} onChange={(interests) => setP({ ...p, interests })} />
            <Choice label="Where would you like to work?" options={[['remote', 'From home'], ['onsite', 'On-site'], ['any', 'Either']]} value={p.work_mode} onChange={(work_mode) => setP({ ...p, work_mode })} />
            <Choice label="Have you done paid work before?" options={[['none', 'Not yet'], ['some', 'Yes, some']]} value={p.experience_level} onChange={(experience_level) => setP({ ...p, experience_level })} />
          </div>
          <Nav back={() => go(2)} label="See my matches" busy={busy === 'save'} />
        </form>
      )}
    </div>
  );
}
function Nav({ back, next, label = 'Continue', disabled, busy }) {
  return <div className="mt-7 flex justify-between"><Button variant="ghost" icon={ArrowLeft} onClick={back}>Back</Button><Button type={next ? 'button' : 'submit'} onClick={next} disabled={disabled} busy={busy}>{label}<ArrowRight size={17} aria-hidden /></Button></div>;
}
export default function Onboarding() {
  const state = useLoad('/student/profile');
  return <Loaded state={state}>{(student) => <Flow student={student} />}</Loaded>;
}
