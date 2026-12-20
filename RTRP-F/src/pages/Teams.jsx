import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Ban, Check, Send, UserPlus, Users } from 'lucide-react';
import { api, patch, post, put } from '../lib/api';
import { cx, plural, rupees, when } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { ApplyFlow } from '../components/ApplyFlow';
import { GigCard } from '../components/gig';
import { ReportButton, StatusBadge } from '../components/shared';
import { Avatar, Badge, Button, Empty, Input, Loaded, Modal, Notice, PageHead, Section, Toggle } from '../components/ui';

export function Teams() {
  const state = useLoad('/teams');
  const gigs = useLoad('/gigs?type=team');
  const { run } = useAction();
  return (
    <>
      <PageHead title="Team-Up gigs">Some gigs need more than one skill. Bring yours and find people who have the rest.</PageHead>
      <div className="space-y-10">
        <Loaded state={state} rows={1}>
          {({ teams, openToTeam }) => (
            <>
              <div className="card px-5 py-3"><Toggle label="Open to team invitations" hint="Team leads can see your first name, skills and visible evidence. Never your contact details." checked={openToTeam} onChange={(on) => run('o', async () => { await put('/student/profile', { open_to_team: on }); state.setData({ teams, openToTeam: on }); }, on ? 'You can now be invited to teams.' : 'You will not get new invitations.')} /></div>
              <Section title="Your teams">{teams.length ? <ul className="grid gap-4 sm:grid-cols-2">{teams.map((t) => <li key={t.id}><Link to={`/teams/${t.id}`} className="card block p-5 hover:border-edge"><span className="flex items-start justify-between gap-3"><span className="text-lg font-semibold">{t.name}</span><Badge tone={t.status === 'invited' ? 'warn' : 'brand'}>{t.status === 'invited' ? 'Invitation' : t.isLead ? 'You lead' : 'Member'}</Badge></span><span className="mt-1 block text-mute">{t.title}</span><span className="num mt-3 block text-sm font-semibold">{t.joined} of {t.team_size} joined, {rupees(t.payment)} to share</span></Link></li>)}</ul> : <Empty icon={Users} title="No teams yet">Open a team gig below and start one, or wait for an invitation.</Empty>}</Section>
            </>
          )}
        </Loaded>
        <Section title="Gigs for teams"><Loaded state={gigs} rows={1}>{({ gigs: list }) => (list.length ? <div className="grid gap-4 sm:grid-cols-2">{list.map((g) => <GigCard key={g.id} gig={g} />)}</div> : <p className="text-mute">No team gigs are open right now.</p>)}</Loaded></Section>
      </div>
    </>
  );
}

function Plan({ team, onSave, onClose }) {
  const { busy, run } = useAction();
  const [rows, setRows] = useState(team.members.filter((m) => m.status === 'accepted'));
  const total = rows.reduce((n, r) => n + (Number(r.share) || 0), 0);
  const set = (id, change) => setRows(rows.map((r) => (r.userId === id ? { ...r, ...change } : r)));
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const t = await run('p', () => put(`/teams/${team.id}/plan`, { members: rows.map((r) => ({ userId: r.userId, share: Number(r.share), responsibility: r.responsibility })) }), 'Plan saved. Everyone else needs to agree again.'); if (t) { onSave(t); onClose(); } }}>
      {rows.map((r) => <fieldset key={r.userId} className="rounded-lg border border-line p-4"><legend className="px-1 font-semibold">{r.name}</legend><div className="grid gap-3 sm:grid-cols-[1fr_110px]"><Input label="Responsibility" required minLength={2} maxLength={200} value={r.responsibility} onValue={(responsibility) => set(r.userId, { responsibility })} /><Input label="Share %" type="number" min="1" max="100" required value={r.share} onValue={(share) => set(r.userId, { share })} /></div><p className="num mt-2 text-sm text-mute">About {rupees(Math.floor((team.gig.payment * (Number(r.share) || 0)) / 100))}, simulated</p></fieldset>)}
      <div className="flex items-center justify-between"><p className={cx('num font-semibold', total === 100 ? 'text-win' : 'text-risk')}>Total: {total}%</p><Button type="submit" busy={busy} disabled={total !== 100}>Save plan</Button></div>
    </form>
  );
}

function Suggestions({ team, onInvite }) {
  const state = useLoad(`/teams/${team.id}/suggestions`);
  const { busy, run } = useAction();
  return (
    <Loaded state={state} rows={1}>
      {(people) => (people.length ? <ul className="space-y-3">{people.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4"><Avatar name={p.name} /><div className="min-w-48 flex-1"><p className="font-semibold">{p.name}</p><p className="text-sm text-soft">{p.reason}</p></div><Button small icon={UserPlus} busy={busy === p.id} onClick={async () => { const t = await run(p.id, () => post(`/teams/${team.id}/invite`, { userId: p.id, skillId: p.brings[0].id }), `Invitation sent to ${p.name}.`); if (t) { onInvite(t); state.reload(); } }}>Invite</Button></li>)}</ul> : <p className="text-mute">{team.coverage.every((c) => c.covered) ? 'Your team covers every skill.' : 'Nobody who is open to teams has the missing skill right now.'}</p>)}
    </Loaded>
  );
}

export function TeamDetail() {
  const { id } = useParams();
  const state = useLoad(`/teams/${id}`);
  const { setData } = state;
  const { meta } = useApp();
  const { busy, run } = useAction();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [applyGig, setApplyGig] = useState(null);
  const [task, setTask] = useState('');
  const [text, setText] = useState('');
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) api(`/teams/${id}`).then(setData, () => {}); }, 8000);
    return () => clearInterval(t);
  }, [id, setData]);
  const act = async (key, fn, msg) => { const t = await run(key, fn, msg); if (t?.id) setData(t); return t; };
  return (
    <Loaded state={state}>
      {(t) => {
        const joined = t.members.filter((m) => m.status === 'accepted');
        const done = t.tasks.filter((x) => x.done).length;
        if (t.myStatus === 'invited') {
          const me = t.members.find((m) => m.isMe);
          return (
            <div className="mx-auto max-w-2xl">
              <PageHead title={`Join ${t.name}?`}>For the gig “{t.gig.title}”, paying {rupees(t.gig.payment)} (simulated) to the whole team.</PageHead>
              <div className="card space-y-4 p-6"><p>You would bring <strong>{me.skill}</strong>. Your responsibility: {me.responsibility}.</p><ul className="space-y-2">{t.members.filter((m) => !m.isMe).map((m) => <li key={m.userId} className="flex items-center gap-3"><Avatar name={m.name} size={34} />{m.name}, {m.skill}{m.isLead && ' (lead)'}</li>)}</ul><p className="text-sm text-mute">The split starts out even. Nothing is sent to the employer until everyone agrees.</p>
                <div className="flex gap-3"><Button busy={busy === 'yes'} onClick={() => act('yes', () => post(`/teams/${id}/respond`, { accept: true }), 'You joined the team.')}>Join the team</Button><Button variant="outline" busy={busy === 'no'} onClick={async () => { if (await run('no', () => post(`/teams/${id}/respond`, { accept: false }), 'Invitation declined.')) navigate('/teams'); }}>Decline</Button></div></div>
            </div>
          );
        }
        return (
          <>
            <PageHead title={t.name} action={t.application ? <Button to={`/applications/${t.application.id}`}>Open application</Button> : t.isLead && <Button disabled={!t.ready} busy={busy === 'load'} onClick={async () => { const g = await run('load', () => api(`/gigs/${t.gig.id}`)); if (g) setApplyGig({ ...g, match: { ...g.match, skills: t.coverage.map((c) => ({ id: c.skill_id, name: c.name, state: c.covered ? 'match' : 'missing' })) } }); }}>Apply as a team</Button>}><Link to={`/gigs/${t.gig.id}`} className="link">{t.gig.title}</Link>, {rupees(t.gig.payment)} to share (simulated)</PageHead>
            <div className="grid gap-6 lg:grid-cols-[1fr_330px]">
              <div className="min-w-0 space-y-6">
                {t.application ? <Notice tone="win" title="Your team has applied"><StatusBadge status={t.application.status} label={meta.statuses[t.application.status].label} /></Notice>
                  : t.todo.length ? <Notice tone="warn" title="Before you can apply"><ul className="list-disc pl-5">{t.todo.map((x) => <li key={x}>{x}</li>)}</ul></Notice> : <Notice tone="win" title="Your team is ready">{t.isLead ? 'Everyone agrees. You can apply.' : 'Everyone agrees. Your lead can apply now.'}</Notice>}
                <section className="card p-5 sm:p-6">
                  <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl">People and split</h2>{t.isLead && !t.application && joined.length > 1 && <Button small variant="outline" onClick={() => setEditing(true)}>Edit plan</Button>}</div>
                  <ul className="divide-y divide-line">{t.members.map((m) => (
                    <li key={m.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"><Avatar name={m.name} /><div className="min-w-40 flex-1"><p className="font-semibold">{m.name}{m.isMe && ' (you)'}{m.isLead && <span className="font-normal text-mute">, lead</span>}</p><p className="text-sm text-soft">{m.skill}{m.responsibility !== m.skill && `: ${m.responsibility}`}</p></div>
                      {m.status === 'invited' ? <Badge>Waiting for an answer</Badge> : <><Badge tone={m.agreed ? 'win' : 'warn'} icon={m.agreed ? Check : undefined}>{m.agreed ? 'Agreed' : 'Not agreed yet'}</Badge><p className="num w-24 text-right"><span className="text-lg font-semibold">{m.share}%</span><span className="block text-sm text-mute">{rupees(Math.floor((t.gig.payment * m.share) / 100))}</span></p></>}
                      {!m.isMe && <div className="flex w-full gap-1 sm:pl-14"><ReportButton type="user" id={m.userId} label="Report" /><Button small variant="ghost" icon={Ban} onClick={() => run('b', () => post('/blocks', { userId: m.userId }), `${m.name} is blocked. Manage this in settings.`)}>Block</Button></div>}
                    </li>
                  ))}</ul>
                  {!t.myAgreed && !t.application && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-soft p-4"><p className="font-semibold text-brand-dark">Happy with your part and share?</p><Button small busy={busy === 'agree'} onClick={() => act('agree', () => post(`/teams/${id}/agree`), 'You agreed to the plan.')}>I agree</Button></div>}
                </section>
                {!t.application && t.members.length < t.gig.team_size && t.isLead && <section className="card p-5 sm:p-6"><h2 className="mb-1 text-xl">Suggested teammates</h2><p className="mb-4 text-mute">Only students who turned on team invitations appear here.</p><Suggestions key={t.members.length} team={t} onInvite={setData} /></section>}
                <section className="card p-5 sm:p-6">
                  <h2 className="text-xl">Shared tasks</h2><p className="num mb-3 text-mute">{done} of {plural(t.tasks.length, 'task')} done</p>
                  <ul className="space-y-1">{t.tasks.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-lg py-1.5"><label className="flex min-w-48 flex-1 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-win" checked={Boolean(x.done)} onChange={() => act('t', () => patch(`/teams/${id}/tasks/${x.id}`, { done: !x.done }))} /><span className={x.done ? 'text-mute line-through' : ''}>{x.title}</span></label><select aria-label={`Who does: ${x.title}`} className="rounded-lg border border-edge bg-panel px-2 py-1.5 text-sm" value={x.assignee_id || ''} onChange={(e) => act('t', () => patch(`/teams/${id}/tasks/${x.id}`, { assigneeId: Number(e.target.value) || null }))}><option value="">Anyone</option>{joined.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</select></li>)}</ul>
                  <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act('nt', () => post(`/teams/${id}/tasks`, { title: task }))) setTask(''); }}><input aria-label="New task" className="input" placeholder="Add a task" maxLength={200} value={task} onChange={(e) => setTask(e.target.value)} /><Button type="submit" variant="outline" disabled={task.trim().length < 2} busy={busy === 'nt'}>Add</Button></form>
                </section>
              </div>
              <aside className="space-y-4">
                <section className="card p-5"><h2 className="mb-3">Skills covered</h2><ul className="space-y-2">{t.coverage.map((c) => <li key={c.skill_id} className="flex items-center justify-between gap-2">{c.name}<Badge tone={c.covered ? 'win' : 'warn'}>{c.covered ? 'Covered' : 'Needed'}</Badge></li>)}</ul></section>
                <section className="card flex flex-col p-5"><h2 className="mb-3">Team chat</h2><ul className="max-h-80 space-y-2 overflow-y-auto" aria-live="polite">{t.messages.length ? t.messages.map((m) => <li key={m.id} className={cx('w-fit max-w-[90%] rounded-xl px-3.5 py-2', m.mine ? 'ml-auto bg-brand text-on' : 'bg-fill')}><span className="block text-xs opacity-80">{m.mine ? 'You' : m.sender}, {when(m.created_at)}</span><span className="break-words">{m.text}</span></li>) : <li className="text-mute">Say hello and agree who does what.</li>}</ul>
                  <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act('m', () => post(`/teams/${id}/messages`, { text }))) setText(''); }}><input aria-label="Message your team" className="input" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" /><Button type="submit" aria-label="Send" disabled={!text.trim()} busy={busy === 'm'} icon={Send} /></form></section>
                {!t.application && <Button small variant="ghost" busy={busy === 'leave'} onClick={async () => { if (await run('leave', () => post(`/teams/${id}/leave`), t.isLead ? 'Team closed.' : 'You left the team.')) navigate('/teams'); }}>{t.isLead ? 'Close this team' : 'Leave this team'}</Button>}
              </aside>
            </div>
            <Modal open={editing} onClose={() => setEditing(false)} title="Responsibilities and split"><Plan team={t} onSave={setData} onClose={() => setEditing(false)} /></Modal>
            <Modal open={Boolean(applyGig)} onClose={() => setApplyGig(null)} title={`Apply: ${t.gig.title}`}>{applyGig && <ApplyFlow gig={applyGig} team={{ id: t.id, name: t.name, evidence: joined.flatMap((m) => m.evidence) }} />}</Modal>
          </>
        );
      }}
    </Loaded>
  );
}
