// Private, device-local data: personal outing budgets and "whose phone is this".
//
// Privacy model
// - A personal outing limit belongs to one participant. It is stored ONLY in this device's localStorage
//   under its own key — never in the shared plan (store.ts), never broadcast to other tabs, never sent
//   to the research backend or the LLM. Analytics events carry only booleans, never values.
// - In a deployed product each friend's limit would live on their own phone (or behind row-level
//   security on their own account). The prototype runs every simulated phone in one browser, so the
//   "Viewing as" switcher picks which participant's device you are looking at; components may only read
//   the vault for the current viewer.

import { useSyncExternalStore } from 'react';

const KEY = 'd360.private.v1';
const VIEWER_KEY = 'd360.viewer.v1';

export interface PrivateBudget { limit: number | null; enabled: boolean }
type Vault = Record<string, PrivateBudget>;

const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const sub = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

function read(): Vault { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }
let vault: Vault = typeof localStorage !== 'undefined' ? read() : {};
let viewer: string = (() => { try { return sessionStorage.getItem(VIEWER_KEY) || 'p1'; } catch { return 'p1'; } })();

export function myBudget(id: string): PrivateBudget { return vault[id] ?? { limit: null, enabled: false }; }
export function setMyBudget(id: string, patch: Partial<PrivateBudget>) {
  vault = { ...vault, [id]: { ...myBudget(id), ...patch } };
  try { localStorage.setItem(KEY, JSON.stringify(vault)); } catch { /* storage unavailable */ }
  emit();
}
export function clearVault() { vault = {}; try { localStorage.removeItem(KEY); } catch { /* ignore */ } emit(); }

export function getViewer() { return viewer; }
export function setViewer(id: string) { viewer = id; try { sessionStorage.setItem(VIEWER_KEY, id); } catch { /* ignore */ } emit(); }

/** The current viewer's own budget — the only budget a screen may read. */
export function useMyBudget(): { viewer: string; budget: PrivateBudget } {
  const v = useSyncExternalStore(sub, () => viewer);
  const b = useSyncExternalStore(sub, () => vault[v] ?? EMPTY);
  return { viewer: v, budget: b };
}
export function useViewer() { return useSyncExternalStore(sub, () => viewer); }
const EMPTY: PrivateBudget = { limit: null, enabled: false };
