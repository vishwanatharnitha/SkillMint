import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { post, put } from '../../lib/api';
import { LEVELS, rupees, today } from '../../lib/format';
import { useAction, useApp, useLoad } from '../../lib/hooks';
import { Button, Checklist, Choice, Input, Loaded, Notice, PageHead, Progress, Select, Toggle } from '../../components/ui';

const BLANK = { title: '', category: 'Design', description: '', deliverables: [''], requirements: [], payment: '', payment_terms: '', minutes: '', deadline: '', work_mode: 'remote', city: '', flexible: true, time_window: 'any', experience_level: 'none', adults_only: false, first_timer: true, revisions: 1, positions: 1, gig_type: 'individual', team_size: 3 };
const example = () => ({ ...BLANK, title: 'Poster for a college science fair', description: 'Design one A4 poster for a fictional college science fair. We share the text, the logo and two posters we like. You choose the layout and colours.', deliverables: ['One A4 poster as a PDF', 'An editable source link'], requirements: [{ skill_id: 'canva', level: 1 }], payment: 220, payment_terms: 'Paid within 3 days of approval', minutes: 90, deadline: today(8) });
const Group = ({ title, children }) => <fieldset className="card p-5 sm:p-6"><legend className="float-left mb-4 w-full text-xl font-semibold">{title}</legend><div className="clear-both space-y-5">{children}</div></fieldset>;

function Builder({ initial, id }) {
  const { meta } = useApp();
  const { busy, run } = useAction();
  const navigate = useNavigate();
  const [g, setG] = useState(initial);
  const [review, setReview] = useState(null);
  const [problem, setProblem] = useState(null);
  const set = (k) => (val) => setG((old) => ({ ...old, [k]: val }));
  // The server runs the same checks here as when you publish.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => post('/gigs/review', g).then((r) => { if (live) { setReview(r); setProblem(null); } }, (e) => live && setProblem(e.message)), 350);
    return () => { live = false; clearTimeout(t); };
  }, [g]);
  async function save(e) {
    e.preventDefault();
    const gig = await run('s', () => (id ? put(`/gigs/${id}`, g) : post('/gigs', g)), id ? 'Gig updated.' : 'Your gig is live.');
    if (gig) navigate(`/employer/gigs/${gig.id}`);
  }
  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_330px]">
      <div className="min-w-0 space-y-5">
        <Group title="The work">
          <Input label="Title" maxLength={160} value={g.title} onValue={set('title')} placeholder="Poster for a college music night" />
          <Choice label="Category" options={meta.categories.map((c) => [c, c])} value={g.category} onChange={set('category')} />
          <Input textarea label="Description" maxLength={3000} value={g.description} onValue={set('description')} hint="What is it for, what will you provide, and what does good look like?" />
          <div><p className="mb-1.5 font-semibold">Exact deliverables</p><div className="space-y-2">{g.deliverables.map((d, i) => <div key={i} className="flex gap-2"><input aria-label={`Deliverable ${i + 1}`} className="input" maxLength={200} value={d} onChange={(e) => set('deliverables')(g.deliverables.map((x, j) => (j === i ? e.target.value : x)))} placeholder="One A4 poster as a PDF" />{g.deliverables.length > 1 && <Button variant="ghost" icon={X} aria-label={`Remove deliverable ${i + 1}`} onClick={() => set('deliverables')(g.deliverables.filter((_, j) => j !== i))} />}</div>)}</div>{g.deliverables.length < 8 && <Button small variant="ghost" icon={Plus} className="mt-2" onClick={() => set('deliverables')([...g.deliverables, ''])}>Add a deliverable</Button>}</div>
        </Group>
        <Group title="Who it suits">
          <div>
            <p className="mb-2 font-semibold">Required skills</p>
            <ul className="space-y-3">{g.requirements.map((r) => { const name = meta.skills.find((s) => s.id === r.skill_id).name; return <li key={r.skill_id} className="flex flex-wrap items-center gap-3 rounded-lg bg-paper p-3"><span className="min-w-36 flex-1 font-semibold">{name}</span><Choice hideLabel label={`Level for ${name}`} options={Object.entries(LEVELS).map(([k, t]) => [Number(k), t])} value={r.level} onChange={(level) => set('requirements')(g.requirements.map((x) => (x === r ? { ...x, level } : x)))} /><button type="button" aria-label={`Remove ${name}`} onClick={() => set('requirements')(g.requirements.filter((x) => x !== r))} className="rounded-lg p-2 text-mute hover:text-ink"><X size={18} /></button></li>; })}</ul>
            {g.requirements.length < 6 && <Select className="mt-3" label="Add a skill" value="" onValue={(skill) => skill && set('requirements')([...g.requirements, { skill_id: skill, level: 1 }])} options={[['', 'Choose a skill'], ...meta.skills.filter((s) => !g.requirements.some((r) => r.skill_id === s.id)).map((s) => [s.id, s.name])]} />}
          </div>
          <Choice label="Experience" options={[['none', 'None needed'], ['some', 'Some needed']]} value={g.experience_level} onChange={set('experience_level')} />
          <Toggle label="Good for first-time earners" hint="Shown in First Opportunity Mode if it is clear, short and fairly described." checked={g.first_timer} onChange={set('first_timer')} />
          <Choice label="Who will do it" options={[['individual', 'One student'], ['team', 'A team']]} value={g.gig_type} onChange={set('gig_type')} />
          {g.gig_type === 'team' ? <Input className="max-w-48" label="Team size" type="number" min="2" max="6" value={g.team_size} onValue={set('team_size')} /> : <Input className="max-w-48" label="Number of students" type="number" min="1" max="20" value={g.positions} onValue={set('positions')} hint="Each one is paid in full." />}
        </Group>
        <Group title="Pay and time">
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Payment (₹, simulated)" type="number" min="0" max="100000" value={g.payment} onValue={set('payment')} hint={review?.hourly ? `About ${rupees(review.hourly)} an hour` : undefined} />
            <Input label="Estimated minutes of work" type="number" min="15" max="6000" value={g.minutes} onValue={set('minutes')} />
            <Input label="When will you pay?" maxLength={300} placeholder="Within 3 days of approval" value={g.payment_terms} onValue={set('payment_terms')} />
            <Input label="Deadline" type="date" min={today(1)} value={g.deadline} onValue={set('deadline')} />
            <Input label="Rounds of changes" type="number" min="0" max="5" value={g.revisions} onValue={set('revisions')} />
            <Select label="Working time" value={g.time_window} onValue={set('time_window')} options={[['any', 'Any time'], ['evening', 'Evenings'], ['daytime', 'Weekday daytime'], ['weekend', 'Weekends']]} />
          </div>
          <Choice label="Where" options={[['remote', 'Remote'], ['onsite', 'On-site']]} value={g.work_mode} onChange={set('work_mode')} />
          {g.work_mode === 'onsite' && <Input label="City" maxLength={80} value={g.city} onValue={set('city')} hint="On-site gigs are only open to students aged 18 or over." />}
          <Toggle label="Flexible hours" checked={g.flexible} onChange={set('flexible')} />
        </Group>
      </div>
      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <section className="card p-5" aria-live="polite">
          <h2 className="text-xl">Ready to publish?</h2>
          {review ? (
            <>
              <Progress value={review.completeness} label="Gig completeness" tone={review.canPublish ? 'win' : 'brand'} className="my-3" />
              {review.items.some((i) => !i.ok) ? <><p className="mb-2 text-soft">Still needed</p><Checklist items={review.items.filter((i) => !i.ok).map((i) => ({ label: i.text + (i.required ? '' : ' (suggested)'), pass: false }))} /></> : review.canPublish && <p className="font-semibold text-win">Everything students need is here.</p>}
              {review.warnings.map((w) => <Notice key={w.text} tone={w.level === 'high' ? 'risk' : 'warn'} className="mt-3">{w.text}</Notice>)}
            </>
          ) : !problem && <p className="mt-2 text-mute">Checking your gig…</p>}
          {problem && <Notice tone="warn" className="mt-3">{problem}</Notice>}
          <Button type="submit" className="mt-5 w-full" busy={busy === 's'} disabled={!review?.canPublish || Boolean(problem)}>{id ? 'Save changes' : 'Publish gig'}</Button>
        </section>
        {review?.summary.length > 0 && <section className="card p-5"><h2>What students will read</h2><p className="mb-2 text-sm text-mute">Built only from what you entered.</p><ul className="space-y-1.5 text-soft">{review.summary.map((s) => <li key={s}>{s}</li>)}</ul></section>}
        {!id && !g.title && <Button variant="outline" className="w-full" onClick={() => setG(example())}>Start from an example</Button>}
      </aside>
    </form>
  );
}
export default function GigBuilder() {
  const { id } = useParams();
  const state = useLoad(id ? `/gigs/${id}` : null);
  const head = <PageHead title={id ? 'Edit gig' : 'Create a gig'}>Clear gigs get better work. We check yours as you write.</PageHead>;
  if (!id) return <>{head}<Builder initial={BLANK} /></>;
  return <>{head}<Loaded state={state}>{(g) => <Builder id={id} initial={Object.fromEntries(Object.keys(BLANK).map((k) => [k, k === 'requirements' ? g.requirements.map((r) => ({ skill_id: r.skill_id, level: r.level })) : g[k] ?? '']))} />}</Loaded></>;
}
