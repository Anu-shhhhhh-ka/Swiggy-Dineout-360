// Core domain types for Dineout 360. All times are epoch milliseconds on the simulated clock.

export type Diet = 'veg' | 'nonveg' | 'jain' | 'vegan' | 'any';
export type Station = 'oven' | 'stove' | 'cold' | 'bar' | 'grill';

export interface Restaurant {
  id: string;
  name: string;
  area: string;
  cuisines: string[];
  rating: number;
  ratingCount: string;
  costForTwo: number;
  distanceKm: number;           // from IIT Bombay main gate (straight-line, approximate)
  lat: number;
  lng: number;
  hue: number;                  // placeholder photo tint
  emoji: string;
  vegFriendly: boolean;
  pureVeg: boolean;
  offer: { label: string; pct: number; cap: number } | null; // illustrative demo offer
  tags: string[];
  preorderEnabled: boolean;     // partner pilot flag (simulated)
  closesAt: string;
}

export interface Customisation {
  id: string;
  label: string;
  options: { id: string; label: string; price: number }[];
  multi?: boolean;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  desc: string;
  price: number;
  prepMin: number;
  station: Station;
  holdMin: number;              // max minutes it can wait after readiness and stay fresh
  diet: 'veg' | 'nonveg';
  allergens: string[];
  emoji: string;
  category: string;
  available: boolean;
  customisations: Customisation[];
}

export interface Slot { id: string; time: string; label: 'lunch' | 'dinner'; left: number; dealFree: boolean }

// One guest list for both modes. Ids are stable (never names). Personal budgets are NOT stored here:
// they live only on the owner's device (src/privacy/vault.ts) so the shared plan never carries them.
export interface Participant {
  id: string;
  name: string;
  isOrganiser: boolean;
  joined: boolean;
  placeholder?: boolean;        // name not known yet ("Guest 3") — organiser can rename any time
  diet: Diet;
  vote: string | null;          // restaurantId
  arrival: string;              // "20:00"
}

export interface GroupPlan {
  id: string;
  mode: 'organiser' | 'together'; // organiser: one person plans for everyone (default). together: friends may join by link.
  inviteCode: string;
  shortlist: string[];
  participants: Participant[];
  locked: boolean;
  chosenId: string | null;
  travelPref: string | null;    // ride option id used for budget estimates before a ride is chosen
}

export interface Reservation {
  id: string;
  ref: string;
  mode: 'demo' | 'live';
  restaurantId: string;
  date: string;                 // YYYY-MM-DD
  time: string;                 // HH:MM
  guests: number;
  organiser: string;
  status: 'confirmed' | 'cancelled' | 'checked_in' | 'completed' | 'no_show';
  offerLabel: string | null;
  table: string | null;
  createdAt: number;
  source: 'dineout360' | 'walk-in' | 'dineout';
}

export interface RideOption {
  id: string;
  provider: string;
  mode: 'auto' | 'cab' | 'cab_xl' | 'bike' | 'bus' | 'walk';
  label: string;
  vehicles: number;
  capacity: number;
  farePerVehicle: number;
  totalFare: number;
  perPerson: number;
  pickupMin: number;
  travelMin: number;
  convenience: number;          // 0..1 heuristic
  feasible: boolean;
  note: string;
  handoffUrl: string | null;
}

export interface Journey {
  rideId: string;
  rideLabel: string;
  provider: string;
  totalFare: number;
  pickupMin: number;
  travelMin: number;
  plannedDeparture: number;     // when the ride is requested
  startedAt: number | null;
  delayMin: number;             // injected traffic delay
  status: 'planned' | 'waiting_pickup' | 'in_transit' | 'arrived';
  arrivedAt: number | null;
  manualOnly: boolean;          // user declined live location
}

export interface CartLine {
  id: string;
  itemId: string;
  qty: number;
  choices: Record<string, string[]>;
  note: string;
  assignee: string;             // plating hint for the kitchen: participant id or 'shared' (derived from allocation at submit)
  proposedBy?: string;          // Plan Together: a friend proposed this line; the organiser approves before it goes to the kitchen
  approved?: boolean;
}

export type TicketStatus = 'submitted' | 'accepted' | 'rejected' | 'preparing' | 'ready' | 'served' | 'cancelled';
export type ItemStatus = 'queued' | 'cooking' | 'ready' | 'served' | 'unavailable';

export interface TicketItem {
  lineId: string;
  itemId: string;
  name: string;
  qty: number;
  station: Station;
  prepMin: number;              // editable by restaurant
  holdMin: number;
  mods: string;
  assignee: string;
  status: ItemStatus;
  plannedStart: number;
  startedAt: number | null;
  readyAt: number | null;
}

export interface KitchenTicket {
  id: string;
  idempotencyKey: string;       // reservation id; one ticket per reservation prevents duplicates
  reservationId: string;
  version: number;
  guests: number;
  items: TicketItem[];
  status: TicketStatus;
  submittedAt: number;
  acceptedAt: number | null;
  startedAt: number | null;
  readyAt: number | null;
  restaurantDelayMin: number;
  rejectReason: string | null;
  targetReady: number;
  feasibility: 'on_track' | 'tight' | 'cannot_meet';
  projectedReady: number;
  lastNotifiedEta: number | null;
  etaAtAcceptance: number | null;
}

export interface Alert {
  id: string;
  at: number;
  audience: 'restaurant' | 'customer' | 'both';
  restaurantId?: string;        // restaurant alerts are only visible to that partner's console
  level: 'info' | 'warn' | 'critical';
  text: string;
  ack: boolean;
}

export interface KitchenConfig {
  readyBufferMin: number;       // finish this many minutes before ETA
  notifyThresholdMin: number;   // ETA shift that triggers restaurant notification
  loadFactor: number;           // 0 = idle, 1 = slammed (scales prep time up to +40%)
  stationCapacity: Record<Station, number>;
  autoFire: boolean;            // after chef starts ticket, fire remaining items at planned time
  simulateStaff: boolean;       // demo: auto-mark items ready when cook time elapses
}

export interface Feedback { waiting: number; planning: number; affordability: number; comment: string }

export interface ChatMsg {
  id: string;
  role: 'user' | 'ai';
  text: string;
  cards?: string[];
  chips?: string[];
  actions?: { label: string; action: string; primary?: boolean }[];
  source?: 'offline' | 'llm' | 'fallback';
  steps?: string[];               // what the planner actually computed for this turn (shown, not decorative)
  budgetIds?: string[];           // participant ids considered for budget fit on cards
}

export interface Intent {
  party: number | null;
  cuisine: string | null;
  budget: number | null;
  area: string | null;
  time: string | null;
  diet: Diet | null;
  occasion: string | null;
  tightestBudget: number | null; // all-in budget of the most constrained member, if stated
  sort: 'match' | 'cheapest' | 'cheapest_all_in' | 'rating';
  vegFriendly?: boolean;
  womenPref?: boolean;           // only venues with the evidence-based "Preferred by Women" badge
  openAt?: string | null;        // must be open at this time (HH:MM, may be after midnight), simulated hours
  transportEase?: boolean;       // favour venues rated easy to get transport from
}

export interface Research {
  sampleSize: string;
  pctCoordination: string;
  pctCompareFares: string;
  typicalBudget: string;
  avgWaitMin: string;
  pctPreorderInterest: string;
  pctWillingToUse: string;
  conceptConversion: string;
  usabilityNotes: string;
  quotes: string;
  // Behavioural evidence from the hosted test (filled from /research-admin → “Send numbers to the pitch deck”)
  testers: string; started: string; completed: string; completionRate: string; bookingConversion: string; preorderAdoption: string;
  usefulnessAvg: string; feedbackN: string; topNeed: string; topValued: string; sayDo: string; funnel: string; researchStamp: string;
}
