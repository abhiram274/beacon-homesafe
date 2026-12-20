import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Compass,
  Copy,
  MapPin,
  Moon,
  PhoneCall,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import {
  applyCheckinAction,
  computeRemainingSeconds,
  createBeaconTrip,
  enqueueSync,
  fetchBuddyBeaconsFromAws,
  flushOfflineQueue,
  isAwsConfigured,
  isBeaconOverdue,
  loadLocalBeacons,
  loadOfflineQueue,
  postBeaconLocationToAws,
  saveLocalBeacons,
  TRIP_TYPE_META,
  type BeaconLocation,
  type BeaconTrip,
  type TripType,
} from './services/beaconStore';

function formatCountdown(totalSeconds: number): string {
  const abs = Math.abs(totalSeconds);
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const prefix = totalSeconds < 0 ? '+' : '';
  return hrs > 0 ? `${prefix}${hrs}:${pad(mins)}:${pad(secs)}` : `${prefix}${pad(mins)}:${pad(secs)}`;
}

function getInitialBuddyFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('buddy');
  return param ? param.trim().toLowerCase() : null;
}

function requestDeviceGps(): Promise<{ location: BeaconLocation | null; error?: string }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ location: null, error: 'Location unavailable on this browser.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          location: {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
            capturedAt: new Date().toISOString(),
          },
        });
      },
      (err) => {
        const msg =
          err.code === 1
            ? 'Location permission denied.'
            : 'Location unavailable (GPS signal/timeout).';
        resolve({ location: null, error: msg });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
  });
}

export default function App() {
  const urlBuddy = getInitialBuddyFromUrl();
  const [tab, setTab] = useState<'traveler' | 'buddy'>(urlBuddy ? 'buddy' : 'traveler');
  const [darkMode, setDarkMode] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOnline = browserOnline && !simulatedOffline;

  const [beacons, setBeacons] = useState<BeaconTrip[]>(() => loadLocalBeacons());
  const [queueCount, setQueueCount] = useState<number>(() => loadOfflineQueue().length);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState('');

  // Traveler form state (placeholders only, no prefilled names)
  const [travelerName, setTravelerName] = useState('');
  const [travelerPhone, setTravelerPhone] = useState('');
  const [tripType, setTripType] = useState<TripType>('hostel_walk');
  const [customScenario, setCustomScenario] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(20);
  const [buddyId, setBuddyId] = useState('');
  const [note, setNote] = useState('');

  // Real GPS state
  const [liveGpsConsent, setLiveGpsConsent] = useState(true);
  const [gpsError, setGpsError] = useState('');
  const [startingBeacon, setStartingBeacon] = useState(false);

  // Buddy view state
  const [watchBuddyId, setWatchBuddyId] = useState(urlBuddy || '');
  const [awsBuddyBeacons, setAwsBuddyBeacons] = useState<BeaconTrip[] | null>(null);
  const [syncing, setSyncing] = useState(false);

  const awsReady = isAwsConfigured();

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const syncNow = useCallback(async () => {
    if (!isOnline || !awsReady) return;
    setSyncing(true);
    const res = await flushOfflineQueue(isOnline);
    setBeacons(loadLocalBeacons());
    setQueueCount(res.remainingCount);
    setSyncing(false);
    if (res.syncedCount > 0) {
      notify(`Synced ${res.syncedCount} update(s) to AWS DynamoDB.`);
    }
  }, [isOnline, awsReady, notify]);

  useEffect(() => {
    if (isOnline && queueCount > 0) {
      void syncNow();
    }
  }, [isOnline, queueCount, syncNow]);

  const refreshBuddyFromAws = useCallback(async () => {
    const target = watchBuddyId.trim().toLowerCase();
    if (!isOnline || !awsReady || !target) return;
    setSyncing(true);
    const remote = await fetchBuddyBeaconsFromAws(target);
    if (remote) {
      setAwsBuddyBeacons(remote);
    }
    setSyncing(false);
  }, [isOnline, awsReady, watchBuddyId]);

  useEffect(() => {
    if (tab !== 'buddy' || !isOnline || !awsReady || !watchBuddyId.trim()) return;
    void refreshBuddyFromAws();
    const poll = window.setInterval(() => {
      void refreshBuddyFromAws();
    }, 15_000);
    return () => window.clearInterval(poll);
  }, [tab, isOnline, awsReady, watchBuddyId, refreshBuddyFromAws]);

  const activeBeacon = useMemo(
    () => beacons.find((b) => b.status === 'active' || b.status === 'sos') || null,
    [beacons]
  );

  // Periodic live GPS update every 15s while beacon is active/SOS and traveler consents
  useEffect(() => {
    if (!activeBeacon || !liveGpsConsent) return;
    let cancelled = false;

    const pushGpsUpdate = async () => {
      const { location, error } = await requestDeviceGps();
      if (cancelled) return;
      if (!location) {
        if (error) setGpsError(error);
        return;
      }
      setGpsError('');
      const current = loadLocalBeacons();
      const updatedList = current.map((b) =>
        b.beaconId === activeBeacon.beaconId
          ? { ...b, location, updatedAt: new Date().toISOString() }
          : b
      );
      saveLocalBeacons(updatedList);
      setBeacons(updatedList);

      if (isOnline && awsReady) {
        const remote = await postBeaconLocationToAws(activeBeacon.beaconId, location);
        if (remote && !cancelled) {
          const syncedList = loadLocalBeacons().map((b) =>
            b.beaconId === remote.beaconId ? { ...b, ...remote, syncStatus: 'synced' as const } : b
          );
          saveLocalBeacons(syncedList);
          setBeacons(syncedList);
        }
      }
    };

    const interval = window.setInterval(() => {
      void pushGpsUpdate();
    }, 15_000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeBeacon?.beaconId, liveGpsConsent, isOnline, awsReady]);

  const handleStartBeacon = async () => {
    if (!travelerName.trim() || !buddyId.trim()) {
      notify('Please enter Your Name and a Share Code.');
      return;
    }
    if (tripType === 'other' && !customScenario.trim()) {
      notify('Please enter your custom scenario.');
      return;
    }

    setStartingBeacon(true);
    setGpsError('');
    let initialLocation: BeaconLocation | undefined = undefined;
    if (liveGpsConsent) {
      const gps = await requestDeviceGps();
      if (gps.location) {
        initialLocation = gps.location;
      } else if (gps.error) {
        setGpsError(gps.error);
      }
    }

    const trip = createBeaconTrip({
      travelerName,
      travelerPhone,
      buddyId,
      location: initialLocation,
      tripType,
      customScenario: tripType === 'other' ? customScenario : undefined,
      durationMinutes,
      note,
    });
    const nextBeacons = [trip, ...beacons];
    saveLocalBeacons(nextBeacons);
    setBeacons(nextBeacons);
    setWatchBuddyId(trip.buddyId);

    const q = enqueueSync({
      beaconId: trip.beaconId,
      endpoint: '/beacons',
      payload: trip as unknown as Record<string, unknown>,
      idempotencyKey: `bcn_start_${trip.beaconId}`,
    });
    setQueueCount(q.length);
    setNote('');
    setStartingBeacon(false);

    if (isOnline && awsReady) {
      await syncNow();
    } else {
      notify('Beacon started offline — queued for AWS sync.');
    }
  };

  const handleCheckin = async (action: 'safe' | 'extend' | 'sos') => {
    if (!activeBeacon) return;
    let freshLocation: BeaconLocation | undefined = undefined;
    if (action === 'sos' || liveGpsConsent) {
      const gps = await requestDeviceGps();
      if (gps.location) {
        freshLocation = gps.location;
        setGpsError('');
      } else if (gps.error) {
        setGpsError(gps.error);
      }
    }

    const updated = applyCheckinAction(activeBeacon, action, {
      extraMinutes: 10,
      location: freshLocation,
    });
    const nextBeacons = beacons.map((b) => (b.beaconId === updated.beaconId ? updated : b));
    saveLocalBeacons(nextBeacons);
    setBeacons(nextBeacons);

    const q = enqueueSync({
      beaconId: updated.beaconId,
      endpoint: `/beacons/${encodeURIComponent(updated.beaconId)}/checkin`,
      payload: {
        action,
        extraMinutes: 10,
        ...(freshLocation ? { location: freshLocation } : {}),
      },
      idempotencyKey: `chk_${updated.beaconId}_${action}_${Date.now()}`,
    });
    setQueueCount(q.length);

    if (action === 'safe') notify('Marked safe! Glad you reached safely.');
    if (action === 'extend') notify('Timer extended by +10 minutes.');
    if (action === 'sos') notify('SOS alert flagged with latest GPS — call 112 if in danger.');

    if (isOnline && awsReady) {
      await syncNow();
    }
  };

  const handleAcknowledge = async (beacon: BeaconTrip, actionTaken: string) => {
    const nowIso = new Date().toISOString();
    const updated: BeaconTrip = {
      ...beacon,
      acknowledgedBy: beacon.buddyName || 'Buddy',
      acknowledgedAction: actionTaken,
      acknowledgedAt: nowIso,
      updatedAt: nowIso,
    };
    const nextLocal = beacons.map((b) => (b.beaconId === beacon.beaconId ? updated : b));
    saveLocalBeacons(nextLocal);
    setBeacons(nextLocal);
    if (awsBuddyBeacons) {
      setAwsBuddyBeacons(
        awsBuddyBeacons.map((b) => (b.beaconId === beacon.beaconId ? updated : b))
      );
    }

    const q = enqueueSync({
      beaconId: beacon.beaconId,
      endpoint: `/beacons/${encodeURIComponent(beacon.beaconId)}/acknowledge`,
      payload: { buddyName: updated.acknowledgedBy, actionTaken },
      idempotencyKey: `ack_${beacon.beaconId}_${Date.now()}`,
    });
    setQueueCount(q.length);
    notify(`Logged buddy action: ${actionTaken}`);
    if (isOnline && awsReady) {
      await syncNow();
    }
  };

  const buddyList = useMemo(() => {
    const target = watchBuddyId.trim().toLowerCase();
    if (!target) return [];
    const map = new Map<string, BeaconTrip>();
    for (const b of awsBuddyBeacons || []) {
      map.set(b.beaconId, b);
    }
    for (const b of beacons) {
      if (b.buddyId.toLowerCase() === target) {
        const existing = map.get(b.beaconId);
        if (!existing || new Date(b.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
          map.set(b.beaconId, b);
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [awsBuddyBeacons, beacons, watchBuddyId]);

  const remainingSec = activeBeacon ? computeRemainingSeconds(activeBeacon, nowMs) : 0;
  const overdue = activeBeacon ? isBeaconOverdue(activeBeacon, nowMs) : false;

  // Glacier + White Frosted Glassmorphism Theme (Light & Deep Glacier Dark)
  const bgPage = darkMode
    ? 'bg-gradient-to-br from-[#061320] via-[#0B2239] to-[#081A2B] text-sky-50'
    : 'bg-gradient-to-br from-[#E6F4FE] via-[#F6FBFF] to-[#D8EEFC] text-slate-900';

  const headerBg = darkMode
    ? 'border-b border-cyan-300/20 bg-slate-900/55 backdrop-blur-xl'
    : 'border-b border-white/80 bg-white/65 backdrop-blur-xl shadow-sm';

  const glassCard = darkMode
    ? 'rounded-2xl border border-cyan-300/20 bg-slate-900/50 backdrop-blur-xl shadow-[0_8px_32px_rgba(8,145,178,0.14)]'
    : 'rounded-2xl border border-white/90 bg-white/70 backdrop-blur-xl shadow-[0_8px_32px_rgba(14,116,144,0.08)]';

  const inputCls = darkMode
    ? 'mt-1.5 w-full rounded-xl border border-cyan-300/25 bg-slate-950/60 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 backdrop-blur focus:border-cyan-400 focus:outline-none'
    : 'mt-1.5 w-full rounded-xl border border-sky-200/90 bg-white/80 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 backdrop-blur focus:border-sky-500 focus:outline-none';

  const mutedText = darkMode ? 'text-sky-200/75' : 'text-slate-600';

  return (
    <div className={`relative min-h-screen w-full overflow-x-hidden transition-colors ${bgPage}`}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className={`absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl ${
            darkMode ? 'bg-cyan-500/15' : 'bg-sky-300/35'
          }`}
        />
        <div
          className={`absolute top-1/3 -right-24 h-96 w-96 rounded-full blur-3xl ${
            darkMode ? 'bg-sky-400/10' : 'bg-cyan-200/45'
          }`}
        />
      </div>

      {/* Full-width Frosted Glass Header */}
      <header className={`sticky top-0 z-30 w-full ${headerBg}`}>
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/60 bg-gradient-to-br from-sky-500 to-cyan-600 text-white shadow-sm">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">
                Beacon{' '}
                <span className={darkMode ? 'text-cyan-300' : 'text-sky-700'}>HomeSafe</span>
              </h1>
              <p className={`text-xs ${mutedText}`}>
                Late-Night Winter Travel &amp; Student Safety Timer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`flex rounded-xl border p-1 backdrop-blur ${
                darkMode
                  ? 'border-cyan-300/20 bg-slate-950/50'
                  : 'border-sky-200/80 bg-white/60'
              }`}
            >
              <button
                type="button"
                onClick={() => setTab('traveler')}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  tab === 'traveler'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : darkMode
                      ? 'text-sky-100 hover:bg-white/10'
                      : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                My Beacon
              </button>
              <button
                type="button"
                onClick={() => setTab('buddy')}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  tab === 'buddy'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : darkMode
                      ? 'text-sky-100 hover:bg-white/10'
                      : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Buddy View
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSimulatedOffline((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold backdrop-blur transition-colors ${
                isOnline
                  ? darkMode
                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                    : 'border-emerald-300 bg-emerald-50/85 text-emerald-800'
                  : darkMode
                    ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                    : 'border-amber-300 bg-amber-50/90 text-amber-900'
              }`}
            >
              {isOnline ? (
                <>
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{syncing ? 'Syncing…' : awsReady ? 'AWS Online' : 'Local Online'}</span>
                </>
              ) : (
                <>
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Offline ({queueCount} queued)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold backdrop-blur transition-colors ${
                darkMode
                  ? 'border-cyan-300/25 bg-slate-900/60 text-cyan-200 hover:border-cyan-300/50'
                  : 'border-white/90 bg-white/75 text-sky-800 hover:bg-white'
              }`}
              title="Toggle Glacier Light / Night Glass"
            >
              {darkMode ? <Sun className="h-4 w-4 text-cyan-300" /> : <Moon className="h-4 w-4 text-sky-700" />}
              <span>{darkMode ? 'Glacier Light' : 'Night Glass'}</span>
            </button>

            <a
              href="tel:112"
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-600/90 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-500"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              112
            </a>
          </div>
        </div>
      </header>

      {toast && (
        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-4 sm:px-8">
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold backdrop-blur-xl ${
              darkMode
                ? 'border-cyan-400/30 bg-cyan-950/60 text-cyan-100'
                : 'border-white bg-white/80 text-sky-900 shadow-sm'
            }`}
          >
            {toast}
          </div>
        </div>
      )}

      {/* Full-width 12-column Glass Grid */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-8 lg:grid-cols-12">
        {/* Left Primary Column (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {tab === 'traveler' ? (
            <>
              {!activeBeacon ? (
                <section className={`${glassCard} p-6 sm:p-8`}>
                  <span
                    className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${
                      darkMode
                        ? 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200'
                        : 'border-sky-200 bg-sky-50/90 text-sky-800'
                    }`}
                  >
                    Winter Hacks · Glacier Safe-Return Timer
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                    Heading out on a foggy winter night? Start a HomeSafe Beacon.
                  </h2>
                  <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                    Set how long your walk, cab, or study session should take. Your live GPS location
                    is shared only while this beacon is active and only with your chosen buddy.
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold">Your Name</label>
                      <input
                        type="text"
                        value={travelerName}
                        onChange={(e) => setTravelerName(e.target.value)}
                        placeholder="Enter your name"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">Your Phone (Optional)</label>
                      <input
                        type="tel"
                        value={travelerPhone}
                        onChange={(e) => setTravelerPhone(e.target.value)}
                        placeholder="Your phone (for buddy to call in SOS)"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold">
                        Share Code{' '}
                        <span className={`font-normal ${mutedText}`}>
                          (Create any simple code to share with your buddy)
                        </span>
                      </label>
                      <input
                        type="text"
                        value={buddyId}
                        onChange={(e) => setBuddyId(e.target.value)}
                        placeholder="Enter a share code (e.g. rahul_night)"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <label
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs font-semibold backdrop-blur ${
                          liveGpsConsent
                            ? darkMode
                              ? 'border-cyan-400/50 bg-cyan-950/60 text-cyan-100'
                              : 'border-sky-300 bg-sky-50 text-sky-900'
                            : darkMode
                              ? 'border-cyan-300/20 bg-slate-950/50 text-sky-200'
                              : 'border-sky-200 bg-white/80 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={liveGpsConsent}
                          onChange={(e) => setLiveGpsConsent(e.target.checked)}
                          className="h-4 w-4 accent-sky-600"
                        />
                        <span>Attach device GPS coordinates (when allowed by browser)</span>
                      </label>
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className="block text-xs font-semibold">Select Scenario</label>
                    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {(Object.keys(TRIP_TYPE_META) as TripType[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setTripType(key);
                            setDurationMinutes(TRIP_TYPE_META[key].defaultMinutes);
                          }}
                          className={`rounded-xl border p-3 text-left text-xs font-semibold backdrop-blur transition-all ${
                            tripType === key
                              ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                              : darkMode
                                ? 'border-cyan-300/20 bg-slate-950/40 text-sky-100 hover:border-cyan-400/50'
                                : 'border-sky-200/80 bg-white/75 text-slate-800 hover:border-sky-400'
                          }`}
                        >
                          {TRIP_TYPE_META[key].label}
                        </button>
                      ))}
                    </div>
                    {tripType === 'other' && (
                      <input
                        type="text"
                        value={customScenario}
                        onChange={(e) => setCustomScenario(e.target.value)}
                        placeholder="Enter your scenario (e.g. Late Grocery Walk)"
                        className={`${inputCls} mt-3`}
                      />
                    )}
                  </div>

                  <div className="mt-5">
                    <label className="block text-xs font-semibold">Time Taken (Expected Duration)</label>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {[1, 15, 20, 30, 45, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDurationMinutes(m)}
                          className={`rounded-xl border px-4 py-2 text-xs font-bold backdrop-blur transition-all ${
                            durationMinutes === m
                              ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                              : darkMode
                                ? 'border-cyan-300/20 bg-slate-950/40 text-sky-100 hover:border-cyan-400/50'
                                : 'border-sky-200/80 bg-white/75 text-slate-800 hover:border-sky-400'
                          }`}
                        >
                          {m === 1 ? '1 min (Demo)' : `${m} min`}
                        </button>
                      ))}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={durationMinutes}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 1 && val <= 240) {
                              setDurationMinutes(Math.round(val));
                            }
                          }}
                          placeholder="Custom"
                          className={`w-20 rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur focus:outline-none ${
                            darkMode
                              ? 'border-cyan-300/25 bg-slate-950/60 text-white focus:border-cyan-400'
                              : 'border-sky-200/90 bg-white/80 text-slate-900 focus:border-sky-500'
                          }`}
                        />
                        <span className={`text-xs font-semibold ${mutedText}`}>min</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className="block text-xs font-semibold">Route / Cab Note (Optional)</label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Walking from Library Gate 2 to Hostel B, heavy fog"
                      className={inputCls}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={startingBeacon}
                    onClick={() => void handleStartBeacon()}
                    className="mt-6 w-full rounded-xl border border-sky-400/40 bg-gradient-to-r from-sky-600 to-cyan-600 px-6 py-4 text-sm font-bold text-white shadow-md hover:from-sky-500 hover:to-cyan-500 disabled:opacity-60 transition-all"
                  >
                    {startingBeacon
                      ? 'Requesting GPS & Starting Beacon…'
                      : `Start HomeSafe Beacon (${durationMinutes} min)`}
                  </button>
                </section>
              ) : (
                <section
                  className={`rounded-2xl border p-6 sm:p-8 backdrop-blur-xl shadow-lg ${
                    activeBeacon.status === 'sos'
                      ? darkMode
                        ? 'border-red-400/50 bg-red-950/45'
                        : 'border-red-300 bg-red-50/85'
                      : overdue
                        ? darkMode
                          ? 'border-amber-400/50 bg-amber-950/35'
                          : 'border-amber-300 bg-amber-50/85'
                        : darkMode
                          ? 'border-cyan-300/30 bg-slate-900/55'
                          : 'border-white/90 bg-white/75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${mutedText}`}>
                      {activeBeacon.travelerName} ·{' '}
                      {activeBeacon.customScenario || TRIP_TYPE_META[activeBeacon.tripType]?.label}
                    </span>
                    <span
                      className={`rounded-full px-3.5 py-1 text-xs font-bold uppercase ${
                        activeBeacon.status === 'sos'
                          ? 'bg-red-600 text-white'
                          : overdue
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-sky-600 text-white'
                      }`}
                    >
                      {activeBeacon.status === 'sos'
                        ? 'SOS Alert Active'
                        : overdue
                          ? 'Overdue — Buddy Alerted'
                          : 'Beacon Active'}
                    </span>
                  </div>

                  <div className="my-6 text-center">
                    <p className={`text-xs font-bold uppercase tracking-widest ${mutedText}`}>
                      {overdue ? 'Time Overdue' : 'Time Remaining'}
                    </p>
                    <p
                      className={`mt-2 font-mono text-6xl font-bold tracking-tight sm:text-7xl ${
                        activeBeacon.status === 'sos'
                          ? 'text-red-500'
                          : overdue
                            ? 'text-amber-500'
                            : darkMode
                              ? 'text-cyan-300'
                              : 'text-sky-700'
                      }`}
                    >
                      {formatCountdown(remainingSec)}
                    </p>
                    <p className={`mt-3 text-xs ${mutedText}`}>
                      Watched by <strong>{activeBeacon.buddyName}</strong> (Share Code:{' '}
                      <span className="font-mono font-semibold">{activeBeacon.buddyId}</span>) ·{' '}
                      {activeBeacon.syncStatus === 'synced' ? 'Synced to AWS' : 'Saved locally (awaiting sync)'}
                    </p>
                    {activeBeacon.note && (
                      <p className="mt-1 text-xs italic opacity-85">&ldquo;{activeBeacon.note}&rdquo;</p>
                    )}

                    {/* Live GPS Status */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
                      {activeBeacon.location ? (
                        <a
                          href={`https://maps.google.com/?q=${activeBeacon.location.lat},${activeBeacon.location.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold underline ${
                            darkMode
                              ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          GPS: {activeBeacon.location.lat}, {activeBeacon.location.lng}
                          {activeBeacon.location.accuracy ? ` (±${activeBeacon.location.accuracy}m)` : ''}
                        </a>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${
                            darkMode
                              ? 'border-amber-400/40 bg-amber-950/60 text-amber-200'
                              : 'border-amber-300 bg-amber-50 text-amber-900'
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          {gpsError ? 'Device GPS blocked on HTTP — using typed location' : 'Location unavailable'}
                        </span>
                      )}
                    </div>

                    {/* Prominent Share Link Box + Copy Link & WhatsApp */}
                    <div
                      className={`mx-auto mt-4 max-w-xl rounded-xl border p-3 ${
                        darkMode
                          ? 'border-cyan-300/25 bg-slate-950/50'
                          : 'border-sky-200 bg-white/85'
                      }`}
                    >
                      <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                        Share This Buddy Link
                      </p>
                      <p className="mt-1 select-all break-all font-mono text-xs font-semibold">
                        {`${window.location.origin}/?buddy=${encodeURIComponent(activeBeacon.buddyId)}`}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const shareUrl = `${window.location.origin}/?buddy=${encodeURIComponent(activeBeacon.buddyId)}`;
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard.writeText(shareUrl).catch(() => {
                                const ta = document.createElement('textarea');
                                ta.value = shareUrl;
                                document.body.appendChild(ta);
                                ta.select();
                                document.execCommand('copy');
                                document.body.removeChild(ta);
                              });
                            } else {
                              const ta = document.createElement('textarea');
                              ta.value = shareUrl;
                              document.body.appendChild(ta);
                              ta.select();
                              document.execCommand('copy');
                              document.body.removeChild(ta);
                            }
                            notify(`Copied: ${shareUrl}`);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold shadow-sm ${
                            darkMode
                              ? 'border-cyan-300/40 bg-slate-900 text-cyan-200 hover:bg-slate-800'
                              : 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                          }`}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Buddy Link
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Hi ${activeBeacon.buddyName}, I started a ${activeBeacon.durationMinutes}m Beacon HomeSafe timer${activeBeacon.destination ? ` from ${activeBeacon.destination}` : ''}. Track my live status here: ${window.location.origin}/?buddy=${encodeURIComponent(activeBeacon.buddyId)}${activeBeacon.location ? ` | GPS: https://maps.google.com/?q=${activeBeacon.location.lat},${activeBeacon.location.lng}` : ''}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Share Link on WhatsApp
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => void handleCheckin('safe')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {activeBeacon.status === 'sos' ? "I'm Safe Now (Cancel SOS)" : "I'm Home Safe"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckin('extend')}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3.5 text-sm font-bold backdrop-blur ${
                        darkMode
                          ? 'border-cyan-300/30 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                          : 'border-sky-300 bg-white/85 text-sky-800 hover:bg-white'
                      }`}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      +10 Min (Fog Delay)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckin('sos')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-400/50 bg-red-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-red-500"
                    >
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Need Help (SOS)
                    </button>
                  </div>

                  {activeBeacon.status === 'sos' && (
                    <div
                      className={`mt-5 rounded-xl border p-4 ${
                        darkMode
                          ? 'border-red-400/40 bg-red-950/60 text-red-100'
                          : 'border-red-300 bg-red-50 text-red-950'
                      }`}
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-300">
                        SOS Active — Who Receives This Alert
                      </p>
                      <p className="mt-1 text-xs leading-relaxed">
                        1. <strong>Your Buddy ({activeBeacon.buddyName}):</strong> Immediately flagged as{' '}
                        <strong>SOS Alert</strong> with your latest GPS coordinates in Buddy View (
                        <span className="font-mono">{activeBeacon.buddyId}</span>).
                        <br />
                        2. <strong>Emergency Services / Direct Contact:</strong> Use the 1-tap buttons below to call <strong>112</strong>, call your buddy, or send an SOS message with your Google Maps link.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a
                          href="tel:112"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500"
                        >
                          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                          Call 112 (Emergency)
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `SOS from ${activeBeacon.travelerName} via Beacon HomeSafe (${TRIP_TYPE_META[activeBeacon.tripType].label}).${activeBeacon.destination ? ` Location: ${activeBeacon.destination}.` : ''}${activeBeacon.location ? ` GPS: https://maps.google.com/?q=${activeBeacon.location.lat},${activeBeacon.location.lng}` : ''}${activeBeacon.note ? ` Note: ${activeBeacon.note}.` : ''} Live Buddy View: ${window.location.origin}/?buddy=${encodeURIComponent(activeBeacon.buddyId)}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          WhatsApp SOS
                        </a>
                        <a
                          href={`sms:?body=${encodeURIComponent(
                            `SOS from ${activeBeacon.travelerName} (Beacon HomeSafe).${activeBeacon.destination ? ` Location: ${activeBeacon.destination}.` : ''}${activeBeacon.location ? ` Map: https://maps.google.com/?q=${activeBeacon.location.lat},${activeBeacon.location.lng}` : ''} Track: ${window.location.origin}/?buddy=${encodeURIComponent(activeBeacon.buddyId)}`
                          )}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold ${
                            darkMode
                              ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                              : 'border-red-300 bg-white text-red-800 hover:bg-red-100'
                          }`}
                        >
                          SMS SOS
                        </a>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : (
            /* Buddy Live View */
            <section className="space-y-4">
              <div className={`${glassCard} flex flex-wrap items-end justify-between gap-4 p-5`}>
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-semibold">
                    Buddy Share Code (enter the code your traveler shared with you)
                  </label>
                  <input
                    type="text"
                    value={watchBuddyId}
                    onChange={(e) => setWatchBuddyId(e.target.value)}
                    placeholder="e.g. kavita_home"
                    className={`${inputCls} max-w-xs font-mono`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void refreshBuddyFromAws()}
                  disabled={!isOnline || !awsReady || syncing || !watchBuddyId.trim()}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-sky-500 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Refresh from AWS
                </button>
              </div>

              {buddyList.length === 0 ? (
                <div className={`${glassCard} p-10 text-center`}>
                  <p className="text-sm font-semibold">
                    {watchBuddyId.trim()
                      ? `No beacons found for "${watchBuddyId.trim()}" yet.`
                      : 'Enter a Buddy Share Code above to view live beacons.'}
                  </p>
                  <p className={`mt-1 text-xs ${mutedText}`}>
                    Or open the tracking link shared from the <strong>My Beacon</strong> tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {buddyList.map((b) => {
                    const bOverdue = isBeaconOverdue(b, nowMs) || Boolean(b.isOverdue);
                    const bRem = computeRemainingSeconds(b, nowMs);
                    return (
                      <div
                        key={b.beaconId}
                        className={`${glassCard} p-5 ${
                          b.status === 'sos'
                            ? 'ring-2 ring-red-500 border-red-400/70'
                            : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-bold">
                              {b.travelerName} ·{' '}
                              {b.customScenario || TRIP_TYPE_META[b.tripType]?.label || b.tripType}
                            </h3>
                            <p className={`text-xs ${mutedText}`}>
                              {b.travelerPhone ? `Phone: ${b.travelerPhone} · ` : ''}
                              {b.note ? `Note: "${b.note}" · ` : ''}
                              {b.syncStatus === 'synced' ? 'Synced via AWS' : 'Local / awaiting sync'}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                              b.status === 'safe'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : b.status === 'sos'
                                  ? 'bg-red-600 text-white animate-pulse'
                                  : bOverdue
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-sky-600 text-white'
                            }`}
                          >
                            {b.status === 'safe'
                              ? 'Arrived Safe'
                              : b.status === 'sos'
                                ? 'SOS ALERT'
                                : bOverdue
                                  ? `Overdue ${formatCountdown(bRem)}`
                                  : `Active (${formatCountdown(bRem)})`}
                          </span>
                        </div>

                        {/* Location Section inside the same Buddy View card */}
                        <div
                          className={`mt-4 rounded-xl border p-3.5 ${
                            b.status === 'sos'
                              ? darkMode
                                ? 'border-red-400/40 bg-red-950/35'
                                : 'border-red-200 bg-red-50/75'
                              : darkMode
                                ? 'border-cyan-300/20 bg-slate-950/45'
                                : 'border-sky-200/80 bg-white/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                              <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" aria-hidden="true" />
                              Location
                            </span>
                            <button
                              type="button"
                              onClick={() => void refreshBuddyFromAws()}
                              disabled={!isOnline || !awsReady || syncing}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                darkMode
                                  ? 'border-cyan-300/30 bg-slate-900/70 text-cyan-200 hover:bg-slate-800'
                                  : 'border-sky-200 bg-white text-sky-800 hover:bg-sky-50'
                              } disabled:opacity-50`}
                            >
                              <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                              Refresh
                            </button>
                          </div>

                          {b.location ? (
                            <div className="mt-2.5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="grid grid-cols-1 gap-x-5 gap-y-1 text-xs sm:grid-cols-3">
                                  <div>
                                    <span className={mutedText}>Coordinates: </span>
                                    <span className="font-mono font-semibold">
                                      {b.location.lat}, {b.location.lng}
                                    </span>
                                  </div>
                                  <div>
                                    <span className={mutedText}>Accuracy: </span>
                                    <span className="font-semibold">
                                      {b.location.accuracy !== null ? `±${b.location.accuracy} m` : 'Standard'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className={mutedText}>Updated: </span>
                                    <span className="font-semibold">
                                      {new Date(b.location.capturedAt).toLocaleTimeString()}
                                    </span>
                                  </div>
                                </div>
                                <a
                                  href={`https://maps.google.com/?q=${b.location.lat},${b.location.lng}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs font-semibold text-sky-600 underline hover:text-sky-500"
                                >
                                  Open full map ↗
                                </a>
                              </div>
                              <div className="overflow-hidden rounded-xl border border-sky-200/80">
                                <iframe
                                  title={`Live location map for ${b.travelerName}`}
                                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${b.location.lng - 0.004}%2C${b.location.lat - 0.004}%2C${b.location.lng + 0.004}%2C${b.location.lat + 0.004}&layer=mapnik&marker=${b.location.lat}%2C${b.location.lng}`}
                                  className="h-56 w-full border-0"
                                  loading="lazy"
                                />
                              </div>
                            </div>
                          ) : (
                            <p className={`mt-2 text-xs font-medium ${mutedText}`}>
                              Location unavailable
                            </p>
                          )}
                        </div>

                        {(b.status === 'sos' || bOverdue) && (
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sky-200/40 pt-3">
                            {b.travelerPhone && (
                              <a
                                href={`tel:${b.travelerPhone}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-500"
                              >
                                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                                Call {b.travelerName} ({b.travelerPhone})
                              </a>
                            )}
                            {!b.acknowledgedAction &&
                              ['Called Traveler', 'Sent Message', 'Contacted Hostel', 'Called 112'].map(
                                (act) => (
                                  <button
                                    key={act}
                                    type="button"
                                    onClick={() => void handleAcknowledge(b, act)}
                                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                                      darkMode
                                        ? 'border-cyan-400/40 bg-cyan-950/60 text-cyan-200 hover:bg-sky-600 hover:text-white'
                                        : 'border-sky-400/50 bg-sky-50 text-sky-900 hover:bg-sky-600 hover:text-white'
                                    }`}
                                  >
                                    {act}
                                  </button>
                                )
                              )}
                          </div>
                        )}

                        {b.acknowledgedAction && (
                          <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            ✓ Acknowledged by {b.acknowledgedBy}: {b.acknowledgedAction}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Sidebar Column (4 cols) */}
        <aside className="space-y-6 lg:col-span-4">
          <div className={`${glassCard} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-cyan-300' : 'text-sky-700'
              }`}
            >
              How It Works (3 Steps)
            </h3>
            <ol className={`mt-3 space-y-2.5 text-xs leading-relaxed ${mutedText}`}>
              <li>
                <strong>1. Set Timer &amp; Share Code:</strong> Pick your trip, enter a Share Code, and share the link with your buddy.
              </li>
              <li>
                <strong>2. Live GPS &amp; Check-In:</strong> Real GPS updates while active; tap <strong>I&apos;m Home Safe</strong> or <strong>+10m</strong> if delayed.
              </li>
              <li>
                <strong>3. SOS &amp; Overdue Alerts:</strong> Buddy View shows latest GPS coordinates, Google Maps link, and 112 escalation.
              </li>
            </ol>
          </div>

          <div className={`${glassCard} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-cyan-300' : 'text-sky-700'
              }`}
            >
              Winter Tip
            </h3>
            <p className={`mt-2 text-xs leading-relaxed ${mutedText}`}>
              {TRIP_TYPE_META[tripType].tip}
            </p>
          </div>

          <div className={`${glassCard} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-cyan-300' : 'text-sky-700'
              }`}
            >
              Recent Beacons ({beacons.length})
            </h3>
            {beacons.length === 0 ? (
              <p className={`mt-2 text-xs ${mutedText}`}>No trips recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-sky-200/40">
                {beacons.slice(0, 6).map((b) => (
                  <div key={b.beaconId} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{TRIP_TYPE_META[b.tripType]?.label}</p>
                      <p className={mutedText}>Buddy: {b.buddyName}</p>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold uppercase ${
                        b.status === 'safe'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : b.status === 'sos'
                            ? 'bg-red-500/20 text-red-600 dark:text-red-300'
                            : 'bg-sky-500/20 text-sky-700 dark:text-cyan-300'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      <footer className={`relative z-10 mx-auto w-full max-w-7xl px-4 py-6 text-center text-xs sm:px-8 ${mutedText}`}>
        <div className="inline-flex items-center gap-1.5">
          <ShieldCheck
            className={`h-4 w-4 ${darkMode ? 'text-cyan-300' : 'text-sky-700'}`}
            aria-hidden="true"
          />
          <span>Beacon HomeSafe · Winter Hacks (WeMakeDevs × AWS) · Consent-based GPS sharing</span>
        </div>
      </footer>
    </div>
  );
}
