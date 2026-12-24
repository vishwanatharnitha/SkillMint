/* Jury guide: shows the next step of the story, switches accounts and resets the demo. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { api, post } from '../lib/api';
import { cx, rupees } from '../lib/format';
import { useAction, useApp } from '../lib/hooks';
import { Badge, Button, Modal } from './ui';

const STORY = 'first500.story'; // the student whose journey is being followed, with their session

export default function DemoGuide() {
  const { user, meta, version, demoLogin, resumeSession } = useApp();
  const [journey, setJourney] = useState(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { busy, run } = useAction();
  const navigate = useNavigate();

  // Following a student account makes it the one the guide tracks.
  useEffect(() => {
    if (user.accountType === 'student') sessionStorage.setItem(STORY, JSON.stringify({ id: user.id, token: user.session }));
    const story = JSON.parse(sessionStorage.getItem(STORY) || 'null');
    let live = true;
    api(`/demo/journey${story ? `?student=${story.id}` : ''}`).then((j) => live && setJourney(j), () => {});
    return () => { live = false; };
  }, [user.id, user.accountType, user.session, version]);

  if (!journey) return null;
  // Once everything is done, still offer the way back to the student's milestone.
  const next = journey.next || (user.id === journey.student.id ? null : journey.steps.at(-1));
  async function go(step) {
    setOpen(false);
    await run('go', async () => {
      if (step.who === 'student' && user.id !== journey.student.id) {
        const story = JSON.parse(sessionStorage.getItem(STORY) || 'null');
        const ended = (e) => { if (e.status !== 401) throw e; return false; }; // logged out since
        if (story?.id !== journey.student.id || !await resumeSession(story.token).catch(ended)) {
          if (!journey.student.key) throw new Error(`Log in as ${journey.student.name} to continue.`);
          await demoLogin(journey.student.key);
        }
      } else if (step.who === 'employer') {
        if (!journey.employer.key) throw new Error(`${journey.employer.name} is not a quick-switch account. Apply to a Campus Canvas Events gig to follow the guide.`);
        await demoLogin(journey.employer.key);
      }
      navigate(step.link);
    });
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Demo guide" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-soft hover:border-edge hover:text-ink">Demo{next && <span className="num text-mute">{next.n}/{journey.steps.length}</span>}</button>
      <Modal open={open} onClose={() => { setOpen(false); setConfirm(false); }} title="Demo guide" wide>
        {next && <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand-soft p-4"><p><span className="num block text-sm text-soft">Step {next.n} of {journey.steps.length}</span><span className="font-bold">{next.label}</span></p><Button small busy={busy === 'go'} onClick={() => go(next)}>{next.who === 'student' ? 'Continue as student' : 'Continue as employer'}<ArrowRight size={15} aria-hidden /></Button></div>}
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="mb-3 text-soft">{journey.student.name} has received {rupees(journey.total)} in simulated payments. Ticks come from saved data.</p>
            <ol className="space-y-0.5">
              {journey.steps.map((s) => (
                <li key={s.n}>
                  <button type="button" onClick={() => go(s)} className={cx('flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-paper', next?.n === s.n && 'bg-brand-soft')}>
                    <span className={cx('num flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', s.done ? 'bg-win text-on' : 'border border-edge text-mute')}>{s.done ? <Check size={14} aria-label="Done" /> : s.n}</span>
                    <span className="flex-1">{s.label}</span><span className="text-sm text-mute">{s.who === 'student' ? 'Student' : 'Employer'}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="mb-2">Switch account</h3>
            <ul className="space-y-2">
              {meta.demoAccounts.map((a) => (
                <li key={a.key}>
                  <button type="button" disabled={Boolean(busy)} onClick={() => run(a.key, async () => { await demoLogin(a.key); setOpen(false); navigate('/'); })} className="w-full rounded-lg border border-line p-3 text-left hover:border-edge">
                    <span className="flex items-center justify-between gap-2 font-semibold">{a.name}<Badge tone={a.type === 'student' ? 'brand' : a.type === 'employer' ? 'win' : 'neutral'}>{a.type}</Badge></span>
                    <span className="block text-sm text-mute">{a.note}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-lg bg-paper p-4">
              {confirm ? (
                <>
                  <p className="font-semibold">Reset the demo?</p>
                  <p className="mt-1 text-sm text-soft">This removes every account and change in the demo workspace, including ones you registered there. Live accounts are not touched.</p>
                  <div className="mt-3 flex gap-2">
                    <Button small busy={busy === 'reset'} onClick={() => run('reset', async () => { await post('/demo/reset'); sessionStorage.removeItem(STORY); await demoLogin('ananya'); setOpen(false); setConfirm(false); navigate('/'); }, 'Demo reset. You are Ananya again.')}>Reset demo</Button>
                    <Button small variant="ghost" onClick={() => setConfirm(false)}>Keep it</Button>
                  </div>
                </>
              ) : <Button small variant="outline" icon={RotateCcw} onClick={() => setConfirm(true)}>Reset the demo</Button>}
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
