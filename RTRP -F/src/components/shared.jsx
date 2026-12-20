/* Pieces shared by student and employer screens. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ExternalLink, Flag, Upload } from 'lucide-react';
import { download, post, upload } from '../lib/api';
import { cx, rupees, when } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { Badge, Button, Input, Modal, Progress, Select, Tooltip } from './ui';

const STATUS_TONE = { applied: 'neutral', under_review: 'neutral', shortlisted: 'neutral', selected: 'win', rejected: 'neutral', withdrawn: 'neutral', in_progress: 'neutral', submitted: 'neutral', revision_requested: 'warn', approved: 'win', payment_pending: 'warn', payment_received: 'win' };
export const StatusBadge = ({ status, label }) => <Badge tone={STATUS_TONE[status]}>{label}</Badge>;

const METHOD_TONE = { auto_checked: 'win', employer_approved: 'win', checks_and_self: 'neutral', self_review: 'neutral', self_added: 'neutral' };
export function EvidenceItem({ e, children }) {
  const { run, busy } = useAction();
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2"><p className="mr-auto font-semibold">{e.title}</p><Tooltip text={e.methodNote}><Badge tone={METHOD_TONE[e.method]}>{e.methodLabel}</Badge></Tooltip></div>
      <p className="mt-0.5 text-sm text-mute">{e.skill}{e.owner ? `, by ${e.owner}` : ''}{e.score !== null ? `, ${e.score}% of checks passed` : ''}</p>
      {e.detail && <p className="mt-2 whitespace-pre-line break-words text-soft">{e.detail}</p>}
      <div className="flex flex-wrap items-center gap-4">
        {e.url && <a href={e.url} target="_blank" rel="noreferrer noopener" className="link mt-2 inline-flex items-center gap-1.5 text-sm"><ExternalLink size={15} aria-hidden />Open link</a>}
        {e.fileId && <button type="button" disabled={busy} onClick={() => run('d', () => download(e.fileId, e.title))} className="link mt-2 inline-flex items-center gap-1.5 text-sm"><Download size={15} aria-hidden />Download file</button>}
        {children}
      </div>
    </div>
  );
}

export function FilePicker({ file, onFile, label = 'Upload a file' }) {
  const { busy, run } = useAction();
  return (
    <div>
      <label className={cx('flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-edge px-4 py-3 font-semibold text-soft focus-within:outline-[2.5px] focus-within:outline-brand hover:border-edge hover:underline', busy && 'opacity-60')}>
        <Upload size={17} aria-hidden />{busy ? 'Uploading…' : file ? file.name : label}
        <input type="file" className="sr-only" disabled={Boolean(busy)} accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.docx,.xlsx,.pptx" onChange={async (ev) => {
          const f = ev.target.files[0];
          ev.target.value = '';
          if (!f) return;
          const saved = await run('up', () => { if (f.size > 3 * 1024 * 1024) throw new Error('That file is over 3 MB. Try a smaller one or share a link.'); return upload(f); });
          if (saved) onFile(saved);
        }} />
      </label>
      <p className="mt-1.5 text-sm text-mute">Images, PDF, text, CSV or Office files up to 3 MB.</p>
    </div>
  );
}

export function ReportButton({ type, id, label = 'Report this gig', reported }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ reason: '', details: '' });
  const { data } = useLoad(open ? '/reports' : null);
  const { busy, run } = useAction();
  if (sent || reported) return <p className="inline-flex items-center gap-2 text-sm text-mute"><Flag size={15} aria-hidden />You reported this. An admin will review it.</p>;
  return (
    <>
      <Button variant="ghost" small icon={Flag} onClick={() => setOpen(true)}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={label}>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run('r', () => post('/reports', { targetType: type, targetId: id, ...form }), 'Report sent. Thank you.')) { setSent(true); setOpen(false); } }}>
          <Select label="What is wrong?" required value={form.reason} onValue={(reason) => setForm({ ...form, reason })} options={[['', 'Choose a reason'], ...(data?.reasons || []).map((r) => [r, r])]} />
          <Input textarea label="What happened? (optional)" maxLength={1000} value={form.details} onValue={(details) => setForm({ ...form, details })} hint="Do not include passwords, OTPs or bank details." />
          <Button type="submit" busy={busy} disabled={!form.reason}>Send report</Button>
        </form>
      </Modal>
    </>
  );
}

/* First ₹500 progress. It fills only when a payment is received. */
export function MissionTicket({ mission, next }) {
  return (
    <section aria-label="First ₹500 Mission" className={cx('card grid gap-6 p-5 sm:p-6 md:gap-10', next && 'md:grid-cols-[1fr_280px]')}>
      <div>
        <p className="num text-3xl font-bold">{rupees(mission.received)}<span className="text-lg font-semibold text-mute"> / {rupees(mission.goal)}</span></p>
        <Progress value={mission.percent} label="Progress to first ₹500" className="mt-4" />
        <p className="mt-3 text-sm text-mute">{mission.remaining ? `${mission.percent}% completed. ${rupees(mission.remaining)} to go.` : 'Milestone reached.'}{mission.pending > 0 && ` ${rupees(mission.pending)} is pending and not counted yet.`} Payments are simulated.</p>
      </div>
      {next && (
        <div className="border-line max-md:border-t max-md:pt-5 md:border-l md:pl-8">
          <p className="text-sm text-mute">Next step</p>
          <p className="mt-0.5 font-bold leading-snug">{next.title}</p>
          <Button small to={next.to} className="mt-4">{next.cta}</Button>
        </div>
      )}
    </section>
  );
}

const MAIN_PATH = ['applied', 'under_review', 'shortlisted', 'selected', 'in_progress', 'submitted', 'approved', 'payment_pending', 'payment_received'];
export function StatusTimeline({ app, statuses }) {
  const closed = ['rejected', 'withdrawn'].includes(app.status);
  const here = app.status === 'revision_requested' ? 'in_progress' : app.status;
  const ahead = closed ? [] : MAIN_PATH.slice(MAIN_PATH.indexOf(here) + 1);
  const Dot = ({ kind }) => <span aria-hidden className={cx('absolute -left-[9px] top-1 size-4 rounded-full border-[3px] border-panel', { past: 'bg-win', now: 'bg-brand ring-4 ring-brand-soft', next: 'bg-edge' }[kind])} />;
  const who = { employer: 'by the employer', student: 'by the student', system: 'automatically' };
  return (
    <ol className="ml-2 border-l-2 border-line">
      {app.history.map((h, i) => {
        const now = i === app.history.length - 1;
        return (
          <li key={h.id} aria-current={now ? 'step' : undefined} className="relative pb-5 pl-6">
            <Dot kind={now && h.to_status !== 'payment_received' ? 'now' : 'past'} />
            <p className="font-semibold">{h.label}</p>
            <p className="text-sm text-mute"><time>{when(h.created_at)}</time>, {h.actor_role === app.viewer ? 'by you' : who[h.actor_role]}</p>
            {now && <p className="mt-1 text-soft">{statuses[h.to_status].next}</p>}
            {h.note && h.actor_role !== 'system' && <p className="mt-1.5 rounded-lg bg-paper px-3 py-2 text-soft">“{h.note}”</p>}
          </li>
        );
      })}
      {ahead.map((s) => <li key={s} className="relative pb-4 pl-6 text-mute last:pb-0"><Dot kind="next" /><span className="sr-only">Later: </span>{statuses[s].label}</li>)}
    </ol>
  );
}
export function WorkVersion({ w }) {
  const { run, busy } = useAction();
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">Version {w.version}</p><p className="text-sm text-mute">{when(w.created_at)}</p></div>
      {w.body && <p className="mt-2 whitespace-pre-line break-words text-soft">{w.body}</p>}
      <div className="mt-2 flex flex-wrap gap-4">
        {w.link && <a href={w.link} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1.5 break-all text-sm"><ExternalLink size={15} aria-hidden className="shrink-0" />{w.link}</a>}
        {w.file_id && <button type="button" disabled={busy} onClick={() => run('d', () => download(w.file_id, w.file_name))} className="link inline-flex items-center gap-1.5 text-sm"><Download size={15} aria-hidden />{w.file_name}</button>}
      </div>
      {w.feedback && <p className={cx('mt-3 rounded-lg px-3 py-2', w.status === 'approved' ? 'bg-win-soft text-win' : 'bg-warn-soft text-warn')}><span className="font-semibold">Feedback:</span> {w.feedback}</p>}
    </div>
  );
}
export const TextLink = ({ to, children }) => <Link to={to} className="link whitespace-nowrap text-sm">{children}</Link>;
