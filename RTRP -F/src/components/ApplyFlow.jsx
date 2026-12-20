/* Guided application: check the fit, show proof, confirm and send. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { post } from '../lib/api';
import { andList, clock, cx, date, rupees } from '../lib/format';
import { useAction, useApp } from '../lib/hooks';
import { Match, RiskBadge, SkillStates } from './gig';
import { Button, Input, Notice } from './ui';

export function ApplyFlow({ gig, team }) {
  const { busy, run } = useAction();
  const { user } = useApp();
  const navigate = useNavigate();
  const evidence = team ? team.evidence : gig.evidence;
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(evidence.map((e) => e.id));
  const [intro, setIntro] = useState('');
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const [risk, setRisk] = useState(false);
  const high = gig.risk.level === 'high';
  const slot = gig.match.schedule.slots[0];
  const known = gig.match.skills.filter((s) => s.state !== 'missing').map((s) => (s.state === 'related' ? s.via : s.name));
  // A starting point made only from facts already on the profile.
  const suggest = () => setIntro(`Hi, I'm ${user.name.split(' ')[0]}. I can help with ${gig.title.charAt(0).toLowerCase()}${gig.title.slice(1)}.${known.length ? ` I use ${andList([...new Set(known)])}` : ''}${picked.length ? ', and I have attached a sample of my work.' : known.length ? '.' : ''}${slot ? ` I can start on ${slot.day}, ${date(slot.date)}.` : ''}`);
  const send = async () => {
    const app = await run('send', () => post('/applications', { gigId: gig.id, teamId: team?.id, intro, availabilityNote: note, confirmAvailability: sure, evidenceIds: picked, acceptRisk: risk }));
    if (app) navigate(`/applications/${app.id}`, { state: { sent: true } });
  };
  return (
    <div>
      <ol className="mb-6 flex gap-2 text-sm font-semibold">{['Check the fit', 'Show your proof', 'Confirm and send'].map((t, i) => <li key={t} aria-current={i === step ? 'step' : undefined} className={cx('flex-1 border-t-4 pt-2', i <= step ? 'border-brand text-brand-dark' : 'border-line text-mute')}>{t}</li>)}</ol>
      {step === 0 && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">{team ? <p className="text-lg font-semibold">{team.name}</p> : <Match value={gig.match.score} big />}<RiskBadge risk={gig.risk} /></div>
          <div><p className="mb-2 font-semibold">You will deliver</p><ul className="list-disc space-y-1 pl-5">{gig.deliverables.map((d) => <li key={d}>{d}</li>)}</ul></div>
          <div><p className="mb-2 font-semibold">Skills</p><SkillStates skills={gig.match.skills} /></div>
          {high && <Notice tone="risk" title="We recommend you do not apply">{gig.risk.signals.filter((s) => s.level === 'high').map((s) => s.detail).join(' ')}<label className="mt-3 flex gap-2 font-semibold"><input type="checkbox" className="mt-1 size-4" checked={risk} onChange={(e) => setRisk(e.target.checked)} />I have read these warnings</label></Notice>}
          <div className="flex justify-end"><Button onClick={() => setStep(1)} disabled={high && !risk}>Continue<ArrowRight size={17} aria-hidden /></Button></div>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <p className="font-semibold">Evidence</p>
            {evidence.length ? (
              <><p className="mb-3 text-sm text-mute">We attached what fits this gig. Untick anything you do not want to share.</p><ul className="space-y-2">{evidence.map((e) => <li key={e.id}><label className="flex cursor-pointer gap-3 rounded-lg border border-line p-3"><input type="checkbox" className="mt-1 size-4 accent-brand" checked={picked.includes(e.id)} onChange={() => setPicked(picked.includes(e.id) ? picked.filter((x) => x !== e.id) : [...picked, e.id])} /><span><span className="font-semibold">{e.title}</span><span className="block text-sm text-mute">{e.skill}, {e.methodLabel.toLowerCase()}</span></span></label></li>)}</ul></>
            ) : <Notice tone="warn" title="No evidence yet" className="mt-2">You can still apply, but proof helps employers choose you.{gig.bridge.challenges[0] && <Button small variant="outline" className="mt-3" to={`/passport/challenge/${gig.bridge.challenges[0].id}`}>Take a {gig.bridge.challenges[0].minutes}-minute challenge</Button>}</Notice>}
          </div>
          <div>
            <Input textarea label={team ? 'Introduce your team' : 'Introduce yourself'} minLength={20} maxLength={600} value={intro} onValue={setIntro} hint={`${intro.length}/600. Two or three sentences are enough.`} placeholder="What will you do, and what have you made that is similar?" />
            {!intro && !team && <Button small variant="ghost" className="mt-1" onClick={suggest}>Write a first draft from my profile</Button>}
          </div>
          <div className="flex justify-between"><Button variant="ghost" onClick={() => setStep(0)}>Back</Button><Button onClick={() => setStep(2)} disabled={intro.trim().length < 20}>Continue<ArrowRight size={17} aria-hidden /></Button></div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-4 rounded-xl bg-paper p-4"><div><dt className="text-sm text-mute">Agreed payment (simulated)</dt><dd className="num font-semibold">{rupees(gig.payment)}</dd></div><div><dt className="text-sm text-mute">Deadline</dt><dd className="font-semibold">{date(gig.deadline)}</dd></div></dl>
          {slot && !team && <p className="text-soft">Your schedule has room on {gig.match.schedule.slots.map((s) => `${s.day} ${date(s.date)} from ${clock(s.start)}`).join(', then ')}.</p>}
          <Input label="When can you work on it? (optional)" maxLength={300} value={note} onValue={setNote} placeholder="For example, weekday evenings after 5 pm" />
          <label className="flex cursor-pointer gap-3"><input type="checkbox" className="mt-1 size-4 accent-brand" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span className="font-semibold">{team ? 'We' : 'I'} can finish this before the deadline without missing college.</span></label>
          <div className="flex justify-between"><Button variant="ghost" onClick={() => setStep(1)}>Back</Button><Button busy={busy === 'send'} disabled={!sure} onClick={send}>Send application</Button></div>
        </div>
      )}
    </div>
  );
}
