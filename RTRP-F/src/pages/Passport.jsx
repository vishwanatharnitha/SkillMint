import { useState } from 'react';
import { ArrowRight, BadgeCheck, Check, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { del, patch, post } from '../lib/api';
import { LEVELS, cx } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { EvidenceItem, FilePicker } from '../components/shared';
import { Badge, Button, Empty, Input, Loaded, Modal, Notice, PageHead, Progress, Section, Select } from '../components/ui';

function AddSample({ student, onDone }) {
  const { busy, run } = useAction();
  const [f, setF] = useState({ skillId: student.skills[0]?.skill_id || '', title: '', url: '', detail: '', file: null });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run('a', () => post('/student/evidence', { ...f, url: f.url.trim(), fileId: f.file?.id }), 'Work sample added.')) onDone(); }}>
      <Input label="Title" required minLength={3} maxLength={160} value={f.title} onValue={(title) => setF({ ...f, title })} placeholder="Poster for our coding club" />
      <Select label="Which skill does it show?" value={f.skillId} onValue={(skillId) => setF({ ...f, skillId })} options={student.skills.map((s) => [s.skill_id, s.name])} />
      <Input label="Link" type="url" placeholder="https://" value={f.url} onValue={(url) => setF({ ...f, url })} />
      <FilePicker file={f.file} onFile={(file) => setF({ ...f, file })} label="Or upload a file" />
      <Input textarea label="What did you do? (optional)" maxLength={1000} value={f.detail} onValue={(detail) => setF({ ...f, detail })} />
      <Button type="submit" busy={busy} disabled={!f.title || (!f.url.trim() && !f.file)}>Add to passport</Button>
    </form>
  );
}

export default function Passport() {
  const state = useLoad('/student/passport');
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAction();
  return (
    <>
      <PageHead title="Skill Passport" action={<Button variant="outline" icon={Plus} onClick={() => setAdding(true)} disabled={!state.data}>Add a work sample</Button>}>Your skills and the proof behind them.</PageHead>
      <Loaded state={state}>
        {({ student, challenges, feedback }) => {
          const open = challenges.filter((c) => !c.passed).sort((a, b) => b.relevant - a.relevant);
          return (
            <div className="space-y-10">
              {student.skills.length ? (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {student.skills.map((s) => {
                    const proof = student.evidence.filter((e) => e.skill_id === s.skill_id);
                    const best = proof[0];
                    const shown = best && best.kind !== 'sample';
                    return (
                      <li key={s.skill_id} className={cx('card p-5', shown && 'border-win/40')}>
                        <div className="flex items-start justify-between gap-3"><h3 className="text-lg">{s.name}</h3>{shown ? <Badge tone="win" icon={BadgeCheck}>Shown</Badge> : <Badge>Self-reported</Badge>}</div>
                        <p className="mt-1 text-sm text-mute">You rated yourself: {LEVELS[s.proficiency].toLowerCase()}</p>
                        <Progress value={best?.strength || 0} tone="win" label={`Evidence strength for ${s.name}`} className="mt-4" />
                        <p className="mt-2 text-sm text-soft">{best ? `Strongest proof: ${best.methodLabel.toLowerCase()}` : 'No proof yet'}</p>
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty icon={BadgeCheck} title="No skills yet" action={<Button to="/onboarding">Start Skill DNA</Button>} />}

              <Section title="Practice challenges" hint="Short and unpaid. You never do real client work here.">
                <div className="grid gap-4 sm:grid-cols-2">
                  {[...open, ...challenges.filter((c) => c.passed)].map((c) => (
                    <article key={c.id} className="card relative flex flex-col p-5 hover:border-edge">
                      <div className="flex flex-wrap gap-2">{c.passed ? <Badge tone="win" icon={Check}>Completed{c.best !== null && `, ${c.best}%`}</Badge> : c.relevant && <Badge tone="brand">Matches your skills</Badge>}<Badge>{c.minutes} min</Badge></div>
                      <h3 className="mt-3 text-lg"><Link to={`/passport/challenge/${c.id}`} className="after:absolute after:inset-0">{c.title}</Link></h3>
                      <p className="mt-1 flex-1 text-soft">{c.brief}</p>
                      <p className="mt-3 flex items-center justify-between text-sm text-mute">{c.methodLabel}<ArrowRight size={18} aria-hidden className="text-brand-dark" /></p>
                    </article>
                  ))}
                </div>
              </Section>

              <Section title="Evidence" hint="Hidden items are never shown to employers unless you attach them to an application.">
                {student.evidence.length ? <div className="space-y-3">{student.evidence.map((e) => (
                  <EvidenceItem key={e.id} e={e}>
                    <button type="button" disabled={Boolean(busy)} onClick={() => run(e.id, async () => { await patch(`/student/evidence/${e.id}`, { visible: !e.visible }); state.reload(); }, e.visible ? 'Hidden from employers.' : 'Visible to employers.')} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink">{e.visible ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />}{e.visible ? 'Visible. Hide it' : 'Hidden. Show it'}</button>
                    {e.kind === 'sample' && <button type="button" disabled={Boolean(busy)} onClick={() => run(e.id, async () => { await del(`/student/evidence/${e.id}`); state.reload(); }, 'Work sample removed.')} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink"><Trash2 size={15} aria-hidden />Remove</button>}
                  </EvidenceItem>
                ))}</div> : <Empty title="Nothing to show yet">Complete one challenge or add something you made for a class, club or friend.</Empty>}
              </Section>
              {feedback.length > 0 && <Section title="Employer feedback"><ul className="grid gap-4 sm:grid-cols-2">{feedback.map((f) => <li key={f.title} className="card p-5"><p className="num font-semibold text-win">{f.rating} out of 5</p>{f.feedback && <p className="mt-1">“{f.feedback}”</p>}<p className="mt-2 text-sm text-mute">{f.org_name}, {f.title}</p></li>)}</ul></Section>}
              <Notice>This passport is a record of practice and platform work. It is not a professional certificate.</Notice>
              <Modal open={adding} onClose={() => setAdding(false)} title="Add a work sample"><AddSample student={student} onDone={() => { setAdding(false); state.reload(); }} /></Modal>
            </div>
          );
        }}
      </Loaded>
    </>
  );
}
