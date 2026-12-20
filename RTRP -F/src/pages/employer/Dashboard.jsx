import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Check, Send, UserSearch, Users } from 'lucide-react';
import { api, post, put } from '../../lib/api';
import { date, plural, rupees } from '../../lib/format';
import { useAction, useApp, useLoad } from '../../lib/hooks';
import { EvidenceItem, StatusBadge } from '../../components/shared';
import { Match, Verification } from '../../components/gig';
import { Avatar, Badge, Button, Empty, Input, Loaded, Notice, PageHead, Section, Select } from '../../components/ui';

const ASK = { applied: 'Review evidence', under_review: 'Make a decision', submitted: 'Review work', payment_pending: 'Record payment' };
const GIG_TONE = { open: 'win', filled: 'brand', completed: 'neutral', closed: 'neutral' };

export function EmployerHome() {
  const state = useLoad('/employer/dashboard');
  return (
    <Loaded state={state}>
      {({ profile, stats, attention }) => (
        <div className="space-y-10">
          <PageHead title={profile.org_name} action={<Button to="/employer/gigs/new">Create a gig</Button>} />
          <dl className="card grid grid-cols-3 divide-x divide-line">
            {[['Open gigs', stats.active], ['Applicants', stats.applicants], ['To review', stats.reviews]].map(([k, val]) => <div key={k} className="p-4 sm:p-6"><dt className="text-sm text-mute">{k}</dt><dd className="num mt-1 text-3xl font-bold">{val}</dd></div>)}
          </dl>
          <Section title="Waiting for you">
            {attention.length ? <ul className="card divide-y divide-line">{attention.map((a) => <li key={a.id}><Link to={`/employer/gigs/${a.gig_id}?applicant=${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 hover:bg-paper sm:px-5"><span className="min-w-44 flex-1"><span className="font-semibold">{a.student}</span><span className="block text-sm text-mute">{a.title}</span></span><span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-dark">{ASK[a.status]}<ArrowRight size={16} aria-hidden /></span></Link></li>)}</ul> : <p className="text-mute">Nothing needs your attention.</p>}
          </Section>
        </div>
      )}
    </Loaded>
  );
}

export function ManageGigs() {
  const state = useLoad('/employer/dashboard');
  return (
    <>
      <PageHead title="Manage Gigs" action={<Button to="/employer/gigs/new">Create a gig</Button>} />
      <Loaded state={state}>
        {({ gigs, stats }) => (gigs.length ? (
          <>
            <ul className="card divide-y divide-line">{gigs.map((g) => <li key={g.id}><Link to={`/employer/gigs/${g.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 hover:bg-paper sm:px-5"><span className="min-w-52 flex-1"><span className="font-semibold">{g.title}</span><span className="block text-sm text-mute">{plural(g.applicantCount, 'applicant')}, due {date(g.deadline)}</span></span><Badge tone={GIG_TONE[g.status]}>{g.status[0].toUpperCase() + g.status.slice(1)}</Badge><span className="num w-20 text-right font-bold">{rupees(g.payment)}</span></Link></li>)}</ul>
            <p className="num mt-4 text-sm text-mute">Simulated payments: {rupees(stats.paid)} paid, {rupees(stats.due)} due. {plural(stats.completed, 'gig')} completed.</p>
          </>
        ) : <Empty icon={Briefcase} title="Post your first gig" action={<Button to="/employer/gigs/new">Create a gig</Button>}>The builder checks that your gig is clear and fair before students see it.</Empty>)}
      </Loaded>
    </>
  );
}

/* Everyone who applied, across all gigs. */
const loadApplicants = async () => {
  const gigs = (await api('/gigs/mine')).filter((g) => g.applicantCount);
  const lists = await Promise.all(gigs.map((g) => api(`/gigs/${g.id}/applicants`)));
  return lists.flatMap(({ gig, applicants }) => applicants.map((a) => ({ ...a, gig }))).sort((a, b) => b.id - a.id);
};
export function AllApplicants() {
  const [state, setState] = useState({});
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState('');
  useEffect(() => {
    let live = true;
    loadApplicants().then((data) => live && setState({ data }), (error) => live && setState({ error }));
    return () => { live = false; };
  }, [tick]);
  return (
    <>
      <PageHead title="Applicants">Open someone to see their proof and decide.</PageHead>
      <Loaded state={{ ...state, reload: () => { setState({}); setTick(tick + 1); } }}>
        {(all) => (all.length ? (
          <>
            <Select label="Status" className="mb-5 max-w-56" value={status} onValue={setStatus} options={[['', 'All'], ...new Map(all.map((a) => [a.status, a.statusLabel]))]} />
            <ul className="card divide-y divide-line">{all.filter((a) => !status || a.status === status).map((a) => <li key={a.id}><Link to={`/employer/gigs/${a.gig.id}?applicant=${a.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4 hover:bg-paper sm:px-5"><Avatar name={a.student.name} /><span className="min-w-44 flex-1"><span className="font-semibold">{a.student.name}{a.team.length > 0 && ' and team'}</span><span className="block text-sm text-mute">{a.gig.title}</span></span><StatusBadge status={a.status} label={a.statusLabel} /><Match value={a.match.score} /></Link></li>)}</ul>
          </>
        ) : <Empty icon={Users} title="No applicants yet" action={<Button to="/employer/talent" variant="outline">Find talent</Button>}>Students who apply for your gigs appear here.</Empty>)}
      </Loaded>
    </>
  );
}

function TalentList() {
  const state = useLoad('/employer/talent');
  const { busy, run } = useAction();
  const [invited, setInvited] = useState([]);
  return (
    <Loaded state={state} rows={2}>
      {(list) => (list.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.slice(0, 12).map((s) => (
            <li key={s.id} className="card flex min-w-0 flex-col p-5">
              <div className="flex items-center gap-3"><Avatar name={s.name} /><div className="min-w-0 flex-1"><p className="font-bold">{s.name}</p><p className="text-sm text-mute">{s.headline || s.skills.slice(0, 3).join(', ')}</p></div><Match value={s.score} /></div>
              <p className="mt-4 font-semibold">For {s.gig.title}</p><ul className="mt-1 flex-1 text-soft">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              {s.evidence[0] && <div className="mt-4"><EvidenceItem e={s.evidence[0]} /></div>}
              <div className="mt-4">{invited.includes(s.id) ? <p className="flex items-center gap-2 font-semibold text-win"><Check size={17} aria-hidden />Invited</p> : <Button small variant="outline" icon={Send} busy={busy === s.id} onClick={async () => { if (await run(s.id, () => post('/employer/invite', { studentId: s.id, gigId: s.gig.id }), `${s.name} has been invited to apply.`)) setInvited([...invited, s.id]); }}>Invite to apply</Button>}</div>
            </li>
          ))}
        </ul>
      ) : <Empty icon={UserSearch} title="No strong matches yet">Post a gig or widen the skills you ask for. Only students who chose to be discoverable appear here.</Empty>)}
    </Loaded>
  );
}
export function Talent() {
  return <><PageHead title="Find talent">Students who chose to be discoverable, matched to your open gigs.</PageHead><TalentList /></>;
}

export function EmployerProfile() {
  const state = useLoad('/employer/dashboard');
  return <><PageHead title="Organisation">Students read this before they apply.</PageHead><Loaded state={state}>{({ profile }) => <ProfileForm profile={profile} reload={state.reload} />}</Loaded></>;
}
function ProfileForm({ profile, reload }) {
  const { refresh } = useApp();
  const { busy, run } = useAction();
  const [f, setF] = useState(profile);
  const [note, setNote] = useState('');
  const set = (k) => (val) => setF({ ...f, [k]: val });
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <form className="card space-y-4 p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); if (await run('p', () => put('/employer/profile', f), 'Organisation saved.')) { refresh().catch(() => {}); reload(); } }}>
        <Input label="Organisation name" required minLength={2} maxLength={120} value={f.org_name} onValue={set('org_name')} />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Type" maxLength={60} placeholder="Café, club, startup" value={f.org_type} onValue={set('org_type')} /><Input label="City" maxLength={80} value={f.city} onValue={set('city')} /></div>
        <Input textarea label="What do you do?" maxLength={1000} value={f.about} onValue={set('about')} />
        <Input label="Website (optional)" type="url" placeholder="https://" value={f.website} onValue={set('website')} />
        <Button type="submit" busy={busy === 'p'}>Save</Button>
      </form>
      <section className="card self-start p-5 sm:p-6">
        <h2 className="mb-2 text-xl">Verification</h2><Verification status={profile.verification} />
        {profile.verification === 'unverified' ? (
          <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run('v', () => post('/employer/verification', { note }), 'Request sent to the demo admin.')) reload(); }}><Input textarea label="How can an admin recognise you?" required minLength={20} maxLength={600} value={note} onValue={setNote} hint="Do not send identity documents." /><Button type="submit" variant="outline" busy={busy === 'v'}>Request verification</Button></form>
        ) : <p className="mt-3 text-soft">{profile.verification === 'requested' ? 'An admin will review your request.' : 'A demo admin reviewed this organisation.'}</p>}
        <Notice className="mt-5">This check is simulated. It is not proof of a real business.</Notice>
      </section>
    </div>
  );
}
