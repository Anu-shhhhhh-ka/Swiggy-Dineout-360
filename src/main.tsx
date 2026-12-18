import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './campus/campus.css';
import { campusExtendData } from './campus/campus';

// Campus module adds its extra Dineout restaurants, menus and opening-hours metadata before anything renders.
campusExtendData();

// Routes (path, or hash in the single-file build):
//   /                  the demo: split view, customer app, restaurant consoles, deck, research inputs, guide
//   /partner[/r2]      stand-alone partner console sign-in (demo accounts, own restaurant only)
//   #/join/CODE        a friend's Plan Together page from an invite link (needs the shared backend)
//   /test              consented student test (anonymous events + feedback)
//   /research-admin    private research dashboard (Supabase Auth + RLS; never linked from the demo)
const Student = lazy(() => import('./research/StudentApp'));
const Partner = lazy(() => import('./partner/PartnerApp'));
const Admin = lazy(() => import('./admin/AdminApp'));
const Studio = lazy(() => import('./App'));
const Join = lazy(() => import('./join/JoinApp'));

// v4: the demo stays the main app; the research system from v3 is back on at its own links.
// Build with VITE_ENABLE_RESEARCH=false to ship a demo-only bundle.
const RESEARCH = import.meta.env.VITE_ENABLE_RESEARCH !== 'false';
function pick() {
  const path = location.pathname.replace(/\/+$/, '');
  const hash = location.hash;
  if (RESEARCH && (path.endsWith('/research-admin') || hash.startsWith('#/research-admin'))) return Admin;
  if (RESEARCH && (path.endsWith('/test') || hash.startsWith('#/test'))) return Student;
  if (/\/join\/[A-Za-z0-9]+$/.test(path) || hash.startsWith('#/join/')) return Join;
  if (/\/partner(\/|$)/.test(path) || hash.startsWith('#/partner')) return Partner;
  return Studio;
}
const Root = pick();
window.addEventListener('hashchange', () => { if (pick() !== Root) location.reload(); });

createRoot(document.getElementById('root')!).render(
  <StrictMode><Suspense fallback={<div style={{ padding: 40, fontFamily: 'system-ui' }}>Loading…</div>}><Root /></Suspense></StrictMode>,
);
