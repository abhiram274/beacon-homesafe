import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Compass,
  Moon,
  PhoneCall,
  Plus,
  RefreshCw,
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
  saveLocalBeacons,
  TRIP_TYPE_META,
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

export default function App() {
  const [tab, setTab] = useState<'traveler' | 'buddy'>('traveler');
  const [darkMode, setDarkMode] = useState(true);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOnline = browserOnline && !simulatedOffline;

  const [beacons, setBeacons] = useState<BeaconTrip[]>(() => loadLocalBeacons());
  const [queueCount, setQueueCount] = useState<number>(() => loadOfflineQueue().length);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState('');

  // Traveler form state
  const [travelerName, setTravelerName] = useState('Aarav');
  const [tripType, setTripType] = useState<TripType>('hostel_walk');
  const [durationMinutes, setDurationMinutes] = useState<number>(20);
  const [buddyName, setBuddyName] = useState('Kavita');
  const [buddyId, setBuddyId] = useState('buddy_kavita');
  const [note, setNote] = useState('');

  // Buddy view state
  const [watchBuddyId, setWatchBuddyId] = useState('buddy_kavita');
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
    if (!isOnline || !awsReady) return;
    setSyncing(true);
    const remote = await fetchBuddyBeaconsFromAws(watchBuddyId);
    if (remote) {
      setAwsBuddyBeacons(remote);
    }
    setSyncing(false);
  }, [isOnline, awsReady, watchBuddyId]);

  useEffect(() => {
    if (tab === 'buddy' && isOnline && awsReady) {
      void refreshBuddyFromAws();
    }
  }, [tab, isOnline, awsReady, refreshBuddyFromAws]);

  const activeBeacon = useMemo(
    () => beacons.find((b) => b.status === 'active' || b.status === 'sos') || null,
    [beacons]
  );

  const handleStartBeacon = async () => {
    const trip = createBeaconTrip({
      travelerName,
      buddyName,
      buddyId,
      tripType,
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

    if (isOnline && awsReady) {
      await syncNow();
    } else {
      notify('Beacon started offline — queued for AWS sync.');
    }
  };

  const handleCheckin = async (action: 'safe' | 'extend' | 'sos') => {
    if (!activeBeacon) return;
    const updated = applyCheckinAction(activeBeacon, action, { extraMinutes: 10 });
    const nextBeacons = beacons.map((b) => (b.beaconId === updated.beaconId ? updated : b));
    saveLocalBeacons(nextBeacons);
    setBeacons(nextBeacons);

    const q = enqueueSync({
      beaconId: updated.beaconId,
      endpoint: `/beacons/${encodeURIComponent(updated.beaconId)}/checkin`,
      payload: { action, extraMinutes: 10 },
      idempotencyKey: `chk_${updated.beaconId}_${action}_${Date.now()}`,
    });
    setQueueCount(q.length);

    if (action === 'safe') notify('Marked safe! Glad you reached safely.');
    if (action === 'extend') notify('Timer extended by +10 minutes.');
    if (action === 'sos') notify('SOS alert flagged — call 112 if in immediate danger.');

    if (isOnline && awsReady) {
      await syncNow();
    }
  };

  const handleAcknowledge = async (beacon: BeaconTrip, actionTaken: string) => {
    const nowIso = new Date().toISOString();
    const updated: BeaconTrip = {
      ...beacon,
      acknowledgedBy: buddyName || 'Buddy',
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
      payload: { buddyName: buddyName || 'Buddy', actionTaken },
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

  // Midnight Indigo + Warm Amber theme (Light & Dark)
  const bgPage = darkMode ? 'bg-[#090D16] text-slate-100' : 'bg-[#F4F7FB] text-slate-900';
  const headerBg = darkMode
    ? 'border-slate-800 bg-[#0F172A]/95'
    : 'border-slate-200 bg-white/95';
  const cardCls = darkMode
    ? 'rounded-2xl border-2 border-slate-800 bg-[#0F172A] shadow-sm'
    : 'rounded-2xl border-2 border-slate-200 bg-white shadow-sm';
  const inputCls = darkMode
    ? 'mt-1.5 w-full rounded-xl border-2 border-slate-700 bg-[#090D16] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none'
    : 'mt-1.5 w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className={`min-h-screen w-full transition-colors ${bgPage}`}>
      {/* Full-width Header */}
      <header className={`sticky top-0 z-30 w-full border-b-2 backdrop-blur ${headerBg}`}>
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-400/40 bg-indigo-600 text-amber-300">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">
                Beacon <span className={darkMode ? 'text-amber-400' : 'text-indigo-600'}>HomeSafe</span>
              </h1>
              <p className={`text-xs ${mutedText}`}>
                Late-Night Winter Travel &amp; Student Safety Timer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`flex rounded-xl border-2 p-1 ${
                darkMode ? 'border-slate-700 bg-[#090D16]' : 'border-slate-200 bg-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setTab('traveler')}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  tab === 'traveler'
                    ? 'bg-indigo-600 text-white'
                    : darkMode
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-700 hover:bg-white'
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
                    ? 'bg-indigo-600 text-white'
                    : darkMode
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Buddy View
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSimulatedOffline((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-semibold transition-colors ${
                isOnline
                  ? darkMode
                    ? 'border-emerald-700 bg-emerald-950/50 text-emerald-300'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : darkMode
                    ? 'border-amber-600 bg-amber-950/50 text-amber-300'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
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
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-semibold transition-colors ${
                darkMode
                  ? 'border-slate-700 bg-[#090D16] text-slate-200 hover:border-indigo-400'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-500'
              }`}
              title="Toggle Light / Dark theme"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-600" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>

            <a
              href="tel:112"
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-red-500 bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              112
            </a>
          </div>
        </div>
      </header>

      {toast && (
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-8">
          <div
            className={`rounded-xl border-2 px-4 py-2.5 text-xs font-semibold ${
              darkMode
                ? 'border-indigo-500/60 bg-indigo-950/60 text-indigo-200'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900'
            }`}
          >
            {toast}
          </div>
        </div>
      )}

      {/* Full-width 12-column responsive grid */}
      <main className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-8 lg:grid-cols-12">
        {/* Left Primary Column (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {tab === 'traveler' ? (
            <>
              {!activeBeacon ? (
                <section className={`${cardCls} p-6 sm:p-8`}>
                  <span
                    className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${
                      darkMode
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    Winter Hacks · Safe-Return Timer
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                    Heading out on a foggy winter night? Start a HomeSafe Beacon.
                  </h2>
                  <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                    Set how long your walk, cab, or study session should take. Tap{' '}
                    <strong>&ldquo;I&apos;m Home Safe&rdquo;</strong> when you arrive—or your buddy is
                    alerted if you&apos;re overdue. Works offline and syncs to AWS.
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold">Your Name</label>
                      <input
                        type="text"
                        value={travelerName}
                        onChange={(e) => setTravelerName(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">Buddy Name</label>
                      <input
                        type="text"
                        value={buddyName}
                        onChange={(e) => setBuddyName(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">Buddy Code</label>
                      <input
                        type="text"
                        value={buddyId}
                        onChange={(e) => setBuddyId(e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className="block text-xs font-semibold">Select Scenario</label>
                    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {(Object.keys(TRIP_TYPE_META) as TripType[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setTripType(key);
                            setDurationMinutes(TRIP_TYPE_META[key].defaultMinutes);
                          }}
                          className={`rounded-xl border-2 p-3 text-left text-xs font-semibold transition-colors ${
                            tripType === key
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : darkMode
                                ? 'border-slate-700 bg-[#090D16] text-slate-200 hover:border-indigo-400'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-400'
                          }`}
                        >
                          {TRIP_TYPE_META[key].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className="block text-xs font-semibold">Return Timer</label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[1, 15, 20, 30, 45, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDurationMinutes(m)}
                          className={`rounded-xl border-2 px-4 py-2 text-xs font-bold transition-colors ${
                            durationMinutes === m
                              ? 'border-amber-400 bg-amber-400 text-slate-950'
                              : darkMode
                                ? 'border-slate-700 bg-[#090D16] text-slate-200 hover:border-indigo-400'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-400'
                          }`}
                        >
                          {m === 1 ? '1 min (Demo)' : `${m} min`}
                        </button>
                      ))}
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
                    onClick={() => void handleStartBeacon()}
                    className="mt-6 w-full rounded-xl border-2 border-indigo-500 bg-indigo-600 px-6 py-4 text-sm font-bold text-white hover:bg-indigo-500 transition-colors"
                  >
                    Start HomeSafe Beacon ({durationMinutes} min)
                  </button>
                </section>
              ) : (
                <section
                  className={`rounded-2xl border-2 p-6 sm:p-8 ${
                    activeBeacon.status === 'sos'
                      ? darkMode
                        ? 'border-red-500 bg-red-950/40'
                        : 'border-red-400 bg-red-50'
                      : overdue
                        ? darkMode
                          ? 'border-amber-500 bg-amber-950/30'
                          : 'border-amber-400 bg-amber-50'
                        : darkMode
                          ? 'border-indigo-500 bg-[#0F172A]'
                          : 'border-indigo-300 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${mutedText}`}>
                      {activeBeacon.travelerName} · {TRIP_TYPE_META[activeBeacon.tripType].label}
                    </span>
                    <span
                      className={`rounded-full px-3.5 py-1 text-xs font-bold uppercase ${
                        activeBeacon.status === 'sos'
                          ? 'bg-red-600 text-white'
                          : overdue
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {activeBeacon.status === 'sos'
                        ? 'SOS Alert Active'
                        : overdue
                          ? 'Overdue — Buddy Alerted'
                          : 'Beacon Active'}
                    </span>
                  </div>

                  <div className="my-8 text-center">
                    <p className={`text-xs font-bold uppercase tracking-widest ${mutedText}`}>
                      {overdue ? 'Time Overdue' : 'Time Remaining'}
                    </p>
                    <p
                      className={`mt-2 font-mono text-6xl font-bold tracking-tight sm:text-7xl ${
                        activeBeacon.status === 'sos'
                          ? 'text-red-500'
                          : overdue
                            ? 'text-amber-400'
                            : darkMode
                              ? 'text-amber-300'
                              : 'text-indigo-600'
                      }`}
                    >
                      {formatCountdown(remainingSec)}
                    </p>
                    <p className={`mt-3 text-xs ${mutedText}`}>
                      Watched by <strong>{activeBeacon.buddyName}</strong> (Code:{' '}
                      <span className="font-mono font-semibold">{activeBeacon.buddyId}</span>) ·{' '}
                      {activeBeacon.syncStatus === 'synced' ? 'Synced to AWS' : 'Saved locally (awaiting sync)'}
                    </p>
                    {activeBeacon.note && (
                      <p className="mt-2 text-xs italic opacity-85">&ldquo;{activeBeacon.note}&rdquo;</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => void handleCheckin('safe')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-emerald-600 bg-emerald-500 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      I&apos;m Home Safe
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckin('extend')}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3.5 text-sm font-bold ${
                        darkMode
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                          : 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      +10 Min (Fog Delay)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckin('sos')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-red-700 bg-red-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-red-500"
                    >
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Need Help (SOS)
                    </button>
                  </div>
                </section>
              )}
            </>
          ) : (
            /* Buddy Live View */
            <section className="space-y-4">
              <div className={`${cardCls} flex flex-wrap items-end justify-between gap-4 p-5`}>
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-semibold">
                    Buddy Code (matches Traveler&apos;s Buddy Code)
                  </label>
                  <input
                    type="text"
                    value={watchBuddyId}
                    onChange={(e) => setWatchBuddyId(e.target.value)}
                    className={`${inputCls} max-w-xs font-mono`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void refreshBuddyFromAws()}
                  disabled={!isOnline || !awsReady || syncing}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-indigo-500 bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Refresh from AWS
                </button>
              </div>

              {buddyList.length === 0 ? (
                <div className={`${cardCls} p-10 text-center`}>
                  <p className="text-sm font-semibold">
                    No beacons found for <span className="font-mono text-amber-400">{watchBuddyId}</span> yet.
                  </p>
                  <p className={`mt-1 text-xs ${mutedText}`}>
                    Start a beacon in the <strong>My Beacon</strong> tab to see it appear live here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {buddyList.map((b) => {
                    const bOverdue = isBeaconOverdue(b, nowMs) || Boolean(b.isOverdue);
                    const bRem = computeRemainingSeconds(b, nowMs);
                    return (
                      <div key={b.beaconId} className={`${cardCls} p-5`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-bold">
                              {b.travelerName} · {TRIP_TYPE_META[b.tripType]?.label || b.tripType}
                            </h3>
                            <p className={`text-xs ${mutedText}`}>
                              {b.note ? `Note: "${b.note}" · ` : ''}
                              {b.syncStatus === 'synced' ? 'Synced via AWS' : 'Local / awaiting sync'}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                              b.status === 'safe'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : b.status === 'sos'
                                  ? 'bg-red-600 text-white'
                                  : bOverdue
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-indigo-600 text-white'
                            }`}
                          >
                            {b.status === 'safe'
                              ? 'Arrived Safe'
                              : b.status === 'sos'
                                ? 'SOS Alert'
                                : bOverdue
                                  ? `Overdue ${formatCountdown(bRem)}`
                                  : `Active (${formatCountdown(bRem)})`}
                          </span>
                        </div>

                        {(b.status === 'sos' || bOverdue) && !b.acknowledgedAction && (
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-700/40 pt-3">
                            {['Called Traveler', 'Sent Message', 'Contacted Hostel', 'Called 112'].map(
                              (act) => (
                                <button
                                  key={act}
                                  type="button"
                                  onClick={() => void handleAcknowledge(b, act)}
                                  className="rounded-lg border-2 border-amber-400 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400 hover:text-slate-950"
                                >
                                  {act}
                                </button>
                              )
                            )}
                          </div>
                        )}

                        {b.acknowledgedAction && (
                          <p className="mt-3 text-xs font-semibold text-emerald-400">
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
          <div className={`${cardCls} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-amber-400' : 'text-indigo-600'
              }`}
            >
              How It Works (3 Steps)
            </h3>
            <ol className={`mt-3 space-y-2.5 text-xs leading-relaxed ${mutedText}`}>
              <li>
                <strong>1. Set Timer:</strong> Pick your winter walk, cab, or late study session &amp; share your Buddy Code.
              </li>
              <li>
                <strong>2. Tap &ldquo;I&apos;m Home Safe&rdquo;:</strong> Ends the timer cleanly, or tap <strong>+10m</strong> if fog delays you.
              </li>
              <li>
                <strong>3. Automatic Buddy Alert:</strong> If the timer expires, Buddy View flags <strong>Overdue</strong>—even if you went offline.
              </li>
            </ol>
          </div>

          <div className={`${cardCls} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-amber-400' : 'text-indigo-600'
              }`}
            >
              Winter Tip
            </h3>
            <p className={`mt-2 text-xs leading-relaxed ${mutedText}`}>
              {TRIP_TYPE_META[tripType].tip}
            </p>
          </div>

          <div className={`${cardCls} p-5`}>
            <h3
              className={`font-display text-sm font-bold uppercase tracking-wider ${
                darkMode ? 'text-amber-400' : 'text-indigo-600'
              }`}
            >
              Recent Beacons ({beacons.length})
            </h3>
            {beacons.length === 0 ? (
              <p className={`mt-2 text-xs ${mutedText}`}>No trips recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-700/30">
                {beacons.slice(0, 6).map((b) => (
                  <div key={b.beaconId} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{TRIP_TYPE_META[b.tripType]?.label}</p>
                      <p className={mutedText}>Buddy: {b.buddyName}</p>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold uppercase ${
                        b.status === 'safe'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : b.status === 'sos'
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-indigo-500/20 text-indigo-400'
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

      <footer className={`mx-auto w-full max-w-7xl px-4 py-6 text-center text-xs sm:px-8 ${mutedText}`}>
        <div className="inline-flex items-center gap-1.5">
          <ShieldCheck
            className={`h-4 w-4 ${darkMode ? 'text-amber-400' : 'text-indigo-600'}`}
            aria-hidden="true"
          />
          <span>Beacon HomeSafe · Winter Hacks (WeMakeDevs × AWS) · Privacy-first, zero GPS tracking</span>
        </div>
      </footer>
    </div>
  );
}
