/* Gig building blocks: cards, explainable match, Trust Radar, schedule and Skill Bridge. */
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CalendarX, Clock, MapPin, ShieldAlert, ShieldCheck, ShieldQuestion, Users, Wifi } from 'lucide-react';
import { andList, clock, cx, date, minutes, rupees } from '../lib/format';
import { Badge, Button, Notice, Progress, Tooltip } from './ui';

const RISK = { low: ['win', ShieldCheck, '#15803d'], caution: ['warn', ShieldQuestion, '#b45309'], high: ['risk', ShieldAlert, '#b42318'] };
export function RiskBadge({ risk }) {
  const [tone, icon] = RISK[risk.level];
  return <Badge tone={tone} icon={icon}>{risk.label}</Badge>;
}
export function Verification({ status }) {
  if (status === 'demo_verified') return <Tooltip text="A platform admin reviewed this demo employer. It is simulated and is not real-world verification."><Badge tone="brand" icon={ShieldCheck}>Demo-verified</Badge></Tooltip>;
  return <Badge>{status === 'requested' ? 'Verification requested' : 'Not verified'}</Badge>;
}
export function Match({ value, big }) {
  return <span className={cx('num whitespace-nowrap font-semibold', big ? 'text-3xl' : 'text-lg', value >= 75 ? 'text-win' : value >= 50 ? 'text-ink' : 'text-mute')}>{value}%<span className={cx('font-sans font-semibold', big ? 'ml-1.5 text-base' : 'ml-1 text-sm')}>match</span></span>;
}
export function GigFacts({ gig, className }) {
  const item = 'inline-flex items-center gap-1.5';
  return (
    <p className={cx('flex flex-wrap gap-x-4 gap-y-1 text-sm text-mute', className)}>
      <span className={item}><Clock size={15} aria-hidden />{minutes(gig.minutes)}</span>
      <span className={item}>{gig.work_mode === 'remote' ? <Wifi size={15} aria-hidden /> : <MapPin size={15} aria-hidden />}{gig.work_mode === 'remote' ? 'Remote' : `On-site, ${gig.city || 'city not stated'}`}</span>
      <span className={item}><CalendarCheck size={15} aria-hidden />{gig.deadline ? `Due ${date(gig.deadline)}` : 'No deadline given'}</span>
      {gig.gig_type === 'team' && <span className={item}><Users size={15} aria-hidden />Team of {gig.team_size}</span>}
    </p>
  );
}

/* One card everywhere. The plain version is for the homepage. */
export function GigCard({ gig, why, plain }) {
  const m = gig.match;
  const needs = gig.requirements.map((r) => r.name);
  return (
    <article className="card flex flex-col p-5 transition-colors hover:border-edge">
      <h3 className="text-base leading-snug">{gig.title}</h3>
      {!plain && <p className="mt-0.5 text-sm text-mute">{gig.employer.name}</p>}
      <p className="num mt-3 text-2xl font-bold">{rupees(gig.payment)}</p>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-mute">Skill</dt><dd className="text-right font-semibold">{needs[0]}{needs.length > 1 && ` +${needs.length - 1}`}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-mute">Time</dt><dd className="font-semibold">{minutes(gig.minutes)}</dd></div>
        {!plain && <div className="flex justify-between gap-3"><dt className="text-mute">Match</dt><dd className={cx('num font-semibold', m.score >= 75 && 'text-win')}>{m.score}%</dd></div>}
      </dl>
      {!plain && (why || !m.eligible) && <p className="mt-3 text-sm text-soft">{why || m.blockers[0].text}</p>}
      {!plain && gig.risk.level === 'high' && <div className="mt-3"><RiskBadge risk={gig.risk} /></div>}
      <div className="mt-auto pt-5"><Button small variant="outline" to={`/gigs/${gig.id}`} aria-label={`View gig: ${gig.title}`} className="w-full">{gig.applicationId ? 'Applied, view gig' : 'View Gig'}</Button></div>
    </article>
  );
}

/* Where the score comes from: points out of the weight for each part. */
export function MatchBreakdown({ breakdown }) {
  return (
    <ul className="space-y-3.5">
      {breakdown.map((b) => (
        <li key={b.key}>
          <div className="flex justify-between gap-3"><span className="font-semibold">{b.label}</span><span className="num text-sm text-mute">{b.points} of {b.weight}</span></div>
          <Progress value={(b.points / b.weight) * 100} label={`${b.label}: ${b.points} of ${b.weight} points`} tone={b.points >= b.weight * 0.75 ? 'win' : b.points > 0 ? 'brand' : 'warn'} className="my-1.5" />
          <p className="text-sm text-soft">{b.reason}</p>
        </li>
      ))}
    </ul>
  );
}
export function SkillStates({ skills, employer }) {
  const tone = { match: 'win', related: 'brand', missing: 'neutral' };
  const note = { match: employer ? 'has this' : 'you have this', related: 'close', missing: 'missing' };
  return <ul className="flex flex-wrap gap-2">{skills.map((s) => <li key={s.id}><Badge tone={tone[s.state]}>{s.name} <span className="font-normal">({note[s.state]})</span></Badge></li>)}</ul>;
}

/* Signals sit further from the centre the more serious they are. The list carries the detail. */
export function TrustRadar({ risk }) {
  const color = RISK[risk.level][2];
  const r = { low: 24, caution: 52, high: 80 };
  const at = (i, radius) => { const a = (i / risk.signals.length) * Math.PI * 2 - Math.PI / 2; return [100 + Math.cos(a) * radius, 100 + Math.sin(a) * radius]; };
  const ordered = [...risk.signals].sort((a, b) => a.key.localeCompare(b.key));
  return (
    <div className="grid gap-6 sm:grid-cols-[200px_1fr]">
      <div>
        <svg viewBox="0 0 200 200" role="img" aria-label={`Trust Radar: ${risk.label}. ${risk.summary}`} className="mx-auto w-full max-w-[200px]">
          {[80, 52, 24].map((x) => <circle key={x} cx="100" cy="100" r={x} fill={x === 80 ? '#faf9f8' : 'none'} stroke="#d5d0cd" strokeDasharray={x === 80 ? '' : '3 4'} />)}
          <polygon points={ordered.map((s, i) => at(i, r[s.level]).join()).join(' ')} fill={color} fillOpacity="0.14" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
          {ordered.map((s, i) => { const [x, y] = at(i, r[s.level]); return <circle key={s.key} cx={x} cy={y} r={s.level === 'low' ? 4 : 6.5} fill={RISK[s.level][2]} stroke="#ffffff" strokeWidth="1.5"><title>{s.label}: {s.detail}</title></circle>; })}
        </svg>
        <p className="mt-2 text-center text-sm text-mute">Dots near the edge need your attention.</p>
      </div>
      <div>
        <RiskBadge risk={risk} />
        <p className="mt-2 font-semibold">{risk.summary}</p>
        <ul className="mt-3 divide-y divide-line">
          {risk.signals.map((s) => {
            const [, Icon, c] = RISK[s.level];
            return <li key={s.key} className="flex gap-3 py-2.5"><Icon size={18} color={c} className="mt-0.5 shrink-0" aria-label={s.level} /><p><span className="font-semibold">{s.label}.</span> <span className="text-soft">{s.detail}</span></p></li>;
          })}
        </ul>
      </div>
    </div>
  );
}

export function ScheduleFit({ schedule, flexible }) {
  const Icon = schedule.fits ? CalendarCheck : CalendarX;
  return (
    <div>
      <p className={cx('flex items-center gap-2 font-semibold', schedule.fits ? 'text-win' : 'text-warn')}><Icon size={18} aria-hidden />{schedule.fits ? 'Campus friendly' : 'Tight for your schedule'}</p>
      <ul className="mt-1.5 space-y-1 text-sm text-soft">{schedule.notes.filter((n) => flexible || !n.startsWith('Flexible')).map((n) => <li key={n}>{n}</li>)}</ul>
      {schedule.slots.length > 0 && (
        <div className="mt-3">
          <p className="text-sm text-mute">A plan that would work</p>
          <ul className="mt-1.5 space-y-1.5">{schedule.slots.map((s) => <li key={s.date} className="num flex justify-between gap-3 rounded-lg bg-win-soft px-3 py-2 text-sm font-semibold text-win"><span>{s.day}, {date(s.date)}</span><span>{clock(s.start)} to {clock(s.end)}</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}

export function SkillBridge({ bridge, eligible }) {
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between"><p className="font-semibold">You cover {bridge.coverage}% of the required skills</p></div>
        <Progress value={bridge.coverage} label="Required skills covered" className="mt-2" tone={bridge.coverage >= 50 ? 'win' : 'warn'} />
      </div>
      {!eligible && bridge.have.length > 0 && <p>You already know <strong>{andList(bridge.have)}</strong>.</p>}
      {bridge.learning.length > 0 && <ul className="space-y-2.5">{bridge.learning.map((l) => <li key={l.skill}><span className="font-semibold">{l.skill}.</span> <span className="text-soft">{l.tip}</span></li>)}</ul>}
      {bridge.challenges.length > 0 && (
        <div className="space-y-2">{bridge.challenges.map((c) => (
          <Link key={c.id} to={`/passport/challenge/${c.id}`} className="flex items-center justify-between gap-3 rounded-lg bg-brand-soft px-4 py-3 text-brand-dark hover:bg-track">
            <span><span className="font-semibold">{c.title}</span><span className="block text-sm">{c.minutes} minutes, builds {andList(c.builds)}</span></span><ArrowRight size={18} aria-hidden className="shrink-0" />
          </Link>
        ))}</div>
      )}
      {!eligible && bridge.alternatives.length > 0 && (
        <div>
          <p className="font-semibold">Gigs you can apply for today</p>
          <ul className="mt-2 divide-y divide-line">{bridge.alternatives.map((g) => <li key={g.id}><Link to={`/gigs/${g.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:underline"><span>{g.title}<span className="block text-sm text-mute">{g.match.score}% match, {minutes(g.minutes)}</span></span><span className="num font-semibold">{rupees(g.payment)}</span></Link></li>)}</ul>
        </div>
      )}
    </div>
  );
}
export function SafetyNote() {
  return <Notice tone="warn" title="Protect yourself">Never pay to get work. Do not share OTPs, bank passwords or identity documents. Trust Radar shows what we observed. It cannot promise a gig is safe.</Notice>;
}
