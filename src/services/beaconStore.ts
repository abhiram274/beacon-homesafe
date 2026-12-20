export type TripType =
  | 'hostel_walk'
  | 'fog_commute'
  | 'library_night'
  | 'solo_cab'
  | 'other';

export type BeaconStatus = 'active' | 'safe' | 'sos';

export interface BeaconLocation {
  lat: number;
  lng: number;
  accuracy: number | null;
  capturedAt: string;
}

export interface BeaconTrip {
  beaconId: string;
  travelerName: string;
  travelerPhone?: string;
  buddyId: string;
  buddyName: string;
  buddyPhone?: string;
  destination?: string;
  location?: BeaconLocation;
  tripType: TripType;
  customScenario?: string;
  durationMinutes: number;
  note: string;
  status: BeaconStatus;
  createdAt: string;
  dueAt: string;
  updatedAt: string;
  completedAt?: string;
  sosNote?: string;
  acknowledgedBy?: string;
  acknowledgedAction?: string;
  acknowledgedAt?: string;
  syncStatus: 'synced' | 'awaiting_sync';
  isOverdue?: boolean;
}

export interface OfflineQueueItem {
  queueId: string;
  beaconId: string;
  endpoint: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  createdAt: string;
}

export const TRIP_TYPE_META: Record<
  TripType,
  { label: string; defaultMinutes: number; tip: string }
> = {
  hostel_walk: {
    label: 'Walk to Hostel / Home',
    defaultMinutes: 20,
    tip: 'Keep a flashlight or phone light visible in winter fog and stick to lit roads.',
  },
  fog_commute: {
    label: 'Foggy Bus / Train Commute',
    defaultMinutes: 45,
    tip: 'Winter fog delays transit—use +10m Delay instead of worrying your buddy.',
  },
  library_night: {
    label: 'Late Library / Study Session',
    defaultMinutes: 60,
    tip: 'Take a warm-water break every hour and step out before campus gates close.',
  },
  solo_cab: {
    label: 'Solo Cab / Auto Ride',
    defaultMinutes: 30,
    tip: 'Note the vehicle number in your trip note before you start.',
  },
  other: {
    label: 'Other (Custom)',
    defaultMinutes: 25,
    tip: 'Stay on well-lit routes and keep your phone charged in cold weather.',
  },
};

const STORAGE_BEACONS_KEY = 'beacon_homesafe_trips_v1';
const STORAGE_QUEUE_KEY = 'beacon_homesafe_queue_v1';

const memoryStore = new Map<string, string>();

function readStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // fallback to memoryStore
  }
  return memoryStore.get(key) ?? null;
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // fallback to memoryStore
  }
  memoryStore.set(key, value);
}

export function getApiBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
}

export function isAwsConfigured(): boolean {
  const url = getApiBaseUrl();
  return url.startsWith('https://') || url.startsWith('http://');
}

export function loadLocalBeacons(): BeaconTrip[] {
  const raw = readStorage(STORAGE_BEACONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalBeacons(beacons: BeaconTrip[]): void {
  writeStorage(STORAGE_BEACONS_KEY, JSON.stringify(beacons));
}

export function loadOfflineQueue(): OfflineQueueItem[] {
  const raw = readStorage(STORAGE_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueueItem[]): void {
  writeStorage(STORAGE_QUEUE_KEY, JSON.stringify(items));
}

export function createBeaconTrip(params: {
  travelerName: string;
  travelerPhone?: string;
  buddyName?: string;
  buddyId: string;
  buddyPhone?: string;
  destination?: string;
  location?: BeaconLocation;
  tripType: TripType;
  customScenario?: string;
  durationMinutes: number;
  note?: string;
  nowMs?: number;
}): BeaconTrip {
  const now = params.nowMs ?? Date.now();
  const mins = Math.max(1, Math.min(240, Math.round(params.durationMinutes)));
  const createdAt = new Date(now).toISOString();
  const dueAt = new Date(now + mins * 60 * 1000).toISOString();
  return {
    beaconId: `bcn_${now}_${Math.random().toString(36).slice(2, 7)}`,
    travelerName: params.travelerName.trim() || 'Traveler',
    travelerPhone: (params.travelerPhone || '').trim(),
    buddyName: (params.buddyName || '').trim() || 'Buddy',
    buddyId: (params.buddyId.trim() || 'buddy_home').toLowerCase(),
    buddyPhone: (params.buddyPhone || '').trim(),
    destination: (params.destination || '').trim().slice(0, 120),
    location: params.location,
    tripType: params.tripType,
    customScenario: (params.customScenario || '').trim().slice(0, 80),
    durationMinutes: mins,
    note: (params.note || '').trim().slice(0, 240),
    status: 'active',
    createdAt,
    dueAt,
    updatedAt: createdAt,
    syncStatus: 'awaiting_sync',
  };
}

export function computeRemainingSeconds(beacon: BeaconTrip, nowMs = Date.now()): number {
  return Math.floor((new Date(beacon.dueAt).getTime() - nowMs) / 1000);
}

export function isBeaconOverdue(beacon: BeaconTrip, nowMs = Date.now()): boolean {
  return beacon.status === 'active' && computeRemainingSeconds(beacon, nowMs) < 0;
}

export function applyCheckinAction(
  beacon: BeaconTrip,
  action: 'safe' | 'extend' | 'sos',
  options?: { extraMinutes?: number; note?: string; location?: BeaconLocation; nowMs?: number }
): BeaconTrip {
  const now = options?.nowMs ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const nextLocation = options?.location ?? beacon.location;
  if (action === 'safe') {
    return {
      ...beacon,
      location: nextLocation,
      status: 'safe',
      completedAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'awaiting_sync',
    };
  }
  if (action === 'extend') {
    const extra = options?.extraMinutes ?? 10;
    const baseMs = Math.max(now, new Date(beacon.dueAt).getTime());
    return {
      ...beacon,
      location: nextLocation,
      status: 'active',
      dueAt: new Date(baseMs + extra * 60 * 1000).toISOString(),
      updatedAt: nowIso,
      syncStatus: 'awaiting_sync',
    };
  }
  return {
    ...beacon,
    location: nextLocation,
    status: 'sos',
    sosNote: (options?.note || 'Help requested during winter trip').slice(0, 240),
    updatedAt: nowIso,
    syncStatus: 'awaiting_sync',
  };
}

export function enqueueSync(item: Omit<OfflineQueueItem, 'queueId' | 'createdAt'>): OfflineQueueItem[] {
  const current = loadOfflineQueue();
  const next: OfflineQueueItem[] = [
    ...current,
    {
      ...item,
      queueId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  saveOfflineQueue(next);
  return next;
}

export async function flushOfflineQueue(
  isOnline: boolean,
  fetchImpl: typeof fetch = fetch,
  baseUrlOverride?: string
): Promise<{ syncedCount: number; remainingCount: number }> {
  const baseUrl = (baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, '');
  const queue = loadOfflineQueue();
  if (!isOnline || !baseUrl || queue.length === 0) {
    return { syncedCount: 0, remainingCount: queue.length };
  }

  let syncedCount = 0;
  const remaining: OfflineQueueItem[] = [];
  const beacons = loadLocalBeacons();

  for (const item of queue) {
    try {
      const res = await fetchImpl(`${baseUrl}${item.endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': item.idempotencyKey,
        },
        body: JSON.stringify(item.payload),
      });

      let isReplay = false;
      if (res.status === 409) {
        const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        isReplay = Boolean(
          body && body.code === 'IDEMPOTENT_REPLAY' && body.idempotencyKey === item.idempotencyKey
        );
      }

      if (res.ok || isReplay) {
        syncedCount += 1;
        const idx = beacons.findIndex((b) => b.beaconId === item.beaconId);
        if (idx >= 0) {
          beacons[idx] = { ...beacons[idx], syncStatus: 'synced' };
        }
      } else if (res.status >= 400 && res.status < 500) {
        // Permanent client error: drop from queue so it doesn't block future syncs
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  saveLocalBeacons(beacons);
  return { syncedCount, remainingCount: remaining.length };
}

export async function fetchBuddyBeaconsFromAws(
  buddyId: string,
  fetchImpl: typeof fetch = fetch,
  baseUrlOverride?: string
): Promise<BeaconTrip[] | null> {
  const baseUrl = (baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, '');
  if (!baseUrl) return null;
  try {
    const res = await fetchImpl(`${baseUrl}/buddies/${encodeURIComponent(buddyId)}/beacons`);
    if (!res.ok) return null;
    const data = (await res.json()) as { beacons?: BeaconTrip[] };
    return Array.isArray(data.beacons)
      ? data.beacons.map((b) => ({ ...b, syncStatus: 'synced' }))
      : null;
  } catch {
    return null;
  }
}

export async function postBeaconLocationToAws(
  beaconId: string,
  location: BeaconLocation,
  fetchImpl: typeof fetch = fetch,
  baseUrlOverride?: string
): Promise<BeaconTrip | null> {
  const baseUrl = (baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, '');
  if (!baseUrl) return null;
  try {
    const res = await fetchImpl(`${baseUrl}/beacons/${encodeURIComponent(beaconId)}/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location }),
    });
    if (!res.ok) return null;
    const updated = (await res.json()) as BeaconTrip;
    return { ...updated, syncStatus: 'synced' };
  } catch {
    return null;
  }
}
