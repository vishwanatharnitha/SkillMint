import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { cx, plural } from '../lib/format';
import { useApp, useLoad } from '../lib/hooks';
import { GigCard } from '../components/gig';
import { Button, Empty, ErrorState, Loading, Notice, Select } from '../components/ui';

const QUICK = [['first', 'First opportunities'], ['remote', 'Remote'], ['campus', 'Fits my schedule'], ['eligible', 'I can apply']];
const MORE = [['beginner', 'No experience'], ['flexible', 'Flexible hours'], ['verified', 'Demo-verified']];
const PAY = { '': [], low: ['', 200], mid: [200, 500], high: [500, ''] };

export default function Gigs() {
  const { meta } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [more, setMore] = useState(false);
  const state = useLoad(`/gigs?${params}`, { keep: true });
  const get = (k) => params.get(k) || '';
  const set = (changes) => setParams((old) => { const p = new URLSearchParams(old); for (const [k, v] of Object.entries(changes)) if (v) p.set(k, v); else p.delete(k); return p; }, { replace: true });
  // Search shortly after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setParams((old) => { if ((old.get('q') || '') === q.trim()) return old; const p = new URLSearchParams(old); if (q.trim()) p.set('q', q.trim()); else p.delete('q'); return p; }, { replace: true }), 250);
    return () => clearTimeout(t);
  }, [q, setParams]);
  const pay = Object.entries(PAY).find(([, [a, b]]) => String(a ?? '') === get('minPay') && String(b ?? '') === get('maxPay'))?.[0] || '';
  const active = [...params.keys()].filter((k) => k !== 'sort').length;
  const clear = () => { setQ(''); setParams({}, { replace: true }); };
  const chip = ([k, label]) => <button key={k} type="button" aria-pressed={get(k) === '1'} onClick={() => set({ [k]: get(k) ? '' : '1' })} className={cx('min-h-9 rounded-lg border px-3 text-sm font-semibold transition-colors', get(k) ? 'border-brand bg-brand-soft text-brand-dark' : 'border-edge text-soft hover:border-edge')}>{label}</button>;
  return (
    <>
      <h1>Explore Gigs</h1>
      <div className="mt-5 flex gap-2">
        <div className="relative flex-1"><Search size={18} aria-hidden className="absolute left-3.5 top-3.5 text-mute" /><input type="search" aria-label="Search gigs" placeholder="Search by skill, task or employer" value={q} onChange={(e) => setQ(e.target.value)} className="input !pl-10.5" /></div>
        <Button variant="outline" icon={SlidersHorizontal} aria-expanded={more} onClick={() => setMore(!more)}><span className="max-sm:sr-only">Filters</span></Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{QUICK.map(chip)}</div>
      {more && (
        <div className="card rise mt-4 grid gap-4 p-5 sm:grid-cols-3">
          <Select label="Skill" value={get('skill')} onValue={(skill) => set({ skill })} options={[['', 'Any skill'], ...meta.skills.map((s) => [s.id, s.name])]} />
          <Select label="Payment" value={pay} onValue={(k) => set({ minPay: PAY[k][0], maxPay: PAY[k][1] })} options={[['', 'Any amount'], ['low', 'Up to ₹200'], ['mid', '₹200 to ₹500'], ['high', '₹500 or more']]} />
          <Select label="Time needed" value={get('maxMinutes')} onValue={(maxMinutes) => set({ maxMinutes })} options={[['', 'Any length'], ['60', 'Up to 1 hour'], ['120', 'Up to 2 hours'], ['240', 'Up to 4 hours']]} />
          <Select label="Observed risk" value={get('risk')} onValue={(risk) => set({ risk })} options={[['', 'Any'], ['low', 'Low observed risk'], ['caution', 'Caution'], ['high', 'High observed risk']]} />
          <Select label="Who works on it" value={get('type')} onValue={(type) => set({ type })} options={[['', 'Anyone'], ['individual', 'Just me'], ['team', 'A team']]} />
          <Select label="Sort by" value={get('sort')} onValue={(sort) => set({ sort })} options={[['', 'Best match'], ['pay_high', 'Highest pay'], ['pay_low', 'Lowest pay'], ['shortest', 'Shortest'], ['deadline', 'Due soonest'], ['newest', 'Newest']]} />
          <div className="flex flex-wrap gap-2 sm:col-span-3">{MORE.map(chip)}</div>
        </div>
      )}
      <div className="mt-6">
        {state.error ? <ErrorState error={state.error} retry={state.reload} /> : !state.data ? <Loading /> : (
          <>
            <div className="mb-3 flex min-h-9 items-center justify-between"><p aria-live="polite" className="text-mute">{plural(state.data.gigs.length, 'gig')}{state.data.gigs.length !== state.data.total && ` of ${state.data.total}`}</p>{active > 0 && <Button small variant="ghost" onClick={clear}>Clear filters</Button>}</div>
            {state.data.gigs.length ? <div className={cx('grid gap-5 sm:grid-cols-2 lg:grid-cols-3', state.loading && 'opacity-60')}>{state.data.gigs.map((g) => <GigCard key={g.id} gig={g} />)}</div>
              : state.data.total === 0 ? <Empty icon={Search} title="No gigs in the live workspace yet">Employers have not posted anything here. Log out and try a demo account to explore sample gigs.</Empty>
                : <Empty icon={Search} title="No gigs match these filters" action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>Try fewer filters or a different word.</Empty>}
          </>
        )}
      </div>
      {get('risk') === 'high' && <Notice tone="risk" className="mt-6">These listings show serious warning signs. They are here so you can learn to spot them, and they are never recommended.</Notice>}
    </>
  );
}
