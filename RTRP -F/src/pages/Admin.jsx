import { useState } from 'react';
import { post } from '../lib/api';
import { plural, rupees, when } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { RiskBadge } from '../components/gig';
import { Badge, Button, Input, Loaded, Modal, PageHead, Tabs } from '../components/ui';

export default function Admin() {
  const state = useLoad('/admin/overview');
  const { busy, run } = useAction();
  const [tab, setTab] = useState('reports');
  const [ask, setAsk] = useState(null); // { title, label, cta, send }
  const [text, setText] = useState('');
  const act = async (key, fn, msg) => { if (await run(key, fn, msg)) { setAsk(null); setText(''); state.reload(); } };
  const start = (a) => { setText(a.draft || ''); setAsk(a); };
  return (
    <>
      <PageHead title="Moderation">Reports, risky listings and simulated verification for this workspace.</PageHead>
      <Loaded state={state}>
        {({ stats, reports, flagged, verifications, users }) => {
          const open = reports.filter((r) => r.status === 'open');
          const row = 'flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-5';
          const none = (t) => <p className="p-6 text-center text-mute">{t}</p>;
          return (
            <div className="space-y-7">
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-6">{[['Students', stats.students], ['Employers', stats.employers], ['Open gigs', stats.openGigs], ['Applications', stats.applications], ['Open reports', stats.openReports], ['Paid, simulated', rupees(stats.paid)]].map(([k, n]) => <div key={k} className="bg-panel p-4"><dt className="text-sm text-mute">{k}</dt><dd className="num text-2xl font-semibold">{n}</dd></div>)}</dl>
              <Tabs label="Moderation" value={tab} onChange={setTab} tabs={[['reports', 'Reports', open.length], ['flagged', 'High-risk gigs', flagged.length], ['verify', 'Verification', verifications.length], ['users', 'People', users.length]]} />
              <div className="card divide-y divide-line">
                {tab === 'reports' && (reports.length ? reports.map((r) => <div key={r.id} className={row}><div className="min-w-60 flex-1"><p className="font-semibold">{r.reason}: {r.target}</p>{r.details && <p className="text-soft">{r.details}</p>}<p className="text-sm text-mute">{r.target_type === 'application' ? 'Dispute' : `Reported ${r.target_type === 'gig' ? 'gig' : 'person'}`} by {r.reporter}, {when(r.created_at)}</p>{r.resolution && <p className="mt-1 text-sm text-soft">Decision: {r.resolution}</p>}</div>{r.status === 'open' ? <div className="flex gap-2"><Button small onClick={() => start({ title: 'Uphold this report', label: 'What did you find?', cta: 'Uphold', send: (t) => act('r', () => post(`/admin/reports/${r.id}`, { status: 'upheld', resolution: t }), 'Report upheld.') })}>Uphold</Button><Button small variant="outline" onClick={() => start({ title: 'Dismiss this report', label: 'Why is no action needed?', cta: 'Dismiss', send: (t) => act('r', () => post(`/admin/reports/${r.id}`, { status: 'dismissed', resolution: t }), 'Report dismissed.') })}>Dismiss</Button></div> : <Badge tone={r.status === 'upheld' ? 'win' : 'neutral'}>{r.status === 'upheld' ? 'Upheld' : 'Dismissed'}</Badge>}</div>) : none('No reports.'))}
                {tab === 'flagged' && (flagged.length ? flagged.map((g) => <div key={g.id} className={row}><div className="min-w-60 flex-1"><p className="font-semibold">{g.title}</p><p className="text-sm text-mute">{g.employer.name}, {plural(g.risk.signals.filter((s) => s.level === 'high').length, 'serious sign')}</p><ul className="mt-1 text-soft">{g.risk.signals.filter((s) => s.level === 'high').map((s) => <li key={s.key}>{s.detail}</li>)}</ul></div><RiskBadge risk={g.risk} /><Button small variant="danger" onClick={() => start({ title: `Remove “${g.title}”?`, label: 'Reason sent to the employer', draft: 'Removed because it asks students for money or sensitive information.', cta: 'Remove listing', send: (t) => act('g', () => post(`/admin/gigs/${g.id}/remove`, { reason: t }), 'Listing removed.') })}>Remove</Button></div>) : none('No high-risk listings.'))}
                {tab === 'verify' && (verifications.length ? verifications.map((r) => <div key={r.id} className={row}><div className="min-w-60 flex-1"><p className="font-semibold">{r.org_name}</p><p className="text-soft">{r.note}</p><p className="text-sm text-mute">Requested {when(r.created_at)}. This check is simulated.</p></div><Button small busy={busy === `v${r.id}`} onClick={() => act(`v${r.id}`, () => post(`/admin/verifications/${r.id}`, { approve: true }), 'Marked as demo-verified.')}>Approve</Button><Button small variant="outline" onClick={() => act(`d${r.id}`, () => post(`/admin/verifications/${r.id}`, { approve: false }), 'Request declined.')}>Decline</Button></div>) : none('No requests waiting.'))}
                {tab === 'users' && users.map((u) => <div key={u.id} className={row}><p className="min-w-40 flex-1 font-semibold">{u.name}</p><Badge>{u.type}</Badge>{u.suspended && <Badge tone="risk">Suspended</Badge>}<Button small variant={u.suspended ? 'outline' : 'ghost'} onClick={() => act(`u${u.id}`, () => post(`/admin/users/${u.id}/suspend`, { suspended: !u.suspended }), u.suspended ? 'Access restored.' : 'Account suspended.')}>{u.suspended ? 'Restore' : 'Suspend'}</Button></div>)}
              </div>
            </div>
          );
        }}
      </Loaded>
      <Modal open={Boolean(ask)} onClose={() => setAsk(null)} title={ask?.title}>{ask && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); ask.send(text); }}><Input textarea label={ask.label} required minLength={5} maxLength={300} value={text} onValue={setText} /><Button type="submit" busy={Boolean(busy)}>{ask.cta}</Button></form>}</Modal>
    </>
  );
}
