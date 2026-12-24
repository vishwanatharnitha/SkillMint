import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ClipboardList, MessageSquare, Play, Users } from 'lucide-react';
import { post } from '../lib/api';
import { date, rupees, when } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { EvidenceItem, FilePicker, ReportButton, StatusBadge, StatusTimeline, WorkVersion } from '../components/shared';
import { Button, Empty, Input, Loaded, Modal, Notice, PageHead, Tabs } from '../components/ui';

const DONE = ['rejected', 'withdrawn', 'payment_received'];
const WORK = ['selected', 'in_progress', 'submitted', 'revision_requested', 'approved', 'payment_pending'];
const FILTERS = { all: () => true, waiting: (a) => !DONE.includes(a.status) && !WORK.includes(a.status), working: (a) => WORK.includes(a.status), done: (a) => DONE.includes(a.status) };

export function Applications() {
  const state = useLoad('/applications');
  const [tab, setTab] = useState('all');
  return (
    <>
      <PageHead title="My Applications">From sent to paid.</PageHead>
      <Loaded state={state}>
        {(apps) => (!apps.length ? <Empty icon={ClipboardList} title="No applications yet" action={<Button to="/gigs">Find a gig</Button>}>Apply for a gig and follow each step here.</Empty> : (
          <>
            <Tabs label="Filter applications" value={tab} onChange={setTab} tabs={[['all', 'All'], ['waiting', 'Waiting'], ['working', 'Working'], ['done', 'Closed']].map(([k, l]) => [k, l, apps.filter(FILTERS[k]).length])} />
            <ul className="mt-5 space-y-3">
              {apps.filter(FILTERS[tab]).map((a) => (
                <li key={a.id}>
                  <Link to={`/applications/${a.id}`} className="card flex flex-wrap items-center gap-x-5 gap-y-2 p-5 hover:border-edge">
                    <span className="min-w-52 flex-1"><span className="text-lg font-semibold">{a.title}</span><span className="block text-sm text-mute">{a.org_name}{a.team_name ? `, with ${a.team_name}` : ''}. Updated {when(a.updated_at)}</span></span>
                    <StatusBadge status={a.status} label={a.statusLabel} /><span className="num text-xl font-semibold">{rupees(a.payment)}</span>
                  </Link>
                </li>
              ))}
              {!apps.some(FILTERS[tab]) && <p className="py-8 text-center text-mute">Nothing in this group.</p>}
            </ul>
          </>
        ))}
      </Loaded>
    </>
  );
}

function SubmitWork({ app, onDone }) {
  const { busy, run } = useAction();
  const [f, setF] = useState({ body: '', link: '', file: null });
  const empty = !f.body.trim() && !f.link.trim() && !f.file;
  return (
    <form className="card space-y-4 p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); const r = await run('s', () => post(`/applications/${app.id}/submissions`, { body: f.body, link: f.link.trim(), fileId: f.file?.id }), 'Work sent to the employer.'); if (r) onDone(r); }}>
      <div><h2 className="text-xl">{app.status === 'revision_requested' ? 'Submit a new version' : 'Submit your work'}</h2><p className="text-mute">Use any one of these, or combine them.</p></div>
      <div className="rounded-lg bg-paper p-4"><p className="font-semibold">Before you send, check that you have</p><ul className="mt-1 list-disc pl-5 text-soft">{app.gig.deliverables.map((d) => <li key={d}>{d}</li>)}</ul></div>
      <Input label="Link to your work" type="url" placeholder="https://" value={f.link} onValue={(link) => setF({ ...f, link })} />
      <div><p className="mb-1.5 font-semibold">File</p><FilePicker file={f.file} onFile={(file) => setF({ ...f, file })} /></div>
      <Input textarea label="Written answer or note" maxLength={5000} value={f.body} onValue={(body) => setF({ ...f, body })} />
      <Button type="submit" busy={busy} disabled={empty}>Submit work</Button>
    </form>
  );
}

export function ApplicationDetail() {
  const { id } = useParams();
  const { meta } = useApp();
  const sent = useLocation().state?.sent;
  const state = useLoad(`/applications/${id}`);
  const { busy, run } = useAction();
  const [leaving, setLeaving] = useState(false);
  const move = (to, msg) => run(to, () => post(`/applications/${id}/status`, { to }).then(state.setData), msg);
  return (
    <Loaded state={state}>
      {(a) => {
        const lead = a.viewer === 'student';
        const revision = a.status === 'revision_requested' && a.submissions[0];
        return (
          <div className="grid gap-6 lg:grid-cols-[1fr_310px]">
            <div className="min-w-0 space-y-6">
              <header><StatusBadge status={a.status} label={a.statusLabel} /><h1 className="mt-3"><Link to={`/gigs/${a.gig.id}`} className="hover:underline">{a.gig.title}</Link></h1><p className="mt-1 text-mute">{a.gig.employer.name}, due {date(a.gig.deadline)}</p></header>
              {sent && a.status === 'applied' && <Notice tone="win" title="Application sent">{a.gig.employer.name} can now see your introduction and proof. We will notify you when something changes. While you wait, you can <Link to="/passport" className="font-semibold underline">add more proof</Link>.</Notice>}
              {!sent && <Notice tone={{ revision_requested: 'warn', rejected: 'brand', payment_received: 'win', selected: 'win', approved: 'win' }[a.status] || 'brand'} title={a.meaning.student}>{a.meaning.next}</Notice>}
              {!lead && <Notice>Your team lead sends updates and work for this gig.</Notice>}
              {lead && a.status === 'selected' && <div className="card p-6"><h2 className="text-xl">Ready to start?</h2><p className="mt-1 text-soft">You agreed on {rupees(a.gig.payment)} (simulated), due {date(a.gig.deadline)}. Starting tells the employer you are on it.</p><Button icon={Play} className="mt-4" busy={busy === 'in_progress'} onClick={() => move('in_progress', 'Great. The employer knows you have started.')}>Start this gig</Button></div>}
              {revision?.feedback && <Notice tone="warn" title="What to change">{revision.feedback}</Notice>}
              {lead && ['in_progress', 'revision_requested'].includes(a.status) && <SubmitWork key={a.status} app={a} onDone={state.setData} />}
              {a.submissions.length > 0 && <section><h2 className="mb-3 text-xl">Submitted work</h2><div className="space-y-3">{a.submissions.map((w) => <WorkVersion key={w.id} w={w} />)}</div></section>}
              {a.rating && <section className="card p-5"><h2>Employer feedback</h2><p className="num mt-1 font-semibold text-win">{a.rating} out of 5</p>{a.feedback && <p className="mt-1 text-soft">“{a.feedback}”</p>}</section>}
              {a.status === 'rejected' && <section className="card p-6"><h2 className="text-xl">Turn this into your next step</h2><p className="mt-1 text-soft">You covered {a.match.coverage}% of the skills{a.match.breakdown.find((b) => b.key === 'evidence').points < 12 ? ', and stronger proof would have helped most' : ' and had good proof. Sometimes it comes down to timing'}.</p><div className="mt-4 flex flex-wrap gap-3"><Button to={`/gigs/${a.gig.id}`}>Open Skill Bridge</Button><Button variant="outline" to="/gigs?eligible=1">Find another gig</Button></div></section>}
              <section><h2 className="mb-3 text-xl">What you sent</h2><div className="card p-5"><p className="whitespace-pre-line text-soft">{a.intro}</p>{a.availabilityNote && <p className="mt-3 text-sm text-mute">Availability: {a.availabilityNote}</p>}</div>{a.attached.length > 0 && <div className="mt-3 space-y-3">{a.attached.map((e) => <EvidenceItem key={e.id} e={e} />)}</div>}</section>
            </div>
            <aside className="space-y-4">
              <section className="card p-5"><h2 className="mb-4">Progress</h2><StatusTimeline app={a} statuses={meta.statuses} /></section>
              <section className="card p-5">
                <h2 className="mb-2">Payment (simulated)</h2>
                {a.payments.length ? a.payments.map((p) => <dl key={p.id} className="grid grid-cols-2 gap-y-1.5 border-t border-line py-3 first:border-0 first:pt-0"><dt className="text-mute">Amount</dt><dd className="num text-right font-semibold">{rupees(p.amount)}</dd><dt className="text-mute">Status</dt><dd className="text-right font-semibold">{p.status === 'received' ? 'Received' : 'Pending'}</dd><dt className="text-mute">{p.status === 'received' ? 'Recorded' : 'Expected by'}</dt><dd className="text-right font-semibold">{p.status === 'received' ? when(p.received_at) : date(p.expected_date)}</dd></dl>)
                  : <p className="text-soft">{DONE.includes(a.status) ? 'No payment for this application.' : `Agreed: ${rupees(a.gig.payment)}. It is recorded after your work is approved.`}</p>}
              </section>
              <div className="flex flex-col items-start gap-1">
                {['shortlisted', ...WORK, 'payment_received'].includes(a.status) && <Button variant="ghost" small icon={MessageSquare} to={`/messages?with=${a.gig.employer.id}`}>Message the employer</Button>}
                {a.teamId && <Button variant="ghost" small icon={Users} to={`/teams/${a.teamId}`}>Open team space</Button>}
                <ReportButton type="application" id={a.id} label="Report a problem or dispute" />
                {a.actions.includes('withdrawn') && <Button variant="ghost" small onClick={() => setLeaving(true)}>Withdraw application</Button>}
              </div>
              <Modal open={leaving} onClose={() => setLeaving(false)} title="Withdraw this application?"><p className="text-soft">The employer will be told. You cannot apply for this gig again.</p><div className="mt-5 flex gap-3"><Button variant="danger" busy={busy === 'withdrawn'} onClick={async () => { await move('withdrawn', 'Application withdrawn.'); setLeaving(false); }}>Withdraw</Button><Button variant="ghost" onClick={() => setLeaving(false)}>Keep it</Button></div></Modal>
            </aside>
          </div>
        );
      }}
    </Loaded>
  );
}
