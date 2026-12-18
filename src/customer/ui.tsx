import { ChevronLeft, Coffee, CupSoda, Drumstick, IceCreamCone, Pizza, Salad, Sandwich, Soup, Star, UtensilsCrossed, Wheat } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Restaurant } from '../types';
import { act, type Screen } from '../store';
import { RESTAURANT_PHOTO } from '../data/photos';

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

const ICONS: [RegExp, typeof Pizza][] = [[/pizza/i, Pizza], [/coffee|café|cafe/i, Coffee], [/soda|lassi|drink|bever/i, CupSoda], [/wing|chicken|tikka/i, Drumstick], [/tiramisu|brownie|dessert|ice/i, IceCreamCone], [/salad|healthy|green/i, Salad], [/sandwich|bread|naan/i, Sandwich], [/dal|risotto|soup|biryani|pasta|penne/i, Soup], [/indian|tandoor/i, Wheat]];

/** Photo with graceful fallback: a calm illustrated tile when the image is missing or can't load. */
export function Photo({ src, alt, hue = 24, h, radius, label, children, className = '' }: { src?: string; alt: string; hue?: number; h?: number | string; radius?: number; label?: string; children?: ReactNode; className?: string }) {
  const [bad, setBad] = useState(false);
  const Icon = ICONS.find(([re]) => re.test(alt + ' ' + (label ?? '')))?.[1] ?? UtensilsCrossed;
  return (
    <div className={`photo ${className}`} style={{ height: h, borderRadius: radius, ['--h' as string]: hue }}>
      {src && !bad ? <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} /> : (
        <div className="photo-fb" aria-label={`${alt} (illustration)`}><Icon size={typeof h === 'number' && h < 90 ? 26 : 38} strokeWidth={1.5} /></div>
      )}
      {children}
    </div>
  );
}

export const RPhoto = ({ r, h, children, radius }: { r: Restaurant; h?: number; children?: ReactNode; radius?: number }) => <Photo src={RESTAURANT_PHOTO[r.id]} alt={`${r.cuisines[0]} restaurant`} label={r.cuisines.join(' ')} hue={r.hue} h={h} radius={radius}>{children}</Photo>;

export const Rating = ({ v }: { v: number }) => <span className="rating"><Star size={10} fill="#fff" strokeWidth={0} />{v.toFixed(1)}</span>;
export const Veg = ({ nv }: { nv?: boolean }) => <span className={`vg ${nv ? 'nv' : ''}`} title={nv ? 'Non-vegetarian' : 'Vegetarian'} />;
export const Sim = ({ children = 'Demo data' }: { children?: ReactNode }) => <span className="sim">{children}</span>;

export function Header({ title, sub, back, right }: { title: string; sub?: ReactNode; back?: Screen; right?: ReactNode }) {
  return (
    <div className="hdr">
      {back && <button className="back" aria-label="Back" onClick={() => act.go(back)}><ChevronLeft size={18} /></button>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function RestaurantMeta({ r }: { r: Restaurant }) {
  return (
    <div className="small muted" style={{ marginTop: 3 }}>
      {r.cuisines.join(', ')}<br />{r.area.split(',')[0]} • {r.distanceKm} km • {inr(r.costForTwo)} for two
    </div>
  );
}
