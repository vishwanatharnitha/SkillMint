/* Messages, notifications and settings for students and employers. */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Ban, Bell, MessageSquare, Send } from 'lucide-react';
import { del, post, put } from '../lib/api';
import { cx, when } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { ReportButton } from '../components/shared';
import { PaymentMethods } from './Wallet';
import { Avatar, Badge, Button, Empty, Loaded, PageHead, Section, Toggle } from '../components/ui';

function Thread({ person, back, onChange }) {
  const state = useLoad(`/messages/${person.id}`);
  const { reload } = state;
  const { busy, run } = useAction();
  const [text, setText] = useState('');
  const end = useRef(null);
  const count = state.data?.length;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) reload(); }, 5000); return () => clearInterval(t); }, [reload]);
  useEffect(() => { const box = end.current; if (box) box.scrollTop = box.scrollHeight; }, [count]);
  return (
    <section className="card flex h-[65dvh] min-h-96 flex-col">
      <div className="flex items-center gap-3 border-b border-line p-4"><button type="button" onClick={back} aria-label="All conversations" className="rounded-lg p-1.5 md:hidden"><ArrowLeft size={20} /></button><Avatar name={person.name} size={38} /><div className="min-w-0 flex-1"><h2 className="truncate">{person.name}</h2><p className="truncate text-sm text-mute">{person.context}</p></div>
        <Button small variant="ghost" icon={Ban} onClick={() => run('b', async () => { if (person.blocked) await del(`/blocks/${person.id}`); else await post('/blocks', { userId: person.id }); onChange(); }, person.blocked ? 'Unblocked.' : 'Blocked. They cannot message you.')}>{person.blocked ? 'Unblock' : 'Block'}</Button></div>
      <div ref={end} className="flex-1 overflow-y-auto p-4"><Loaded state={state} rows={1}>{(list) => (list.length ? <ul className="space-y-2.5" aria-live="polite">{list.map((m) => <li key={m.id} className={cx('w-fit max-w-[80%] rounded-xl px-4 py-2.5', m.mine ? 'ml-auto bg-brand text-on' : 'bg-fill')}><p className="whitespace-pre-line break-words">{m.text}</p><p className="mt-0.5 text-xs opacity-80">{when(m.at)}</p></li>)}</ul> : <p className="py-10 text-center text-mute">No messages yet. Keep payment and contact details on the platform.</p>)}</Loaded></div>
      {person.blocked ? <p className="border-t border-line p-4 text-center text-mute">You blocked this person. Unblock to write.</p> : <form className="flex gap-2 border-t border-line p-3" onSubmit={async (e) => { e.preventDefault(); if (await run('s', () => post(`/messages/${person.id}`, { text }))) { setText(''); reload(); onChange(); } }}><input aria-label={`Message ${person.name}`} className="input" maxLength={2000} placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" icon={Send} aria-label="Send" busy={busy === 's'} disabled={!text.trim()} /></form>}
      <div className="px-3 pb-2"><ReportButton type="user" id={person.id} label="Report this person" /></div>
    </section>
  );
}
export function Messages() {
  const { user } = useApp();
  const state = useLoad('/messages');
  const [params, setParams] = useSearchParams();
  const open = Number(params.get('with')) || null;
  return (
    <>
      <PageHead title="Messages">{user.accountType === 'student' ? 'Opens when an employer shortlists you, or when you join a team.' : 'You can message students you have shortlisted or selected.'}</PageHead>
      <Loaded state={state}>
        {(people) => {
          const person = people.find((p) => p.id === open);
          return people.length ? (
            <div className="grid gap-4 md:grid-cols-[300px_1fr]">
              <ul className={cx('card h-fit divide-y divide-line overflow-hidden', person && 'max-md:hidden')}>{people.map((p) => <li key={p.id}><button type="button" aria-current={p.id === open} onClick={() => setParams({ with: p.id })} className={cx('flex w-full items-center gap-3 p-4 text-left', p.id === open ? 'bg-brand-soft' : 'hover:bg-paper')}><Avatar name={p.name} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block truncate text-sm text-mute">{p.last?.text || p.context}</span></span>{p.unread > 0 && <Badge tone="brand">{p.unread} new</Badge>}</button></li>)}</ul>
              {person ? <Thread key={person.id} person={person} back={() => setParams({})} onChange={state.reload} /> : <div className="hidden md:block"><Empty icon={MessageSquare} title="Choose a conversation" /></div>}
            </div>
          ) : <Empty icon={MessageSquare} title="No conversations yet">{user.accountType === 'student' ? 'Once an employer shortlists you, you can talk here.' : 'Shortlist a student to start talking.'}</Empty>;
        }}
      </Loaded>
    </>
  );
}

export function Notifications() {
  const state = useLoad('/notifications');
  const navigate = useNavigate();
  const { run } = useAction();
  const open = async (n) => { if (!n.is_read) await run('n', () => post('/notifications/read', { id: n.id })); if (n.link) navigate(n.link); else state.reload(); };
  return (
    <>
      <PageHead title="Notifications" action={state.data?.some((n) => !n.is_read) && <Button small variant="outline" onClick={() => run('all', async () => { await post('/notifications/read'); state.reload(); })}>Mark all as read</Button>} />
      <Loaded state={state}>{(list) => (list.length ? <ul className="card divide-y divide-line overflow-hidden">{list.map((n) => <li key={n.id}><button type="button" onClick={() => open(n)} className="flex w-full gap-3 p-4 text-left hover:bg-paper sm:px-5"><span className={cx('mt-2 size-2.5 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-brand')}>{!n.is_read && <span className="sr-only">Unread</span>}</span><span className="min-w-0 flex-1"><span className={n.is_read ? '' : 'font-semibold'}>{n.title}</span>{n.body && <span className="block text-soft">{n.body}</span>}<span className="block text-sm text-mute">{when(n.created_at)}</span></span></button></li>)}</ul> : <Empty icon={Bell} title="You are all caught up">Updates about applications, teams and payments appear here.</Empty>)}</Loaded>
    </>
  );
}

function StudentPrivacy() {
  const state = useLoad('/student/profile');
  const { run } = useAction();
  const save = (change) => run('p', () => put('/student/profile', change).then(state.setData), 'Privacy setting saved.');
  return <Loaded state={state} rows={1}>{({ profile: p }) => <div className="card divide-y divide-line px-5 py-2"><Toggle label="Let employers discover me" hint="They can see your first name, skills and visible evidence. Turn it off to be seen only where you apply." checked={p.discoverable} onChange={(discoverable) => save({ discoverable })} /><Toggle label="Open to team invitations" hint="Other students can invite you to team gigs." checked={p.open_to_team} onChange={(open_to_team) => save({ open_to_team })} /></div>}</Loaded>;
}
const TARGET = { gig: 'Gig', user: 'Person', application: 'Application' };
const DECISION = { open: ['warn', 'Being reviewed'], upheld: ['win', 'Action taken'], dismissed: ['neutral', 'Closed'] };
export function Settings() {
  const { user } = useApp();
  const blocks = useLoad('/blocks');
  const reports = useLoad('/reports');
  const { run } = useAction();
  return (
    <div className="max-w-2xl space-y-9">
      <PageHead title="Privacy and settings" />
      {user.accountType === 'student' && <Section title="Who can see me"><StudentPrivacy /></Section>}
      {user.accountType === 'student' && <PaymentMethods />}
      <Section title="Account"><dl className="card grid gap-4 p-5 sm:grid-cols-3">{[['Name', user.name], ['Email, private', user.email], ['Workspace', user.workspace === 'demo' ? 'Demo (fictional)' : 'Live']].map(([k, val]) => <div key={k} className="min-w-0"><dt className="text-sm text-mute">{k}</dt><dd className="break-words font-semibold">{val}</dd></div>)}</dl><p className="mt-2 text-sm text-mute">We never ask for identity documents, real bank details or a phone number.</p></Section>
      <Section title="Blocked people"><Loaded state={blocks} rows={1}>{(list) => (list.length ? <ul className="card divide-y divide-line">{list.map((b) => <li key={b.id} className="flex items-center justify-between p-4">{b.name}<Button small variant="outline" onClick={() => run('u', async () => { await del(`/blocks/${b.id}`); blocks.reload(); }, 'Unblocked.')}>Unblock</Button></li>)}</ul> : <p className="text-mute">You have not blocked anyone.</p>)}</Loaded></Section>
      <Section title="Your reports"><Loaded state={reports} rows={1}>{({ reports: list }) => (list.length ? <ul className="card divide-y divide-line">{list.map((r) => <li key={r.id} className="p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{TARGET[r.target_type]}: {r.reason}</p><Badge tone={DECISION[r.status][0]}>{DECISION[r.status][1]}</Badge></div><p className="text-sm text-mute">{when(r.created_at)}</p>{r.resolution && <p className="mt-1 text-soft">{r.resolution}</p>}</li>)}</ul> : <p className="text-mute">You have not reported anything.</p>)}</Loaded></Section>
    </div>
  );
}
