import { ArrowUp, CalendarCheck, Check, Cpu, Leaf, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { askLLM, getHealth, type LlmTurn } from '../adapters/llm';
import { RESTAURANTS, slotsFor } from '../data/seed';
import { parse, recommend, summarise, to12 } from '../engine/assistant';
import { evaluate } from '../engine/budget';
import { womenPref } from '../engine/womenPref';
import { budgetPeople, groundedContext, mid, offlineTurn } from '../engine/concierge';
import { estimatePerPerson } from '../engine/pricing';
import { EMPTY_INTENT } from '../engine/assistant';
import { act, activeRes, getState, useStore } from '../store';
import type { ChatMsg } from '../types';
import { track, useTrackMount } from '../research/track';
import { Header, RPhoto, Rating, Sim, inr } from './ui';

/** Deterministic turn (used by the demo story and as the fallback). Applies the same side effects as the UI. */
export function runOffline(text: string, source: ChatMsg['source'] = 'offline') {
  act.chat([{ id: mid(), role: 'user', text }]);
  const r = offlineTurn(text);
  act.chat(r.msgs.map((m) => ({ ...m, source })), r.intent);
  if (r.intent.party) act.draft({ guests: r.intent.party });
  if (r.draftTime) act.draft({ time: r.draftTime });
}

function fromLlm(t: LlmTurn): ChatMsg {
  const actions: ChatMsg['actions'] = [];
  const a = t.action;
  if (a?.type === 'propose_booking' && a.restaurantId) actions.push({ label: 'Review booking', action: `book:${a.restaurantId}`, primary: true });
  if (a?.type === 'propose_time_change' && a.time) actions.push({ label: `Move to ${to12(a.time)}`, action: `move:${a.time}`, primary: true });
  if (a?.type === 'open_group') actions.push({ label: 'Start Plan Together', action: 'group', primary: true });
  if (a?.type === 'set_travel' && a.rideId) actions.push({ label: 'Use this travel mode in the budget', action: `travel:${a.rideId}` });
  return { id: mid(), role: 'ai', text: t.reply, cards: t.restaurantIds?.length ? t.restaurantIds : undefined, actions, source: 'llm', steps: [`${t.provider ?? 'Model'}${t.model ? ` (${t.model})` : ''} read structured restaurant, slot, hours and review-evidence data`, 'Card numbers computed by Dineout 360, not the model'] };
}

export default function AI() {
  const chat = useStore((s) => s.chat);
  const intent = useStore((s) => s.intent);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const [prov, setProv] = useState<string>('');
  const [useLive, setUseLive] = useState(true);
  const [confirmMove, setConfirmMove] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { getHealth().then((h) => { setLive(!!h?.llm); setProv(h?.provider ?? ''); }); }, []);
  useTrackMount('ai_assistant_opened');
  const recd = (msgs: ChatMsg[]) => { const c = msgs.find((m) => m.cards?.length); if (c) track('restaurant_recommended', { restaurantId: c.cards![0], props: { count: c.cards!.length } }); };

  const send = async (t: string) => {
    if (!t.trim() || busy) return;
    setText(''); setBusy(true);
    // Only the kind of request is recorded — never the text the student typed.
    const kind = parse(t, getState().intent).kind;
    track('ai_query_submitted', { props: { kind, source: live && useLive ? 'llm' : 'offline', length_bucket: t.length < 40 ? 'short' : t.length < 120 ? 'medium' : 'long' } });
    if (live && useLive) {
      act.chat([{ id: mid(), role: 'user', text: t }]);
      try {
        const s = getState();
        const hist = s.chat.filter((m) => m.text).map((m) => ({ role: m.role === 'user' ? 'user' as const : 'assistant' as const, text: m.text }));
        const turn = await askLLM(hist, groundedContext(s, s.intent));
        const lm = fromLlm(turn); act.chat([lm], { ...getState().intent, ...turn.intentPatch }); recd([lm]);
        if (turn.intentPatch?.party) act.draft({ guests: turn.intentPatch.party });
        if (turn.intentPatch?.time) act.draft({ time: turn.intentPatch.time });
      } catch {
        const r = offlineTurn(t);
        act.chat(r.msgs.map((m) => ({ ...m, source: 'fallback' as const })), r.intent); recd(r.msgs);
        if (r.draftTime) act.draft({ time: r.draftTime });
      }
      setBusy(false);
    } else {
      act.chat([{ id: mid(), role: 'user', text: t }]);
      setTimeout(() => { const r = offlineTurn(t); act.chat(r.msgs, r.intent); recd(r.msgs); if (r.intent.party) act.draft({ guests: r.intent.party }); if (r.draftTime) act.draft({ time: r.draftTime }); setBusy(false); }, 550);
    }
  };
  const doAction = (a: string, cards?: string[]) => {
    if (a === 'group') { const ids = cards?.length ? cards : recommend(getState().intent).map((x) => x.r.id); act.setMode('together'); act.group((g) => ({ ...g, shortlist: ids.slice(0, 3) })); act.go('group'); }
    else if (a.startsWith('book:')) { const rid = a.slice(5); track('restaurant_selected', { restaurantId: rid, props: { via: 'ai_action' } }); const i = getState().intent; act.draft({ restaurantId: rid, guests: i.party ?? getState().draft.guests, time: i.time ?? getState().draft.time }); act.go('guests'); }
    else if (a.startsWith('move:')) setConfirmMove(a.slice(5));
    else if (a.startsWith('travel:')) { act.group((g) => ({ ...g, travelPref: a.slice(7) })); act.chat([{ id: mid(), role: 'ai', text: 'Done — Budget Guard now uses that travel mode for everyone’s estimate.', source: 'offline' }]); }
  };
  useEffect(() => { const h = (e: Event) => send((e as CustomEvent).detail); window.addEventListener('ai-send', h); return () => window.removeEventListener('ai-send', h); });
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [chat.length, busy]);
  const ctx = summarise(intent);
  const res = useStore((s) => activeRes(s));

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Swiggy AI" sub={<span className="row" style={{ gap: 6 }}>{live && useLive ? <span className="pill green"><Cpu size={11} />Live AI{prov ? ` • ${prov}` : ''} • grounded</span> : <span className="pill gray"><Cpu size={11} />Offline planner</span>}{live && <button className="xs b" style={{ color: 'var(--or)' }} onClick={() => setUseLive(!useLive)}>{useLive ? 'Use offline' : 'Use live AI'}</button>}</span>} back="home" right={<button className="chip" onClick={() => act.set({ chat: getState().chat.slice(0, 1), intent: EMPTY_INTENT })}>New chat</button>} />
      {ctx.length > 0 && <div className="ctxbar">{ctx.map((c) => <span key={c}>{c}</span>)}</div>}
      <div className="chat2">
        {chat.map((m, idx) => m.role === 'user' ? <div key={m.id} className="msg-user">{m.text}</div> : (
          <div key={m.id} className="col" style={{ gap: 10 }}>
            <div className="msg-ai">
              <div className="av"><Sparkles size={14} /></div>
              <div className="tx">
                {m.steps && m.steps.length > 0 && <div className="steps-done">{m.steps.map((x) => <span key={x}><Check size={12} color="var(--green)" />{x}</span>)}</div>}
                {m.text}
                {idx > 0 && <div className="src">{m.source === 'llm' ? <><ShieldCheck size={11} />Live AI reply • card figures computed from Dineout 360 data</> : m.source === 'fallback' ? 'Live AI unavailable — answered by the offline planner' : 'Offline planner • deterministic, no LLM'}</div>}
              </div>
            </div>
            {m.cards && <div className="reccards">{m.cards.map((rid) => <RecCard key={rid} rid={rid} budgetIds={m.budgetIds} />)}</div>}
            {m.actions && m.actions.length > 0 && <div className="row wrap" style={{ paddingLeft: 38, gap: 6 }}>{m.actions.map((a) => <button key={a.label} className={`btn sm ${a.primary ? '' : 'ghost'}`} onClick={() => doAction(a.action, m.cards)}>{a.action === 'group' && <Users size={14} />}{a.label}</button>)}</div>}
            {m.chips && idx === chat.length - 1 && <div className="hscroll" style={{ paddingLeft: 38, flexWrap: 'wrap' }}>{m.chips.map((c) => <button key={c} className="chip wrap" onClick={() => send(c)}>{c}</button>)}</div>}
          </div>
        ))}
        {busy && <div className="msg-ai"><div className="av"><Sparkles size={14} /></div><div className="tx"><div className="steps-done"><span><span className="typing"><i /><i /><i /></span>{live && useLive ? 'Asking the live model with restaurant data…' : 'Checking restaurants, slots, travel and budgets…'}</span></div></div></div>}
        <div ref={end} />
      </div>
      <div className="composer">
        <form className="in" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about places, budgets, timing…" aria-label="Message" />
          <button className="send" aria-label="Send" disabled={busy}><ArrowUp size={18} /></button>
        </form>
        <div className="xs muted" style={{ textAlign: 'center', marginTop: 5 }}>Bookings and changes always need your tap to confirm.</div>
      </div>
      {confirmMove && res && (
        <div className="sheet-bg" onClick={() => setConfirmMove(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="between"><div className="b" style={{ fontSize: 17 }}>Move booking?</div><button onClick={() => setConfirmMove(null)} aria-label="Close"><X size={18} /></button></div>
            <div className="kv"><span>Booking</span><b>{res.ref}</b></div>
            <div className="kv"><span>From</span><b>{to12(res.time)}</b></div>
            <div className="kv"><span>To</span><b>{to12(confirmMove)}</b></div>
            <div className="toast info" style={{ margin: '10px 0' }}><ShieldCheck size={16} />Demo change. Swiggy’s documented Dineout MCP tools have no reschedule call, so in live mode this would hand off to the Dineout booking page.</div>
            <button className="btn block" onClick={() => { act.moveReservation(confirmMove); act.chat([{ id: mid(), role: 'ai', text: `Moved ${res.ref} to ${to12(confirmMove)}. Your departure time and the kitchen schedule were updated, and the restaurant was notified.`, source: 'offline' }]); setConfirmMove(null); }}>Confirm move to {to12(confirmMove)}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function WomenBadge({ rid }: { rid: string }) {
  const r = RESTAURANTS.find((x) => x.id === rid)!;
  const w = womenPref(rid, Date.now(), (r as unknown as { cp?: { women?: number } }).cp?.women);
  return w.badge ? <button className="wbadge" style={{ marginTop: 6 }} onClick={() => { (window as unknown as { __womenOpen?: string }).__womenOpen = rid; act.go('detail', rid); }}>👩 Preferred by Women • {w.avgComfort}/5 • {w.eligible} reviews • Demo feedback ›</button> : null;
}

function RecCard({ rid, budgetIds }: { rid: string; budgetIds?: string[] }) {
  const r = RESTAURANTS.find((x) => x.id === rid)!;
  const intent = useStore((s) => s.intent);
  const shortlist = useStore((s) => s.group?.shortlist ?? []);
  const date = useStore((s) => s.draft.date);
  const s = getState();
  const people = budgetPeople(s, intent).filter((p) => !budgetIds || budgetIds.includes(p.id) || p.id.startsWith('h'));
  const party = intent.party ?? (people.length || 2);
  const pp = estimatePerPerson(r, party);
  const why = recommend(intent, 6).find((x) => x.r.id === rid)?.why ?? [];
  const sl = intent.time ? slotsFor(r, date).find((x) => x.time === intent.time) : null;
  const g = people.length > 1 ? evaluate(r, people, s.group?.travelPref ?? null, [], false) : null;
  const inList = shortlist.includes(rid);
  return (
    <div className="rec">
      <RPhoto r={r} h={118}>{r.offer && <div className="offerband" style={{ padding: '22px 10px 6px' }}><div className="b" style={{ fontSize: 13 }}>{r.offer.label}</div></div>}</RPhoto>
      <div className="body">
        <div className="between"><div className="b" style={{ fontSize: 15, letterSpacing: -.2 }}>{r.name}</div><Rating v={r.rating} /></div>
        <div className="xs muted">{r.cuisines.slice(0, 2).join(', ')} • {r.area.split(',')[0]} • {inr(r.costForTwo)} for two</div>
        <div className="allin">
          <div className="between"><span>Food, typical</span><b>{inr(pp.meal)}</b></div>
          <div className="between"><span>Travel share, return</span><b>{inr(pp.travel)}</b></div>
          <div className="between" style={{ borderTop: '1px dashed var(--line)', marginTop: 4, paddingTop: 4 }}><span className="b">Est. all-in / person</span><b style={{ color: 'var(--or-d)' }}>{inr(pp.total)}</b></div>
        </div>
        {g && <div className={`fitline ${g.allFit ? 'ok' : 'no'}`}>{g.allFit ? <><Check size={13} />Fits all {g.rows.length} budgets</> : <><X size={13} />Over for {g.over.map((o) => `${o.p.name.replace(' (you)', '')} (+₹${o.gap})`).join(', ')}</>}</div>}
        {sl !== null && sl !== undefined && <div className="xs b row" style={{ color: sl.left ? 'var(--green)' : 'var(--amber)', gap: 4, marginTop: 4 }}><CalendarCheck size={12} />{sl.left ? `${to12(sl.time)} open • ${sl.left} left` : `${to12(sl.time)} full`}</div>}
        {r.pureVeg && <div className="xs b row" style={{ color: 'var(--green)', gap: 4, marginTop: 2 }}><Leaf size={12} />Pure veg kitchen</div>}
        {intent.womenPref && <WomenBadge rid={r.id} />}
        {why.length > 0 && <div className="xs muted" style={{ marginTop: 6, lineHeight: 1.35 }}>Why: {why.join(' • ')}</div>}
        <div className="row" style={{ marginTop: 9 }}>
          <button className="btn sm" style={{ flex: 1 }} onClick={() => { track('restaurant_selected', { restaurantId: r.id, props: { via: 'ai_card' } }); act.draft({ restaurantId: r.id, guests: party, time: intent.time ?? getState().draft.time }); act.go('guests'); }}>Book table</button>
          <button className={`btn sm ${inList ? 'green' : 'soft'}`} onClick={() => act.group((x) => ({ ...x, shortlist: inList ? x.shortlist.filter((y) => y !== rid) : [...x.shortlist, rid].slice(-4) }))}>{inList ? '✓ In vote' : '+ Vote'}</button>
        </div>
        <div style={{ marginTop: 7 }}><Sim>Estimate • simulated fares & offer</Sim></div>
      </div>
    </div>
  );
}
