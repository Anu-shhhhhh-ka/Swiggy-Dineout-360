import { BadgePercent, CalendarCheck, ChefHat, ChevronDown, ChevronLeft, Clock, Compass, Heart, Home as HomeIcon, MapPin, Mic, Search, SlidersHorizontal, Sparkles, Star, User, Utensils } from 'lucide-react';
import { useState } from 'react';
import { CUISINE_TILES } from '../data/photos';
import { MENUS, RESTAURANTS } from '../data/seed';
import { DISH_PHOTO } from '../data/photos';
import { act, useStore } from '../store';
import { Photo, RPhoto, Rating, Sim, Veg, inr } from './ui';
import { useTrackMount } from '../research/track';
import { CPDish } from '../campus/campus';
import { LateNightTravel, WomenPrefCard } from './WomenPref';

import { PROMPTS, startAI } from './prompts';
export { startAI };
const FILTERS = ['Offers', 'Rating 4.0+', 'Pure veg', 'Preorder', 'Under ₹1000 for two', 'Nearest'] as const;


export default function Home() {
  const [q, setQ] = useState('');
  const [f, setF] = useState<string[]>([]);
  const toggle = (x: string) => setF((v) => (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]));
  let list = RESTAURANTS.filter((r) => !q || (r.name + r.cuisines.join() + r.area).toLowerCase().includes(q.toLowerCase()));
  if (f.includes('Offers')) list = list.filter((r) => r.offer);
  if (f.includes('Rating 4.0+')) list = list.filter((r) => r.rating >= 4);
  if (f.includes('Pure veg')) list = list.filter((r) => r.pureVeg);
  if (f.includes('Preorder')) list = list.filter((r) => r.preorderEnabled);
  if (f.includes('Under ₹1000 for two')) list = list.filter((r) => r.costForTwo < 1000);
  if (f.includes('Nearest')) list = [...list].sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <div className="screen home" style={{ paddingBottom: 0 }}>
      <div className="home-top">
        <div className="between">
          <div style={{ minWidth: 0 }}>
            <div className="l1"><MapPin size={18} color="var(--or)" fill="var(--or)" stroke="#fff" />IIT Bombay <ChevronDown size={16} /></div>
            <div className="l2">Main Gate Rd, Powai, Mumbai 400076</div>
          </div>
          <div className="avatar"><User size={18} /></div>
        </div>
        <div className="search"><Search size={18} color="var(--ink-3)" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search restaurants, cuisines, dishes" aria-label="Search" /><span className="sep" /><Mic size={18} color="var(--or)" /></div>
        <div className="dtabs"><button>Food</button><button>Instamart</button><button className="on">Dineout</button></div>
      </div>

      <div className="ai-entry">
        <div className="row" style={{ gap: 10 }}>
          <span className="spark"><Sparkles size={16} /></span>
          <div style={{ minWidth: 0 }}><div className="t">Plan with Swiggy AI</div><div className="s">Your table, travel and food — sorted.</div></div>
        </div>
        <button className="ai-input" onClick={() => startAI()}><span>“4 of us, Italian, ₹600 each, reach by 8”</span><span className="go"><Sparkles size={14} /></span></button>
        <div className="hscroll">{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => startAI(p)}>{p}</button>)}</div>
      </div>

      <div className="sec-t">What’s on your mind?</div>
      <div className="hscroll pad-x">{CUISINE_TILES.map((c) => (
        <button key={c.label} className="cuisine" onClick={() => setQ(q === c.q ? '' : c.q)}>
          <Photo src={c.img} alt={c.label} h={64} radius={99} className={q === c.q ? 'ring' : ''} /><span>{c.label}</span>
        </button>))}
      </div>

      <div className="hscroll pad-x" style={{ margin: '14px 0 12px' }}>
        <span className="chip"><SlidersHorizontal size={13} />Filters</span>
        {FILTERS.map((x) => <button key={x} className={`chip ${f.includes(x) ? 'on' : ''}`} onClick={() => toggle(x)}>{x}</button>)}
      </div>
      <div className="between" style={{ margin: '4px 14px 12px' }}>
        <div className="b" style={{ fontSize: 16, letterSpacing: -.2 }}>{list.length} restaurants to book near you</div><Sim>Demo restaurants</Sim>
      </div>
      {list.length === 0 && <div className="cardp" style={{ margin: 14, textAlign: 'center' }}><div className="b">No restaurants match</div><div className="small muted">Try removing a filter.</div><button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => { setF([]); setQ(''); }}>Clear filters</button></div>}
      {list.map((r) => (
        <button key={r.id} className="rcard" onClick={() => act.go('detail', r.id)}>
          <RPhoto r={r} h={200}>
            <span className="fav"><Heart size={16} /></span>
            {r.offer && <div className="offerband"><div className="big">{r.offer.label.toUpperCase().replace(' ON FOOD BILL', '')}</div><div className="xs">{r.offer.label.includes('bill') ? 'on food bill' : `up to ${inr(r.offer.cap)}`}</div></div>}
          </RPhoto>
          <div className="body">
            <div className="between"><div className="name">{r.name}</div><Rating v={r.rating} /></div>
            <div className="meta">{r.cuisines.join(', ')} • {inr(r.costForTwo)} for two</div>
            <div className="meta">{r.area.split(',')[0]} • {r.distanceKm} km</div>
            <div className="tags">
              <span><CalendarCheck size={13} />Table booking</span>
              {r.preorderEnabled ? <span className="or"><ChefHat size={13} />Preorder</span> : null}
              {r.pureVeg && <span className="gr"><Veg />Pure veg</span>}
              <span><Clock size={13} />Till {r.closesAt}</span>
            </div>
          </div>
        </button>
      ))}
      <div className="xs muted" style={{ textAlign: 'center', padding: '4px 20px 10px' }}>Restaurant names are fictional. Photos are stock images that show the kind of venue, not the venue itself.</div>
      <BottomNav />
    </div>
  );
}

export function BottomNav() {
  return (
    <div className="bnav">
      <button onClick={() => act.go('home')}><HomeIcon size={20} />Home</button>
      <button className="on" onClick={() => act.go('home')}><Utensils size={20} />Dineout</button>
      <button onClick={() => startAI()}><Sparkles size={20} />Plan</button>
      <button onClick={() => act.go('live')}><Compass size={20} />My outing</button>
    </div>
  );
}

export function Detail() {
  const rid = useStore((s) => s.viewRid);
  const r = RESTAURANTS.find((x) => x.id === rid);
  useTrackMount('restaurant_selected', { restaurantId: rid, props: { via: 'browse' } }, [rid]);
  if (!r) return null;
  const top = MENUS[r.id].slice(0, 4);
  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <RPhoto r={r} h={240}><button className="back over" aria-label="Back" onClick={() => act.go('home')}><ChevronLeft size={18} /></button></RPhoto>
      <div className="cardp detail-card">
        <div className="between"><div style={{ fontSize: 21, fontWeight: 900, letterSpacing: -.4 }}>{r.name}</div><Rating v={r.rating} /></div>
        <div className="small muted">{r.cuisines.join(', ')} • {inr(r.costForTwo)} for two</div>
        <div className="small muted">{r.area} • {r.distanceKm} km from IIT Bombay</div>
        <div className="row wrap" style={{ marginTop: 8, gap: 6 }}><span className="pill gray"><Star size={11} />{r.ratingCount} ratings</span><span className="pill gray">Open till {r.closesAt}</span>{r.tags.map((t) => <span key={t} className="pill gray">{t}</span>)}</div>
      </div>
      {r.offer && <div className="offer-strip"><BadgePercent size={18} /><div><b>{r.offer.label}</b><div className="xs">Up to {inr(r.offer.cap)} • pay via Dineout • illustrative offer</div></div></div>}
      <div style={{ margin: '12px 14px 0' }}><WomenPrefCard r={r} /></div>
      <LateNightTravel r={r} />
      <div className="sec-t">Popular dishes {r.preorderEnabled ? '— preorderable' : ''}</div>
      <div className="hscroll pad-x">{top.map((m) => (
        <div key={m.id} className="dish-mini"><Photo src={DISH_PHOTO[m.name] || CPDish(m)} alt={m.name} h={86} radius={12} /><div className="xs b" style={{ marginTop: 5 }}>{m.name}</div><div className="xs muted">{inr(m.price)}</div></div>))}
      </div>
      <div className="sticky-cta row">
        <button className="btn ghost" onClick={() => startAI(`Plan dinner at ${r.name}`)}><Sparkles size={15} />Plan with AI</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => { act.draft({ restaurantId: r.id }); act.go('guests'); }}>Book a table</button>
      </div>
    </div>
  );
}
