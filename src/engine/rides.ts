// SIMULATED fare adapter. No provider API is called. Formulas are rough, illustrative approximations
// for Powai-area evening traffic and must not be presented as live quotes.

import type { Restaurant, RideOption } from '../types';
import { CAMPUS } from '../data/seed';

interface Product { id: string; provider: string; mode: RideOption['mode']; label: string; capacity: number; base: number; perKm: number; perMin: number; speedKmh: number; pickupMin: number; conv: number }

const PRODUCTS: Product[] = [
  { id: 'rapido-auto', provider: 'Rapido', mode: 'auto', label: 'Auto', capacity: 3, base: 25, perKm: 16, perMin: 0.8, speedKmh: 17, pickupMin: 4, conv: 0.7 },
  { id: 'uber-auto', provider: 'Uber', mode: 'auto', label: 'Auto', capacity: 3, base: 30, perKm: 17, perMin: 1, speedKmh: 17, pickupMin: 5, conv: 0.72 },
  { id: 'ola-auto', provider: 'Ola', mode: 'auto', label: 'Auto', capacity: 3, base: 28, perKm: 17, perMin: 1, speedKmh: 17, pickupMin: 6, conv: 0.7 },
  { id: 'uber-go', provider: 'Uber', mode: 'cab', label: 'Go (hatchback)', capacity: 4, base: 60, perKm: 18, perMin: 1.5, speedKmh: 19, pickupMin: 6, conv: 0.9 },
  { id: 'ola-mini', provider: 'Ola', mode: 'cab', label: 'Mini', capacity: 4, base: 55, perKm: 18, perMin: 1.4, speedKmh: 19, pickupMin: 7, conv: 0.88 },
  { id: 'rapido-cab', provider: 'Rapido', mode: 'cab', label: 'Cab Economy', capacity: 4, base: 50, perKm: 17, perMin: 1.3, speedKmh: 19, pickupMin: 7, conv: 0.86 },
  { id: 'uber-xl', provider: 'Uber', mode: 'cab_xl', label: 'XL (6-seater)', capacity: 6, base: 90, perKm: 26, perMin: 2, speedKmh: 19, pickupMin: 9, conv: 0.95 },
  { id: 'rapido-bike', provider: 'Rapido', mode: 'bike', label: 'Bike taxi', capacity: 1, base: 15, perKm: 7, perMin: 0.5, speedKmh: 23, pickupMin: 3, conv: 0.4 },
  { id: 'best-bus', provider: 'BEST', mode: 'bus', label: 'Bus + walk', capacity: 99, base: 10, perKm: 0, perMin: 0, speedKmh: 11, pickupMin: 10, conv: 0.3 },
  { id: 'walk', provider: 'Walk', mode: 'walk', label: 'Walk', capacity: 99, base: 0, perKm: 0, perMin: 0, speedKmh: 4.8, pickupMin: 0, conv: 0.45 },
];

export const SURGE = 1.1; // simulated 8 PM demand multiplier

export function roadKm(r: Restaurant) { return Math.round(r.distanceKm * 1.4 * 10) / 10; }

export function rideOptions(r: Restaurant, party: number): RideOption[] {
  const km = roadKm(r);
  return PRODUCTS.map((p) => {
    const travelMin = Math.round((km / p.speedKmh) * 60) + (p.mode === 'bus' ? 6 : 0);
    const vehicles = p.mode === 'bus' || p.mode === 'walk' ? 1 : Math.ceil(party / p.capacity);
    const per = p.mode === 'bus' ? p.base * party : Math.round((p.base + p.perKm * km + p.perMin * travelMin) * (p.mode === 'walk' ? 0 : SURGE));
    const totalFare = p.mode === 'bus' ? per : per * vehicles;
    const walkOk = km <= 3;
    let feasible = true; let note = '';
    if (p.mode === 'bike') { note = party > 1 ? `Needs ${vehicles} bikes — group arrives separately` : 'Solo only'; feasible = party <= 2; }
    if (p.mode === 'walk') { feasible = walkOk; note = walkOk ? 'Free, about ' + travelMin + ' min' : 'Too far to walk comfortably'; }
    if (p.mode === 'auto' && vehicles > 1) note = `${vehicles} autos (3 seats each)`;
    if (p.mode === 'bus') note = 'Route and frequency not verified';
    const handoffUrl = p.provider === 'Uber'
      ? `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${CAMPUS.lat}&pickup[longitude]=${CAMPUS.lng}&dropoff[latitude]=${r.lat}&dropoff[longitude]=${r.lng}&dropoff[nickname]=${encodeURIComponent(r.name)}`
      : p.provider === 'Ola' ? 'https://www.olacabs.com/' : p.provider === 'Rapido' ? 'https://www.rapido.bike/' : null;
    return {
      id: p.id, provider: p.provider, mode: p.mode, label: p.label, vehicles, capacity: p.capacity,
      farePerVehicle: per, totalFare, perPerson: Math.round(totalFare / party),
      pickupMin: p.pickupMin, travelMin, convenience: Math.max(0, p.conv - (vehicles - 1) * 0.12), feasible, note, handoffUrl,
    };
  });
}

export function cheapestFeasible(r: Restaurant, party: number) {
  // Planning estimates assume an auto or cab (not walking, bus or bikes) so the group travels together at night.
  return rideOptions(r, party).filter((o) => o.feasible && (o.mode === 'auto' || o.mode === 'cab' || o.mode === 'cab_xl')).sort((a, b) => a.totalFare - b.totalFare)[0];
}

export type RideSort = 'cheapest' | 'fastest' | 'convenient';
export function sortRides(list: RideOption[], s: RideSort) {
  const l = [...list];
  if (s === 'cheapest') l.sort((a, b) => a.totalFare - b.totalFare);
  if (s === 'fastest') l.sort((a, b) => a.pickupMin + a.travelMin - (b.pickupMin + b.travelMin));
  if (s === 'convenient') l.sort((a, b) => b.convenience - a.convenience);
  return l.sort((a, b) => Number(b.feasible) - Number(a.feasible));
}
