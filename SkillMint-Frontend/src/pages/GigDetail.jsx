import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { post } from '../lib/api';
import { rupees } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { ApplyFlow } from '../components/ApplyFlow';
import { GigFacts, Match, MatchBreakdown, RiskBadge, SafetyNote, ScheduleFit, SkillBridge, SkillStates, TrustRadar, Verification } from '../components/gig';
import { EvidenceItem, ReportButton } from '../components/shared';
import { Button, Loaded, Modal, Notice } from '../components/ui';

const Block = ({ title, children, id }) => <section id={id} className="card p-5 sm:p-6"><h2 className="mb-4 text-xl">{title}</h2>{children}</section>;

function Actions({ gig, onApply }) {
  const { busy, run } = useAction();
  const navigate = useNavigate();
  if (gig.application) return <Button to={`/applications/${gig.application.id}`} className="w-full">See your application</Button>;
  if (gig.team) return <Button to={`/teams/${gig.team.id}`} icon={Users} className="w-full">{gig.team.status === 'invited' ? 'Answer your team invitation' : `Open ${gig.team.name}`}</Button>;
  if (!gig.match.eligible) return <><p className="mb-3 font-semibold">You cannot apply yet</p><ul className="mb-3 space-y-1 text-sm text-soft">{gig.match.blockers.map((b) => <li key={b.key}>{b.text}</li>)}</ul><Button variant="outline" className="w-full" onClick={() => document.getElementById('bridge').scrollIntoView({ behavior: 'smooth' })}>See how to get there</Button></>;
  if (gig.gig_type === 'team') return <Button busy={busy === 'team'} icon={Users} className="w-full" onClick={async () => { const t = await run('team', () => post('/teams', { gigId: gig.id, name: `${gig.title.split(' ').slice(0, 2).join(' ')} team` })); if (t) navigate(`/teams/${t.id}`); }}>Start a team</Button>;
  return <Button className="w-full" variant={gig.risk.level === 'high' ? 'danger' : 'primary'} onClick={onApply}>{gig.risk.level === 'high' ? 'Apply despite warnings' : 'Apply for this gig'}</Button>;
}

export default function GigDetail() {
  const { id } = useParams();
  const state = useLoad(`/gigs/${id}`);
  const [applying, setApplying] = useState(false);
  return (
    <Loaded state={state}>
      {(gig) => (
        <div className="grid gap-6 lg:grid-cols-[1fr_310px]">
          <div className="min-w-0 space-y-6">
            <header>
              <h1>{gig.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2"><span className="font-semibold">{gig.employer.name}</span><Verification status={gig.employer.verification} /><RiskBadge risk={gig.risk} /></p>
              <GigFacts gig={gig} className="mt-3 !text-base" />
            </header>
            <div className="card p-5 lg:hidden"><p className="num mb-3 text-3xl font-semibold">{rupees(gig.payment)}</p><Actions gig={gig} onApply={() => setApplying(true)} /></div>
            {gig.risk.level === 'high' && <Notice tone="risk" title={gig.risk.summary}>{gig.risk.signals.filter((s) => s.level === 'high').map((s) => s.detail).join(' ')}</Notice>}
            <Block title="What you would do">
              <p className="whitespace-pre-line text-soft">{gig.description}</p>
              {gig.deliverables.length > 0 && <><p className="mt-5 font-semibold">You deliver</p><ul className="mt-1.5 list-disc space-y-1 pl-5 text-soft">{gig.deliverables.map((d) => <li key={d}>{d}</li>)}</ul></>}
              <dl className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
                {[['Payment timing', gig.payment_terms || 'Not stated'], ['Changes', gig.revisions === null ? 'Not stated' : gig.revisions ? `Up to ${gig.revisions}` : 'None expected'], ['Experience', gig.experience_level === 'none' ? 'None needed' : 'Some needed']].map(([k, val]) => <div key={k}><dt className="text-sm text-mute">{k}</dt><dd className="font-semibold">{val}</dd></div>)}
              </dl>
            </Block>
            <Block title="Why this matches you">
              <div className="flex flex-wrap items-center justify-between gap-4"><Match value={gig.match.score} big /><SkillStates skills={gig.match.skills} /></div>
              <details className="mt-4"><summary className="link w-fit">How the score adds up</summary><div className="mt-5"><MatchBreakdown breakdown={gig.match.breakdown} /></div></details>
            </Block>
            <Block title="Trust Radar"><TrustRadar risk={gig.risk} /><div className="mt-5"><SafetyNote /></div></Block>
            {(gig.bridge.learning.length > 0 || !gig.match.eligible) && <Block id="bridge" title={gig.match.eligible ? 'Make your application stronger' : 'Skill Bridge: how to get there'}><SkillBridge bridge={gig.bridge} eligible={gig.match.eligible} /></Block>}
            {gig.evidence.length > 0 && <Block title="Your proof for this gig"><div className="space-y-3">{gig.evidence.map((e) => <EvidenceItem key={e.id} e={e} />)}</div></Block>}
            {gig.employer.about && <Block title={`About ${gig.employer.name}`}><p className="text-soft">{gig.employer.about}</p></Block>}
          </div>
          <aside className="max-lg:order-last">
            <div className="space-y-4 lg:sticky lg:top-22">
              <div className="card p-5 max-lg:hidden"><p className="num text-3xl font-semibold">{rupees(gig.payment)}</p><p className="mb-4 mt-1 text-sm text-mute">Simulated payment{gig.risk.hourly ? `, about ${rupees(gig.risk.hourly)} an hour` : ''}</p><Actions gig={gig} onApply={() => setApplying(true)} /></div>
              <div className="card p-5"><ScheduleFit schedule={gig.match.schedule} flexible={gig.flexible} /></div>
              <div className="text-center"><ReportButton type="gig" id={gig.id} reported={gig.reported} /></div>
            </div>
          </aside>
          <Modal open={applying} onClose={() => setApplying(false)} title={`Apply: ${gig.title}`}><ApplyFlow gig={gig} /></Modal>
        </div>
      )}
    </Loaded>
  );
}
