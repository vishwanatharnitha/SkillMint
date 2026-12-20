import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pencil, X } from 'lucide-react';
import { put } from '../lib/api';
import { LEVELS, clock, plural } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { EvidenceItem } from '../components/shared';
import { Avatar, Button, Choice, Input, Loaded, Modal, Section, Select } from '../components/ui';

function EditProfile({ student, onSaved }) {
  const { meta } = useApp();
  const { busy, run } = useAction();
  const p = student.profile;
  const [f, setF] = useState({ name: student.name, headline: p.headline, bio: p.bio, college: p.college, course: p.course, year_of_study: p.year_of_study || 1, city: p.city, portfolio_url: p.portfolio_url, interests: p.interests, work_mode: p.work_mode, min_pay: p.min_pay, experience_level: p.experience_level });
  const set = (k) => (val) => setF({ ...f, [k]: val });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const s = await run('p', () => put('/student/profile', f), 'Profile saved.'); if (s) onSaved(s); }}>
      <Input label="Name" required minLength={2} maxLength={80} value={f.name} onValue={set('name')} />
      <Input label="Headline" maxLength={160} placeholder="Simple slides that get to the point" value={f.headline} onValue={set('headline')} />
      <Input textarea label="About you" maxLength={1000} value={f.bio} onValue={set('bio')} />
      <div className="grid gap-4 sm:grid-cols-2"><Input label="College" maxLength={160} value={f.college} onValue={set('college')} /><Input label="Course" maxLength={120} value={f.course} onValue={set('course')} /><Select label="Year" value={f.year_of_study} onValue={(n) => set('year_of_study')(Number(n))} options={[1, 2, 3, 4, 5, 6].map((n) => [n, `Year ${n}`])} /><Input label="City" maxLength={80} value={f.city} onValue={set('city')} /></div>
      <Input label="Portfolio link" type="url" placeholder="https://" value={f.portfolio_url} onValue={set('portfolio_url')} />
      <Choice label="Work you enjoy" multiple options={meta.categories.map((c) => [c, c])} value={f.interests} onChange={set('interests')} />
      <Choice label="Where you work" options={[['remote', 'From home'], ['onsite', 'On-site'], ['any', 'Either']]} value={f.work_mode} onChange={set('work_mode')} />
      <Choice label="Paid work before" options={[['none', 'Not yet'], ['some', 'Yes, some']]} value={f.experience_level} onChange={set('experience_level')} />
      <Input label="Lowest payment you would accept (₹)" type="number" min="0" max="100000" value={f.min_pay} onValue={set('min_pay')} />
      <Button type="submit" busy={busy}>Save profile</Button>
    </form>
  );
}
function EditSkills({ student, onSaved }) {
  const { meta } = useApp();
  const { busy, run } = useAction();
  const [skills, setSkills] = useState(student.skills.map((s) => ({ skillId: s.skill_id, name: s.name, proficiency: s.proficiency })));
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const s = await run('s', () => put('/student/skills', { skills: skills.map(({ skillId, proficiency }) => ({ skillId, proficiency })) }), 'Skills saved.'); if (s) onSaved(s); }}>
      {skills.map((s) => <div key={s.skillId} className="rounded-lg border border-line p-4"><div className="mb-2 flex items-center justify-between"><p className="font-semibold">{s.name}</p><button type="button" aria-label={`Remove ${s.name}`} onClick={() => setSkills(skills.filter((x) => x !== s))} className="rounded-lg p-1.5 text-mute hover:text-ink"><X size={18} /></button></div><Choice hideLabel label={`Level for ${s.name}`} options={Object.entries(LEVELS).map(([k, t]) => [Number(k), t])} value={s.proficiency} onChange={(proficiency) => setSkills(skills.map((x) => (x === s ? { ...x, proficiency } : x)))} /></div>)}
      <Select label="Add a skill" value="" onValue={(id) => { const s = meta.skills.find((x) => x.id === id); if (s) setSkills([...skills, { skillId: id, name: s.name, proficiency: 1 }]); }} options={[['', 'Choose a skill'], ...meta.skills.filter((s) => !skills.some((x) => x.skillId === s.id)).map((s) => [s.id, s.name])]} />
      <Button type="submit" busy={busy} disabled={!skills.length}>Save skills</Button>
    </form>
  );
}

export default function Profile() {
  const state = useLoad('/student/profile');
  const { refresh } = useApp();
  const [modal, setModal] = useState(null);
  const saved = (s) => { state.setData(s); setModal(null); refresh().catch(() => {}); };
  return (
    <Loaded state={state}>
      {(s) => {
        const p = s.profile; const a = s.availability;
        const done = s.evidence.filter((e) => e.kind === 'gig');
        const facts = [['Studying', [p.course, p.year_of_study && `Year ${p.year_of_study}`].filter(Boolean).join(', ')], ['College', p.college], ['City', p.city], ['Interests', p.interests.join(', ')], ['Free time', `Weekdays ${clock(a.free_start)} to ${clock(a.free_end)}, up to ${plural(a.max_hours_week, 'hour')} a week`], ['Works', { remote: 'From home', onsite: 'On-site', any: 'From home or on-site' }[p.work_mode]]].filter((f) => f[1]);
        return (
          <div className="space-y-9">
            <header className="flex flex-wrap items-start gap-5"><Avatar name={s.name} size={56} /><div className="min-w-56 flex-1"><h1>{s.name}</h1><p className="mt-1 text-soft">{p.headline || 'Add a headline that says what you like making.'}</p>{p.portfolio_url && <a href={p.portfolio_url} target="_blank" rel="noreferrer noopener" className="link mt-2 inline-flex items-center gap-1.5"><ExternalLink size={16} aria-hidden />Portfolio</a>}</div><Button variant="outline" icon={Pencil} onClick={() => setModal('profile')}>Edit profile</Button></header>
            {p.bio && <p className="max-w-2xl whitespace-pre-line text-soft">{p.bio}</p>}
            <dl className="card grid gap-5 p-6 sm:grid-cols-3">{facts.map(([k, val]) => <div key={k}><dt className="text-sm text-mute">{k}</dt><dd className="font-semibold">{val}</dd></div>)}</dl>
            <Section title="Skills" action={<Button small variant="ghost" onClick={() => setModal('skills')}>Edit skills</Button>}>{!s.skills.length && <p className="text-mute">No skills yet. <Link to="/onboarding" className="link underline">Start Skill DNA</Link> to find yours.</p>}{s.skills.length > 0 && <ul className="card divide-y divide-line">{s.skills.map((x) => <li key={x.skill_id} className="flex justify-between gap-3 p-4"><span className="font-semibold">{x.name}</span><span className="text-mute">{LEVELS[x.proficiency]}</span></li>)}</ul>}<p className="mt-3 text-sm text-mute">Work samples and proof are in your <Link to="/passport" className="link underline">Skill Passport</Link>.</p></Section>
            <Section title="Completed gigs">{done.length ? <div className="space-y-3">{[...new Map(done.map((e) => [e.title, e])).values()].map((e) => <EvidenceItem key={e.id} e={e} />)}</div> : <p className="text-mute">Your finished gigs and employer feedback will appear here. A resume is never required.</p>}</Section>
            <Modal open={modal === 'profile'} onClose={() => setModal(null)} title="Edit profile"><EditProfile student={s} onSaved={saved} /></Modal>
            <Modal open={modal === 'skills'} onClose={() => setModal(null)} title="Edit skills"><EditSkills student={s} onSaved={saved} /></Modal>
          </div>
        );
      }}
    </Loaded>
  );
}
