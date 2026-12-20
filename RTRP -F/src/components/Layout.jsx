/* Page frame: top bar, section tabs and footer. */
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, LogOut, Menu, X } from 'lucide-react';
import { cx } from '../lib/format';
import { useApp } from '../lib/hooks';
import DemoGuide from './DemoBar';
import { Button } from './ui';

/* Main links per role. The last item lists other addresses that belong to the same section. */
const NAV = {
  student: [
    ['/', 'Home', []],
    ['/gigs', 'Explore Gigs', []],
    ['/workspace', 'My Workspace', ['/applications', '/passport', '/mission', '/earnings', '/campus', '/teams', '/messages', '/onboarding']],
    ['/profile', 'Profile', ['/settings', '/notifications']],
  ],
  employer: [
    ['/', 'Home', []],
    ['/employer/gigs', 'Manage Gigs', []],
    ['/employer/applicants', 'Applicants', ['/employer/talent', '/messages']],
    ['/employer/profile', 'Profile', ['/settings', '/notifications']],
  ],
  admin: [['/', 'Moderation', []], ['/settings', 'Profile', ['/notifications']]],
};
const TABS = {
  studentWork: [['/applications', 'My Applications'], ['/passport', 'Skill Passport'], ['/workspace/dna', 'Skill DNA'], ['/mission', 'First ₹500 Mission'], ['/earnings', 'Earnings'], ['/campus', 'Campus Mode'], ['/workspace/bridge', 'Skill Bridge'], ['/teams', 'Team-Up Gigs'], ['/messages', 'Messages']],
  employerWork: [['/employer/applicants', 'All applicants'], ['/employer/talent', 'Find talent'], ['/messages', 'Messages']],
  student: [['/profile', 'Profile'], ['/notifications', 'Notifications'], ['/settings', 'Privacy and settings']],
  employer: [['/employer/profile', 'Organisation'], ['/notifications', 'Notifications'], ['/settings', 'Privacy and settings']],
  admin: [['/settings', 'Settings'], ['/notifications', 'Notifications']],
};
const within = (path, base) => path === base || path.startsWith(`${base}/`);

export function Logo() {
  return <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight"><img src="/icon.svg" alt="" className="size-8" /><span>Skill<span className="text-brand">Mint</span></span></Link>;
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-7 sm:px-6">
        <div><Logo /><p className="mt-1.5 text-sm text-mute">A hackathon project. Gigs and payments are simulated.</p></div>
        <nav aria-label="Footer" className="flex gap-6 text-sm font-semibold text-soft">{[['/about', 'About'], ['/help', 'Help'], ['/privacy', 'Privacy']].map(([to, label]) => <Link key={to} to={to} className="inline-flex min-h-6 items-center hover:underline">{label}</Link>)}</nav>
      </div>
    </footer>
  );
}

function TopBar() {
  const { user, logout, meta } = useApp();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(null); // the address the menu was opened on, so moving on closes it
  const open = menu === pathname;
  const links = user ? NAV[user.accountType] : [];
  const active = ([to, , more]) => (to === '/' ? pathname === '/' : within(pathname, to) || more.some((m) => within(pathname, m)));
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-page">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        {user && (
          <nav aria-label="Main" className="ml-auto hidden h-full gap-7 md:flex">
            {links.map((l) => <Link key={l[0]} to={l[0]} aria-current={active(l) ? 'page' : undefined} className={cx('flex items-center border-b-2 pt-0.5 font-semibold transition-colors', active(l) ? 'border-brand text-brand-dark' : 'border-transparent text-soft hover:text-ink')}>{l[1]}</Link>)}
          </nav>
        )}
        <div className={cx('flex items-center gap-1', user ? 'max-md:ml-auto md:ml-3' : 'ml-auto')}>
          {user ? (
            <>
              {user.workspace === 'demo' && meta.demoMode && <DemoGuide />}
              <Link to="/notifications" aria-label={`Notifications, ${user.unread} unread`} className="relative rounded-lg p-2.5 text-soft hover:bg-fill hover:text-ink"><Bell size={20} aria-hidden />{user.unread > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-page bg-brand" />}</Link>
              <button type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setMenu(open ? null : pathname)} className="rounded-lg p-2.5 text-soft hover:bg-fill md:hidden">{open ? <X size={22} /> : <Menu size={22} />}</button>
            </>
          ) : <><Button small variant="ghost" to="/login">Log in</Button><Button small to="/signup">Sign up</Button></>}
        </div>
      </div>
      {user && open && (
        <nav aria-label="Main" className="rise absolute inset-x-0 border-b border-line bg-panel px-4 pb-4 pt-2 shadow-lg md:hidden">
          {links.map((l) => <Link key={l[0]} to={l[0]} onClick={() => setMenu(null)} aria-current={active(l) ? 'page' : undefined} className={cx('flex min-h-12 items-center rounded-lg px-3 font-semibold', active(l) ? 'bg-brand-soft text-brand-dark' : 'text-ink')}>{l[1]}</Link>)}
          <button type="button" onClick={logout} className="mt-1 flex min-h-12 w-full items-center gap-2 border-t border-line px-3 pt-1 font-semibold text-soft"><LogOut size={18} aria-hidden />Log out</button>
        </nav>
      )}
    </header>
  );
}

export default function Layout() {
  const { meta } = useApp();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-panel p-3 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <TopBar />
      {meta.offlineDemo && <p role="status" className="border-b border-line bg-warn-soft px-4 py-2 text-center text-sm font-semibold text-warn">Demo only. The live workspace is unavailable, so you are seeing fictional accounts and sample data.</p>}
      <main id="main" tabIndex={-1} className="flex-1 outline-none"><Outlet /></main>
      <Footer />
    </div>
  );
}

/* The normal content column. The homepage sets its own. */
export function Page({ narrow }) {
  return <div className={cx('mx-auto px-4 py-8 sm:px-6 sm:py-10', narrow ? 'max-w-3xl' : 'max-w-6xl')}><Outlet /></div>;
}

/* Links shown as tabs above a group of pages. On a phone the row scrolls to the current one. */
export function SectionTabs({ set }) {
  const { user, logout } = useApp();
  const { pathname } = useLocation();
  const row = useRef(null);
  const work = set === 'work';
  useEffect(() => {
    const el = row.current?.querySelector('[aria-current="page"]');
    if (el) row.current.scrollLeft = el.offsetLeft - 24;
  }, [pathname]);
  return (
    <>
      <div className="mb-8 flex items-center gap-4 border-b border-line">
        <nav ref={row} aria-label={work ? 'Workspace' : 'Profile'} className="relative -mb-px flex min-w-0 flex-1 gap-6 overflow-x-auto [scrollbar-width:none]">
          {TABS[work ? `${user.accountType}Work` : user.accountType].map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => cx('flex min-h-11 items-center whitespace-nowrap border-b-2 text-sm font-semibold', isActive ? 'border-brand text-brand-dark' : 'border-transparent text-mute hover:text-ink')}>{label}{to === '/messages' && user.unreadMessages > 0 && <span className="num ml-1.5 rounded-full bg-brand px-1.5 text-xs leading-5 text-on">{user.unreadMessages}<span className="sr-only"> unread</span></span>}</NavLink>)}
        </nav>
        {!work && <button type="button" aria-label="Log out" onClick={logout} className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 text-sm font-semibold text-soft hover:text-ink"><LogOut size={16} aria-hidden /><span className="max-sm:hidden">Log out</span></button>}
      </div>
      <Outlet />
    </>
  );
}
