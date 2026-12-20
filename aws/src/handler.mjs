/**
 * AWS Lambda REST handler for Beacon HomeSafe.
 * Handles safe-return timers, idempotent check-ins (safe / extend / sos),
 * and buddy live monitoring via DynamoDB.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const env = process.env;

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Headers': 'Content-Type,Idempotency-Key,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

const respond = (statusCode, body) => ({
  statusCode,
  headers,
  body: JSON.stringify(body),
});

function getHeader(event, name) {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(event.headers || {})) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

const VALID_ACTIONS = new Set(['safe', 'extend', 'sos']);

function sanitizeLocation(loc) {
  if (!loc || typeof loc !== 'object') return null;
  const lat = Number(loc.lat);
  const lng = Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number.isFinite(Number(loc.accuracy)) ? Math.round(Number(loc.accuracy)) : null;
  const capturedAt = typeof loc.capturedAt === 'string' ? loc.capturedAt : new Date().toISOString();
  return { lat, lng, accuracy, capturedAt };
}

async function recordEvent(beaconId, type, details = {}, idempotencyKey = '') {
  const eventItem = {
    eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    beaconId,
    type,
    details,
    idempotencyKey,
    timestamp: new Date().toISOString(),
  };
  await ddb.send(new PutCommand({ TableName: env.EVENTS_TABLE, Item: eventItem }));
  return eventItem;
}

export async function handler(event) {
  const method = event.httpMethod || 'GET';
  const resource = event.resource || event.path || '';
  if (method === 'OPTIONS') return respond(200, { ok: true });

  try {
    let body = {};
    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch {
        return respond(400, { error: 'Invalid JSON body.', code: 'INVALID_JSON' });
      }
    }
    const params = event.pathParameters || {};

    if (method === 'POST' && resource === '/beacons') {
      if (!body.beaconId || !body.travelerName || !body.buddyId || !body.dueAt) {
        return respond(400, {
          error: 'beaconId, travelerName, buddyId, and dueAt are required.',
        });
      }
      const cleanLoc = sanitizeLocation(body.location);
      const item = {
        ...body,
        location: cleanLoc || undefined,
        status: body.status || 'active',
        updatedAt: new Date().toISOString(),
      };
      if (!item.location) delete item.location;
      await ddb.send(new PutCommand({ TableName: env.BEACONS_TABLE, Item: item }));
      await recordEvent(item.beaconId, 'started', {
        tripType: item.tripType,
        dueAt: item.dueAt,
      });
      return respond(201, item);
    }

    if (method === 'GET' && resource === '/beacons/{beaconId}') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.BEACONS_TABLE, Key: { beaconId: params.beaconId } })
      );
      if (!out.Item) return respond(404, { error: 'Beacon not found.' });
      const eventsOut = await ddb.send(
        new QueryCommand({
          TableName: env.EVENTS_TABLE,
          IndexName: 'BeaconEventsIndex',
          KeyConditionExpression: 'beaconId = :b',
          ExpressionAttributeValues: { ':b': params.beaconId },
        })
      );
      return respond(200, { beacon: out.Item, events: eventsOut.Items || [] });
    }

    if (method === 'POST' && resource === '/beacons/{beaconId}/checkin') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.BEACONS_TABLE, Key: { beaconId: params.beaconId } })
      );
      if (!out.Item) return respond(404, { error: 'Beacon not found.' });

      const action = body.action;
      if (!VALID_ACTIONS.has(action)) {
        return respond(400, { error: 'action must be safe, extend, or sos.' });
      }

      const idempotencyKey = getHeader(event, 'Idempotency-Key') || body.idempotencyKey || '';
      if (idempotencyKey) {
        const existingEvents = await ddb.send(
          new QueryCommand({
            TableName: env.EVENTS_TABLE,
            IndexName: 'BeaconEventsIndex',
            KeyConditionExpression: 'beaconId = :b',
            ExpressionAttributeValues: { ':b': params.beaconId },
          })
        );
        const replay = (existingEvents.Items || []).find(
          (e) => e.idempotencyKey && e.idempotencyKey === idempotencyKey
        );
        if (replay) {
          return respond(409, {
            code: 'IDEMPOTENT_REPLAY',
            idempotentDuplicate: true,
            idempotencyKey,
          });
        }
      }

      const nowIso = new Date().toISOString();
      const updated = { ...out.Item, updatedAt: nowIso };
      const cleanLoc = sanitizeLocation(body.location);
      if (cleanLoc) {
        updated.location = cleanLoc;
      }
      if (action === 'safe') {
        updated.status = 'safe';
        updated.completedAt = nowIso;
      } else if (action === 'extend') {
        const extraMin = Number(body.extraMinutes) || 10;
        const baseMs = Math.max(Date.now(), new Date(updated.dueAt).getTime());
        updated.dueAt = new Date(baseMs + extraMin * 60 * 1000).toISOString();
        updated.status = 'active';
      } else if (action === 'sos') {
        updated.status = 'sos';
        updated.sosNote = typeof body.note === 'string' ? body.note.slice(0, 240) : 'SOS triggered';
      }

      await ddb.send(new PutCommand({ TableName: env.BEACONS_TABLE, Item: updated }));
      await recordEvent(
        params.beaconId,
        action,
        { note: body.note || '', dueAt: updated.dueAt, location: cleanLoc || null },
        idempotencyKey
      );
      return respond(200, updated);
    }

    if (method === 'POST' && resource === '/beacons/{beaconId}/location') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.BEACONS_TABLE, Key: { beaconId: params.beaconId } })
      );
      if (!out.Item) return respond(404, { error: 'Beacon not found.' });

      const cleanLoc = sanitizeLocation(body.location || body);
      if (!cleanLoc) {
        return respond(400, { error: 'Valid lat and lng coordinates are required.' });
      }

      const nowIso = new Date().toISOString();
      const updated = {
        ...out.Item,
        location: cleanLoc,
        updatedAt: nowIso,
      };
      await ddb.send(new PutCommand({ TableName: env.BEACONS_TABLE, Item: updated }));
      await recordEvent(params.beaconId, 'location_updated', { location: cleanLoc });
      return respond(200, updated);
    }

    if (method === 'GET' && resource === '/buddies/{buddyId}/beacons') {
      const q = await ddb.send(
        new QueryCommand({
          TableName: env.BEACONS_TABLE,
          IndexName: 'BuddyBeaconsIndex',
          KeyConditionExpression: 'buddyId = :b',
          ExpressionAttributeValues: { ':b': params.buddyId },
        })
      );
      const nowMs = Date.now();
      const beacons = (q.Items || [])
        .map((b) => {
          const isOverdue = b.status === 'active' && new Date(b.dueAt).getTime() < nowMs;
          return { ...b, isOverdue };
        })
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
      return respond(200, { beacons });
    }

    if (method === 'POST' && resource === '/beacons/{beaconId}/acknowledge') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.BEACONS_TABLE, Key: { beaconId: params.beaconId } })
      );
      if (!out.Item) return respond(404, { error: 'Beacon not found.' });
      if (!body.buddyName || !body.actionTaken) {
        return respond(400, { error: 'buddyName and actionTaken are required.' });
      }
      const updated = {
        ...out.Item,
        acknowledgedBy: body.buddyName,
        acknowledgedAction: body.actionTaken,
        acknowledgedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await ddb.send(new PutCommand({ TableName: env.BEACONS_TABLE, Item: updated }));
      await recordEvent(params.beaconId, 'acknowledged', {
        buddyName: body.buddyName,
        actionTaken: body.actionTaken,
      });
      return respond(200, updated);
    }

    return respond(404, { error: 'Endpoint not found.' });
  } catch (err) {
    return respond(500, { error: err?.message || 'Unexpected server error.' });
  }
}
