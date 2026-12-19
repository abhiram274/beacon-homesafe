import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCheckinAction,
  computeRemainingSeconds,
  createBeaconTrip,
  enqueueSync,
  flushOfflineQueue,
  isBeaconOverdue,
  loadLocalBeacons,
  loadOfflineQueue,
  saveLocalBeacons,
  saveOfflineQueue,
} from '../src/services/beaconStore.ts';

test('createBeaconTrip initializes active beacon with exact dueAt', () => {
  const now = Date.UTC(2026, 11, 20, 1, 0, 0);
  const trip = createBeaconTrip({
    travelerName: 'Aarav',
    buddyName: 'Kavita',
    buddyId: 'buddy_kavita',
    tripType: 'hostel_walk',
    durationMinutes: 20,
    note: 'Main gate road',
    nowMs: now,
  });

  assert.equal(trip.status, 'active');
  assert.equal(trip.durationMinutes, 20);
  assert.equal(computeRemainingSeconds(trip, now), 1200);
  assert.equal(isBeaconOverdue(trip, now + 1000), false);
  assert.equal(isBeaconOverdue(trip, now + 21 * 60 * 1000), true);
});

test('applyCheckinAction handles extend, safe, and sos transitions', () => {
  const now = Date.UTC(2026, 11, 20, 1, 0, 0);
  const trip = createBeaconTrip({
    travelerName: 'Aarav',
    buddyName: 'Kavita',
    buddyId: 'buddy_kavita',
    tripType: 'fog_commute',
    durationMinutes: 15,
    nowMs: now,
  });

  const extended = applyCheckinAction(trip, 'extend', { extraMinutes: 10, nowMs: now + 60_000 });
  assert.equal(extended.status, 'active');
  assert.equal(computeRemainingSeconds(extended, now), 25 * 60);

  const sos = applyCheckinAction(extended, 'sos', { note: 'Foggy breakdown', nowMs: now + 120_000 });
  assert.equal(sos.status, 'sos');
  assert.equal(sos.sosNote, 'Foggy breakdown');

  const safe = applyCheckinAction(extended, 'safe', { nowMs: now + 180_000 });
  assert.equal(safe.status, 'safe');
  assert.ok(safe.completedAt);
});

test('flushOfflineQueue syncs queued beacon and treats matching 409 IDEMPOTENT_REPLAY as synced', async () => {
  saveOfflineQueue([]);
  const trip = createBeaconTrip({
    travelerName: 'Aarav',
    buddyName: 'Kavita',
    buddyId: 'buddy_kavita',
    tripType: 'solo_cab',
    durationMinutes: 30,
  });
  saveLocalBeacons([trip]);
  enqueueSync({
    beaconId: trip.beaconId,
    endpoint: '/beacons',
    payload: trip,
    idempotencyKey: 'key_replay_1',
  });

  assert.equal(loadOfflineQueue().length, 1);

  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        code: 'IDEMPOTENT_REPLAY',
        idempotentDuplicate: true,
        idempotencyKey: 'key_replay_1',
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );

  const res = await flushOfflineQueue(true, mockFetch, 'https://example.execute-api.ap-south-1.amazonaws.com/prod');
  assert.equal(res.syncedCount, 1);
  assert.equal(res.remainingCount, 0);
  assert.equal(loadOfflineQueue().length, 0);
  assert.equal(loadLocalBeacons()[0].syncStatus, 'synced');
});
