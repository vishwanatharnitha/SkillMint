import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, GraduationCap } from 'lucide-react';
import { useApp } from '../lib/hooks';
import { cx } from '../lib/format';
import { Button, Input, Notice, TextLinkRow } from '../components/ui';

const ROLES = [['student', GraduationCap, 'Student', 'Find skills and earn'], ['employer', Building2, 'Employer', 'Post gigs and review work']];

export default function Auth({ mode }) {
  const signup = mode === 'signup';
  const { login, signup: register, demoLogin, meta } = useApp();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const [f, setF] = useState({ accountType: params.get('as') === 'employer' ? 'employer' : 'student', workspace: meta.offlineDemo ? 'demo' : 'live' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (val) => setF({ ...f, [k]: val });
  async function go(fn) {
    setBusy(true); setError(null);
    try { await fn(); navigate(state?.to || '/'); } catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); go(() => (signup ? register(f) : login(f.email, f.password))); }}>
        {signup && (
          <fieldset>
            <legend className="mb-2 font-semibold">I am a</legend>
            <div className="grid grid-cols-2 gap-3">
              {ROLES.map(([value, Icon, label, text]) => (
                <label key={value} className={cx('cursor-pointer rounded-xl border p-4 focus-within:outline-[2.5px] focus-within:outline-offset-2 focus-within:outline-brand', f.accountType === value ? 'border-brand bg-brand-soft' : 'border-edge bg-panel')}>
                  <input type="radio" name="role" value={value} checked={f.accountType === value} onChange={() => set('accountType')(value)} className="sr-only" />
                  <Icon size={22} aria-hidden className={f.accountType === value ? 'text-brand-dark' : 'text-mute'} /><span className="mt-2 block font-semibold">{label}</span><span className="block text-sm text-soft">{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {signup && <Input label="Your name" required autoComplete="name" maxLength={80} value={f.fullName} onValue={set('fullName')} />}
        {signup && f.accountType === 'employer' && <Input label="Organisation name" required autoComplete="organization" maxLength={120} value={f.orgName} onValue={set('orgName')} />}
        <Input label="Email" type="email" required autoComplete="email" value={f.email} onValue={set('email')} hint={signup ? 'Never shown to other users.' : undefined} />
        <Input label="Password" type="password" required minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} value={f.password} onValue={set('password')} hint={signup ? 'At least 8 characters.' : undefined} />
        {signup && meta.demoMode && (
          <fieldset className="rounded-xl border border-line bg-panel p-4">
            <legend className="px-1 font-semibold">Where should this account live?</legend>
            {[['demo', 'Demo workspace', 'Use the fictional gigs. Removed when the demo is reset, so do not enter real details.'], ['live', 'Live workspace', 'A clean space without demo gigs. A demo reset never touches it.']].map(([value, label, text]) => (
              <label key={value} className="flex cursor-pointer gap-3 py-1.5"><input type="radio" name="workspace" className="mt-1 size-4 accent-brand" checked={f.workspace === value} onChange={() => set('workspace')(value)} /><span><span className="font-semibold">{label}</span><span className="block text-sm text-mute">{text}</span></span></label>
            ))}
          </fieldset>
        )}
        {error && <div role="alert"><Notice tone="risk">{error}</Notice></div>}
        <Button type="submit" busy={busy} className="w-full">{signup ? 'Create account' : 'Log in'}</Button>
      </form>
      <TextLinkRow text={signup ? 'Already have an account?' : 'New here?'} to={signup ? '/login' : '/signup'} link={signup ? 'Log in' : 'Create an account'} />
      {!signup && meta.demoMode && (
        <section className="mt-8 border-t border-line pt-6">
          <h2>Open a demo account</h2>
          <p className="text-sm text-mute">Fictional people. No password needed.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">{meta.demoAccounts.map((a) => <Button key={a.key} variant="outline" disabled={busy} onClick={() => go(() => demoLogin(a.key))} className="!justify-between">{a.name}<span className="text-sm font-normal text-mute">{a.type}</span></Button>)}</div>
        </section>
      )}
    </div>
  );
}
