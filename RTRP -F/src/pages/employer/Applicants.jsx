import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Columns3, ExternalLink, MessageSquare, Pencil, Users } from 'lucide-react';
import { post } from '../../lib/api';
import { LEVELS, accountLine, cx, date, plural, rupees } from '../../lib/format';
import { useAction, useApp, useLoad } from '../../lib/hooks';
import { GigFacts, Match, MatchBreakdown, SkillStates } from '../../components/gig';
import { EvidenceItem, ReportButton, StatusBadge, StatusTimeline, WorkVersion } from '../../components/shared';
import { Avatar, Badge, Button, Choice, Empty, Input, Loaded, Modal, Notice, Select } from '../../components/ui';

const part = (a, key) => a.match.breakdown.find((b) => b.key === key);

function Compare({ list, gig }) {
  const rows = [
    ['Overall match', (a) => <Match value={a.match.score} />],
    ['Required skills', (a) => <SkillStates employer skills={a.match.skills} />],
    ['Proof for this gig', (a) => <><p className="num font-semibold">{part(a, 'evidence').points} of 20 points</p><ul className="mt-1 space-y-1 text-sm">{a.evidence.filter((e) => e.relevant).slice(0, 3).map((e) => <li key={e.id}>{e.title} <span className="text-mute">({e.methodLabel.toLowerCase()}{e.score !== null && `, ${e.score}%`})</span></li>)}</ul></>],
    ['Work samples', (a) => { const n = a.evidence.filter((e) => e.kind === 'sample' || e.url || e.fileId).length; return n ? plural(n, 'sample') : 'None shared'; }],
    ['Availability', (a) => part(a, 'availability').reason],
    ['Finished gigs here', (a) => a.student.completedGigs || 'None yet'],
    ['Introduction', (a) => a.intro],
  ];
  return (
    <div className="relative overflow-x-auto"><p className="mb-4 text-soft">For {gig.title}. College, age and photos are left out on purpose.</p>
      <table className="w-full min-w-[620px] table-fixed text-left align-top"><thead><tr><th className="w-36"><span className="sr-only">Measure</span></th>{list.map((a) => <th key={a.id} scope="col" className="px-3 pb-3"><span className="text-lg">{a.student.name}</span></th>)}</tr></thead>
        <tbody>{rows.map(([label, cell]) => <tr key={label} className="border-t border-line align-top"><th scope="row" className="py-3 pr-3 text-sm font-semibold text-mute">{label}</th>{list.map((a) => <td key={a.id} className="break-words px-3 py-3">{cell(a)}</td>)}</tr>)}</tbody></table></div>
  );
}

function Decision({ a, gig, act, busy, payments }) {
  const [form, setForm] = useState(null); // 'rejected' | 'revision_requested' | 'approved'
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(null);
  const can = (s) => a.actions.includes(s);
  const send = async (to, msg) => { if (await act(to, { to, note: note || undefined, rating }, msg)) { setForm(null); setNote(''); } };
  const copy = {
    rejected: { title: 'Not selecting this student', label: 'A kind, useful reason (optional)', cta: 'Send decision', msg: 'The student has been told.' },
    revision_requested: { title: 'Ask for changes', label: 'What should change?', cta: 'Request changes', msg: 'Your feedback has been sent.' },
    approved: { title: 'Approve this work', label: 'Feedback for their passport (optional)', cta: 'Approve work', msg: 'Work approved. A simulated payment is now pending.' },
  }[form];
  if (copy) {
    return (
      <div className="space-y-4">
        <h3 className="text-lg">{copy.title}</h3>
        {form === 'approved' && <><p className="text-soft">This creates a simulated payment of {rupees(gig.payment)} and adds employer-approved proof to the student’s passport.</p><Choice label="Rating (optional)" options={[1, 2, 3, 4, 5].map((n) => [n, String(n)])} value={rating} onChange={setRating} /></>}
        <Input textarea label={copy.label} maxLength={1000} value={note} onValue={setNote} />
        <div className="flex gap-3"><Button busy={busy === form} disabled={form === 'revision_requested' && note.trim().length < 10} onClick={() => send(form, copy.msg)}>{copy.cta}</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div>
      </div>
    );
  }
  if (!a.actions.length) return <p className="text-soft">{{ selected: 'Waiting for the student to start.', in_progress: 'The student is working on it.', revision_requested: 'Waiting for a new version.', payment_received: 'This gig is complete.', rejected: 'You did not select this student.' }[a.status]}</p>;
  return (
    <div className="flex flex-wrap gap-3">
      {can('selected') && <Button busy={busy === 'selected'} onClick={() => send('selected', `${a.student.name} is selected.`)}>Select for this gig</Button>}
      {can('shortlisted') && <Button variant="outline" busy={busy === 'shortlisted'} onClick={() => send('shortlisted', 'Shortlisted. You can now message each other.')}>Shortlist</Button>}
      {can('approved') && <Button onClick={() => setForm('approved')}>Approve work</Button>}
      {can('revision_requested') && <Button variant="outline" onClick={() => setForm('revision_requested')}>Request changes</Button>}
      {can('payment_received') && <div><dl className="mb-4 space-y-2">{payments.filter((p) => p.payTo).map((p) => <div key={p.id}><dt className="text-sm text-mute">Pay {p.payTo.student} {rupees(p.amount)} to</dt><dd className="break-words font-semibold">{p.payTo.method ? `${accountLine(p.payTo)}, ${p.payTo.holder_name}` : 'No payout account added yet. You can still record the payment.'}</dd></div>)}</dl><Button busy={busy === 'payment_received'} onClick={() => send('payment_received', 'Simulated payment recorded.')}>Record {rupees(gig.payment)} as paid (simulation)</Button><p className="mt-2 text-sm text-mute">No real money moves.</p></div>}
      {can('rejected') && <Button variant="ghost" onClick={() => setForm('rejected')}>Not a fit</Button>}
    </div>
  );
}

function Applicant({ id, gig, back, onChange }) {
  const { meta } = useApp();
  const state = useLoad(`/applications/${id}`);
  const { busy, run } = useAction();
  const act = async (key, body, msg) => { const r = await run(key, () => post(`/applications/${id}/status`, body), msg); if (r) state.setData(r); onChange(); return r; };
  return (
    <Loaded state={state}>
      {(app) => {
        const a = app.candidate;
        return (
          <div className="space-y-5">
            <button type="button" onClick={back} className="link inline-flex items-center gap-1.5 lg:hidden"><ArrowLeft size={16} aria-hidden />All applicants</button>
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-4"><Avatar name={a.student.name} size={52} /><div className="min-w-40 flex-1"><h2 className="text-2xl">{a.student.name}</h2><p className="text-mute">{a.student.headline || 'No headline yet'}</p></div><div className="text-right"><Match value={a.match.score} /><div className="mt-1"><StatusBadge status={a.status} label={a.statusLabel} /></div></div></div>
              <div className="mt-5 border-t border-line pt-5"><Decision key={a.status} a={a} gig={gig} act={act} busy={busy} payments={app.payments} /></div>
            </section>
            {app.submissions.length > 0 && <section><h2 className="mb-3 text-xl">Submitted work</h2><div className="space-y-3">{app.submissions.map((w) => <WorkVersion key={w.id} w={w} />)}</div></section>}
            <section className="card p-5 sm:p-6"><h2 className="mb-2">Introduction</h2><p className="whitespace-pre-line text-soft">{a.intro}</p>{a.availabilityNote && <p className="mt-3 text-sm text-mute">Availability: {a.availabilityNote}</p>}{a.student.portfolio && <a href={a.student.portfolio} target="_blank" rel="noreferrer noopener" className="link mt-3 inline-flex items-center gap-1.5"><ExternalLink size={16} aria-hidden />Portfolio</a>}</section>
            {a.team.length > 0 && <section className="card p-5 sm:p-6"><h2 className="mb-3 flex items-center gap-2"><Users size={18} aria-hidden />The team</h2><ul className="space-y-2">{a.team.map((m) => <li key={m.id} className="flex justify-between gap-3"><span><span className="font-semibold">{m.name}</span>, {m.responsibility}</span><span className="num text-mute">{m.share}%</span></li>)}</ul></section>}
            <section><h2 className="mb-1 text-xl">Skill Passport</h2><p className="mb-3 text-mute">Attached and relevant proof comes first. Open it and judge the work yourself.</p>{a.evidence.length ? <div className="space-y-3">{a.evidence.map((e) => <EvidenceItem key={e.id} e={e}>{e.attached && <Badge className="mt-2">Attached to this application</Badge>}</EvidenceItem>)}</div> : <Notice tone="warn">No evidence yet. A short message or a small first task can help you decide.</Notice>}
              <p className="mb-2 mt-4 font-semibold">Self-reported skills</p><ul className="flex flex-wrap gap-2">{a.student.skills.map((s) => <li key={s.id}><Badge>{s.name}, {LEVELS[s.proficiency].toLowerCase()}</Badge></li>)}</ul></section>
            <div className="grid gap-5 xl:grid-cols-2"><section className="card p-5 sm:p-6"><h2 className="mb-4">How the match adds up</h2><MatchBreakdown breakdown={a.match.breakdown} /></section><section className="card p-5 sm:p-6"><h2 className="mb-4">Timeline</h2><StatusTimeline app={app} statuses={Object.fromEntries(Object.entries(meta.statuses).map(([k, s]) => [k, { ...s, next: '' }]))} /></section></div>
            <div className="flex flex-wrap gap-2">{!['applied', 'under_review', 'rejected', 'withdrawn'].includes(a.status) && <Button small variant="ghost" icon={MessageSquare} to={`/messages?with=${a.student.id}`}>Message {a.student.name.split(' ')[0]}</Button>}<ReportButton type="application" id={app.id} label="Report a problem" /></div>
          </div>
        );
      }}
    </Loaded>
  );
}

export default function Applicants() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const state = useLoad(`/gigs/${id}/applicants`);
  const { reload, data } = state;
  const { busy, run } = useAction();
  const [skill, setSkill] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState([]);
  const [comparing, setComparing] = useState(false);
  const current = Number(params.get('applicant')) || null;
  const marked = useRef(new Set());
  const status0 = data?.applicants.find((a) => a.id === current)?.status;
  const open = useCallback((a) => setParams(a ? { applicant: a } : {}), [setParams]);
  // Opening an application is what "Under review" means, so record it once.
  useEffect(() => {
    if (!current || status0 !== 'applied' || marked.current.has(current)) return;
    marked.current.add(current);
    post(`/applications/${current}/status`, { to: 'under_review' }).then(reload, () => {});
  }, [current, status0, reload]);
  return (
    <Loaded state={state}>
      {({ gig, applicants }) => {
        const list = applicants.filter((a) => (!skill || a.evidence.some((e) => e.skill_id === skill)) && (!status || a.status === status));
        const compare = applicants.filter((a) => picked.includes(a.id));
        return (
          <>
            <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div><div className="mb-2 flex items-center gap-2"><Badge tone={gig.status === 'open' ? 'win' : 'neutral'}>{gig.status[0].toUpperCase() + gig.status.slice(1)}</Badge><span className="num font-semibold">{rupees(gig.payment)}</span><span className="text-sm text-mute">due {date(gig.deadline)}</span></div><h1>{gig.title}</h1><GigFacts gig={gig} className="mt-2" /></div>
              <div className="flex gap-2">
                {gig.status === 'open' && !gig.applicantCount && <Button small variant="outline" icon={Pencil} to={`/employer/gigs/${gig.id}/edit`}>Edit</Button>}
                {['open', 'closed'].includes(gig.status) && <Button small variant="outline" busy={busy === 'c'} onClick={() => run('c', async () => { await post(`/gigs/${gig.id}/status`, { status: gig.status === 'open' ? 'closed' : 'open' }); reload(); }, gig.status === 'open' ? 'Closed to new applications.' : 'Open for applications again.')}>{gig.status === 'open' ? 'Close applications' : 'Reopen'}</Button>}
              </div>
            </header>
            {!applicants.length ? <Empty icon={Users} title="No applicants yet" action={<Button to="/employer/talent" variant="outline">Invite students</Button>}>Students who match will see this gig. You can also invite someone.</Empty> : (
              <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
                <div className={cx('space-y-4', current && 'max-lg:hidden')}>
                  <div className="grid grid-cols-2 gap-3"><Select label="Has proof of" value={skill} onValue={setSkill} options={[['', 'Any skill'], ...gig.requirements.map((r) => [r.skill_id, r.name])]} /><Select label="Status" value={status} onValue={setStatus} options={[['', 'All'], ...[...new Map(applicants.map((a) => [a.status, a.statusLabel]))]]} /></div>
                  <Button variant="outline" icon={Columns3} className="w-full" disabled={compare.length < 2} onClick={() => setComparing(true)}>{compare.length < 2 ? 'Tick two or three to compare' : `Compare ${compare.length} applicants`}</Button>
                  <ul className="space-y-3">
                    {list.map((a) => (
                      <li key={a.id} className={cx('card flex gap-3 p-4', a.id === current && 'border-brand ring-1 ring-brand')}>
                        <input type="checkbox" aria-label={`Compare ${a.student.name}`} className="mt-1 size-4 accent-brand" disabled={!picked.includes(a.id) && picked.length >= 3} checked={picked.includes(a.id)} onChange={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])} />
                        <button type="button" aria-current={a.id === current} onClick={() => open(a.id)} className="min-w-0 flex-1 text-left"><span className="flex justify-between gap-2"><span className="font-semibold">{a.student.name}{a.team.length > 0 && ' and team'}</span><Match value={a.match.score} /></span><span className="mt-0.5 block text-sm text-soft">{part(a, 'evidence').reason}</span><span className="mt-2 block"><StatusBadge status={a.status} label={a.statusLabel} /></span></button>
                      </li>
                    ))}
                    {!list.length && <p className="py-6 text-center text-mute">No applicants match these filters.</p>}
                  </ul>
                  <p className="text-sm text-mute">Ordered by proof for this gig, then overall match.</p>
                </div>
                <div className={cx('min-w-0', !current && 'max-lg:hidden')}>{current ? <Applicant key={`${current}-${status0 === 'applied'}`} id={current} gig={gig} back={() => open(null)} onChange={reload} /> : <Empty icon={Users} title="Choose an applicant">Open someone to see their proof. They will be told their application is under review.</Empty>}</div>
              </div>
            )}
            <Modal wide open={comparing} onClose={() => setComparing(false)} title="Compare applicants"><Compare list={compare} gig={gig} /></Modal>
          </>
        );
      }}
    </Loaded>
  );
}
