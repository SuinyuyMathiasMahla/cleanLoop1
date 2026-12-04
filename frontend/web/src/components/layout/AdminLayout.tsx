import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useAuthStore } from '../../store/authStore';
import { useReportStore } from '../../store/reportStore';
import { Icon, IconName, Tip } from '../../ui/core';
import { RingMark, Wordmark } from '../../ui/Logo';
import { Avatar, Segmented } from '../../ui/blocks';
import { IconButton } from '../common/Button';
import { useThemeStore, ThemePref } from '../../ui/theme';
import { fmtDate, Lang, useLangStore, useT } from '../../i18n';

type NavKey = 'board' | 'reports' | 'tasks' | 'records' | 'crew' | 'stats' | 'notify';
const NAV: { to: string; icon: IconName; iconOn?: IconName; key: NavKey; badge?: boolean }[] = [
  { to: '/dashboard', icon: 'dashboard', key: 'board' },
  { to: '/reports', icon: 'reports', iconOn: 'reportsOn', key: 'reports', badge: true },
  { to: '/tasks', icon: 'tasks', iconOn: 'tasksOn', key: 'tasks' },
  { to: '/task-records', icon: 'document', key: 'records' },
  { to: '/crew', icon: 'group', key: 'crew' },
  { to: '/crew-statistics', icon: 'chart', key: 'stats' },
  { to: '/notifications', icon: 'megaphone', key: 'notify' },
];

const RAIL_KEY = 'cl-rail';

/** Light, dark or same as the device. Saved, and applied before paint by index.html. */
export function ThemeSwitch() {
  const tr = useT();
  const { pref, setPref } = useThemeStore();
  return (
    <Segmented<ThemePref>
      label={tr.theme.label}
      size="sm"
      value={pref}
      onChange={setPref}
      options={[
        { value: 'light', label: '', icon: 'sun', tip: tr.theme.light },
        { value: 'dark', label: '', icon: 'moon', tip: tr.theme.dark },
        { value: 'system', label: '', icon: 'system', tip: tr.theme.system },
      ]}
    />
  );
}

export function LangSwitch() {
  const tr = useT();
  const { lang, setLang } = useLangStore();
  return (
    <Segmented<Lang>
      label={tr.lang.label}
      size="sm"
      value={lang}
      onChange={setLang}
      options={[
        { value: 'en', label: 'EN', tip: tr.lang.en },
        { value: 'fr', label: 'FR', tip: tr.lang.fr },
      ]}
    />
  );
}

export function AdminLayout() {
  const tr = useT();
  const [wide, setWide] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) !== 'narrow';
    } catch {
      return true;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const { user, logout } = useAuthStore();
  const { reports } = useReportStore();
  const navigate = useNavigate();
  const location = useLocation();
  const waiting = reports.filter((r) => r.status === 'pending').length;

  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setDrawer(false);
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem(RAIL_KEY, wide ? 'wide' : 'narrow');
    } catch {
      // Not saved; the rail resets next visit.
    }
  }, [wide]);

  const signOut = () => {
    logout();
    navigate('/login');
  };

  const current = NAV.find((n) => location.pathname.startsWith(n.to));

  const Rail = ({ open, mobile }: { open: boolean; mobile?: boolean }) => (
    <div
      className="flex h-full flex-col bg-forest text-white"
      style={{ ['--ring-lit' as string]: '#A7B9A0' }}
    >
      <div className={clsx('flex h-20 items-center gap-3', open ? 'px-6' : 'justify-center')}>
        <RingMark size={34} className="text-white" />
        {open && (
          <div className="min-w-0">
            <Wordmark size={22} />
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/60">
              {tr.nav.portal}
            </p>
          </div>
        )}
        {mobile && (
          <IconButton
            icon="close"
            label={tr.nav.closeMenu}
            variant="light"
            className="ml-auto"
            onClick={() => setDrawer(false)}
          />
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label={tr.nav.label}>
        {NAV.map(({ to, icon, iconOn, key, badge }) => {
          const label = tr.nav[key];
          const link = (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                clsx(
                  'press flex h-12 items-center rounded-full font-semibold transition-colors duration-200 ease-effects',
                  open ? 'gap-3 px-4' : 'w-12 justify-center',
                  isActive
                    ? 'bg-sage text-black'
                    : 'text-white/85 hover:bg-white/10 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon name={isActive && iconOn ? iconOn : icon} size={22} />
                  {open && <span className="flex-1 truncate text-[15px]">{label}</span>}
                  {badge && waiting > 0 && (
                    <span
                      className={clsx(
                        'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                        isActive ? 'bg-black text-white' : 'bg-sage text-black',
                        !open && 'absolute right-0 top-0',
                      )}
                      aria-label={tr.nav.waiting(waiting)}
                    >
                      {waiting > 99 ? '99+' : waiting}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
          return open ? (
            link
          ) : (
            <Tip key={to} label={label} side="right" className="flex">
              {link}
            </Tip>
          );
        })}
      </nav>

      <div
        className={clsx(
          'border-t border-white/10 p-3',
          !open && 'flex flex-col items-center gap-2',
        )}
      >
        {open ? (
          <div className="flex items-center gap-3 rounded-full px-2 py-1">
            <Avatar name={user?.name ?? ''} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user?.name}</p>
              <p className="truncate text-xs text-white/60">{user?.email}</p>
            </div>
            <IconButton
              icon="logout"
              label={tr.nav.signOut}
              variant="light"
              size="sm"
              tipSide="top"
              onClick={signOut}
            />
          </div>
        ) : (
          <IconButton
            icon="logout"
            label={tr.nav.signOut}
            variant="light"
            tipSide="right"
            onClick={signOut}
          />
        )}
        {!mobile && (
          <button
            type="button"
            onClick={() => setWide(!open)}
            className={clsx(
              'press mt-2 flex h-10 items-center gap-2 rounded-full text-sm font-semibold text-white/70 hover:text-white',
              open ? 'w-full px-3' : 'w-10 justify-center',
            )}
            aria-label={open ? tr.nav.collapse : tr.nav.expand}
          >
            <Icon name={open ? 'chevronLeft' : 'chevronRight'} size={20} />
            {open && tr.nav.collapse}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <aside
        className={clsx(
          'hidden shrink-0 transition-[width] duration-300 ease-effects lg:block',
          wide ? 'w-[264px]' : 'w-[88px]',
        )}
      >
        <Rail open={wide} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 animate-fade bg-black/50"
            onClick={() => setDrawer(false)}
            aria-hidden="true"
          />
          <aside
            className="relative w-[288px] max-w-[85vw] animate-drawer shadow-float"
            role="dialog"
            aria-modal="true"
            aria-label={tr.nav.label}
          >
            <Rail open mobile />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-bg/90 px-3 backdrop-blur sm:px-6">
          <IconButton
            icon="list"
            label={tr.nav.menu}
            className="lg:hidden"
            onClick={() => setDrawer(true)}
          />
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <RingMark size={26} className="text-forest dark:text-sage" />
            <span className="truncate text-base font-bold">
              {current ? tr.nav[current.key] : ''}
            </span>
          </div>
          <div className="hidden items-center gap-2 text-sm text-muted lg:flex">
            <span className="flex items-center gap-1.5 font-semibold text-ink">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage opacity-70 motion-reduce:hidden" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-forest dark:bg-sage" />
              </span>
              {tr.common.live}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {fmtDate(tr, new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <LangSwitch />
            </div>
            <ThemeSwitch />
          </div>
        </header>

        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <Outlet />
          <div className="px-4 pb-8 sm:hidden">
            <LangSwitch />
          </div>
        </main>
      </div>
    </div>
  );
}
