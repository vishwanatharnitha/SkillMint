import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { api, getToken, post, setOffline, setToken } from './lib/api';
import { cx } from './lib/format';
import { AppContext } from './lib/hooks';
import Layout, { Page, SectionTabs } from './components/Layout';
import { Button, ErrorState } from './components/ui';
import Landing, { StudentHome } from './pages/Landing';
import Auth from './pages/Auth';
import Onboarding from './pages/Onboarding';
import Gigs from './pages/Gigs';
import GigDetail from './pages/GigDetail';
import { Applications, ApplicationDetail } from './pages/Applications';
import Passport from './pages/Passport';
import Challenge from './pages/Challenge';
import Mission from './pages/Mission';
import Campus from './pages/Campus';
import { Teams, TeamDetail } from './pages/Teams';
import Profile from './pages/Profile';
import { Messages, Notifications, Settings } from './pages/Account';
import { AllApplicants, EmployerHome, EmployerProfile, ManageGigs, Talent } from './pages/employer/Dashboard';
import GigBuilder from './pages/employer/GigBuilder';
import Applicants from './pages/employer/Applicants';
import Admin from './pages/Admin';
import Info from './pages/Info';
import { SkillBridgeList, SkillDna } from './pages/Workspace';
import { Earnings, History } from './pages/Wallet';

function Toasts({ items, close }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-5 z-[60] flex flex-col items-center gap-2 lg:bottom-6">
      {items.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : undefined} className={cx('rise pointer-events-auto flex max-w-lg items-center gap-3 rounded-lg px-4 py-3 border bg-panel font-semibold text-ink shadow-lg', t.kind === 'error' ? 'border-edge' : 'border-line')}>
          {t.kind === 'error' ? <CircleAlert size={19} className="shrink-0 text-risk" aria-hidden /> : <CircleCheck size={19} className="shrink-0 text-win" aria-hidden />}{t.text}
          <button type="button" onClick={() => close(t.id)} aria-label="Dismiss" className="-mr-1 p-1"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [meta, setMeta] = useState(null);
  const [user, setUser] = useState(undefined); // undefined while loading, null when logged out
  const [failed, setFailed] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [version, setVersion] = useState(0);

  const close = useCallback((id) => setToasts((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((text, kind = 'ok') => {
    const id = Math.random();
    setToasts((l) => [...l.slice(-2), { id, text, kind }]);
    setTimeout(() => close(id), kind === 'error' ? 7000 : 4000);
  }, [close]);
  const refresh = useCallback(() => {
    const token = getToken();
    const apply = (next) => { if (getToken() === token) { if (!next) setToken(null); setUser(next && { ...next, session: token }); } }; // ignore answers for an account we have since left
    return (token ? api('/auth/me', { token }) : Promise.resolve(null)).then(apply, (e) => { if (e.status === 401 || e.status === 403) apply(null); else throw e; });
  }, []);

  useEffect(() => {
    Promise.all([api('/meta').then((m) => { if (!m.offlineDemo) setOffline(false); setMeta(m); }), refresh()]).catch(setFailed);
    const changed = () => setVersion((v) => v + 1);
    const expired = () => { setToken(null); setUser(null); };
    window.addEventListener('first500:changed', changed);
    window.addEventListener('first500:expired', expired);
    return () => { window.removeEventListener('first500:changed', changed); window.removeEventListener('first500:expired', expired); };
  }, [refresh]);
  // Keep unread counts current after each change and every 20 seconds.
  useEffect(() => {
    if (version) refresh().catch(() => {});
    const t = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 20000);
    return () => clearInterval(t);
  }, [version, refresh]);

  const value = useMemo(() => {
    // Finish redirects for the old account's page first, so a later navigate() wins.
    const enter = ({ token, user: u }) => { setToken(token); flushSync(() => setUser({ ...u, session: token })); return u; };
    return {
      user, meta, version, toast, refresh,
      login: async (email, password) => enter(await api('/auth/login', { method: 'POST', body: { email, password }, token: null })),
      signup: async (body) => enter(await api('/auth/signup', { method: 'POST', body, token: null })),
      demoLogin: async (account) => enter(await api('/demo/login', { method: 'POST', body: { account }, token: null })),
      resumeSession: async (token) => enter({ token, user: await api('/auth/me', { token }) }),
      // End the session on the server too. Leaving works even if that request fails.
      logout: () => { post('/auth/logout').catch(() => {}); setToken(null); setUser(null); },
    };
  }, [user, meta, version, toast, refresh]);

  if (failed) return <div className="mx-auto max-w-lg px-4 py-24"><ErrorState error={failed} retry={() => window.location.reload()} />{failed.data?.demoAvailable && <div className="mt-6 text-center"><p className="mb-3 text-soft">You can look around with fictional accounts in the meantime. Nothing you do there is saved to the live workspace.</p><Button onClick={() => { setOffline(true); setToken(null); window.location.reload(); }}>Open the demo workspace</Button></div>}</div>;
  if (!meta || user === undefined) return <div role="status" className="flex min-h-dvh items-center justify-center"><img src="/icon.svg" alt="Loading SkillMint" className="size-14 animate-pulse" /></div>;

  const role = user?.accountType;
  return (
    <AppContext value={value}>
      <BrowserRouter>
        <Routes>
          <Route key={user?.id || 'visitor'} element={<Layout key={user?.id || 'visitor'} />}>
            {!user && (
              <>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Auth key="login" mode="login" />} />
                <Route path="/signup" element={<Auth key="signup" mode="signup" />} />
              </>
            )}
            <Route element={<Page narrow />}>{['about', 'help', 'privacy'].map((p) => <Route key={p} path={`/${p}`} element={<Info page={p} />} />)}</Route>
            {role === 'student' && user.onboarded && <Route path="/" element={<StudentHome />} />}
            <Route element={<Page />}>
              {role === 'student' && (
                <>
                  {!user.onboarded && <Route path="/" element={<Onboarding />} />}
                  <Route path="/onboarding" element={<Onboarding />} />
                  <Route path="/gigs" element={<Gigs />} />
                  <Route path="/gigs/:id" element={<GigDetail />} />
                  <Route path="/applications/:id" element={<ApplicationDetail />} />
                  <Route path="/passport/challenge/:id" element={<Challenge />} />
                  <Route path="/teams/:id" element={<TeamDetail />} />
                  <Route path="/workspace" element={<Navigate to="/applications" replace />} />
                  <Route element={<SectionTabs set="work" />}>
                    <Route path="/applications" element={<Applications />} />
                    <Route path="/passport" element={<Passport />} />
                    <Route path="/workspace/dna" element={<SkillDna />} />
                    <Route path="/mission" element={<Mission />} />
                    <Route path="/earnings" element={<Earnings />} />
                    <Route path="/earnings/history" element={<History />} />
                    <Route path="/campus" element={<Campus />} />
                    <Route path="/workspace/bridge" element={<SkillBridgeList />} />
                    <Route path="/teams" element={<Teams />} />
                    <Route path="/messages" element={<Messages />} />
                  </Route>
                </>
              )}
              {role === 'employer' && (
                <>
                  <Route path="/" element={<EmployerHome />} />
                  <Route path="/employer" element={<Navigate to="/" replace />} />
                  <Route path="/employer/gigs" element={<ManageGigs />} />
                  <Route path="/employer/gigs/new" element={<GigBuilder key="new" />} />
                  <Route path="/employer/gigs/:id/edit" element={<GigBuilder key="edit" />} />
                  <Route path="/employer/gigs/:id" element={<Applicants />} />
                  <Route element={<SectionTabs set="work" />}>
                    <Route path="/employer/applicants" element={<AllApplicants />} />
                    <Route path="/employer/talent" element={<Talent />} />
                    <Route path="/messages" element={<Messages />} />
                  </Route>
                </>
              )}
              {role === 'admin' && <Route path="/" element={<Admin />} />}
              {user && (
                <Route element={<SectionTabs set="me" />}>
                  {role === 'student' && <Route path="/profile" element={<Profile />} />}
                  {role === 'employer' && <Route path="/employer/profile" element={<EmployerProfile />} />}
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/settings" element={<Settings />} />
                </Route>
              )}
            </Route>
            <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toasts items={toasts} close={close} />
    </AppContext>
  );
}
