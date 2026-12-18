import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const STATE_KEY = 'robot_v2:state';
const CONTROL_KEY = 'robot_v2:control';
const CONTROL_SEQ_KEY = 'robot_v2:control_seq';
const ACTIONS_KEY = 'robot_v2:actions';
const MODES = new Set(['idle', 'wander', 'follow', 'line', 'animal', 'neural']);
const SET_CONTROL_IF_NEWER = "local current=redis.call('GET',KEYS[1]); if current and tonumber(current)>=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[1],'EX','86400'); redis.call('SET',KEYS[2],ARGV[2],'EX','2'); return 1";

function configured() {
  return Boolean(process.env.ROBOT_RELAY_TOKEN && process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function authorized(request: Request) {
  const expected = process.env.ROBOT_RELAY_TOKEN;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!expected || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

async function redis(...command: string[]) {
  const response = await fetch(process.env.UPSTASH_REDIS_REST_URL!, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error('Redis request failed');
  return result.result;
}

async function setControl(message: Record<string, unknown>, sequence: number, at: number) {
  return redis('EVAL', SET_CONTROL_IF_NEWER, '2', CONTROL_SEQ_KEY, CONTROL_KEY, String(sequence), JSON.stringify({ message, at, sequence }));
}

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request) {
  if (!configured()) return json({ error: 'relay_not_configured' }, 503);
  if (!authorized(request)) return json({ error: 'unauthorized' }, 401);

  const kind = new URL(request.url).searchParams.get('kind');
  try {
    if (kind === 'state') {
      const state = await redis('GET', STATE_KEY);
      return json(state ? JSON.parse(state) : null);
    }
    if (kind === 'poll') {
      const controlRaw = await redis('GET', CONTROL_KEY);
      const control = controlRaw ? JSON.parse(controlRaw) : null;
      if (control) control.age_ms = Date.now() - control.at;
      const actions = [];
      for (let index = 0; index < 8; index += 1) {
        const actionRaw = await redis('RPOP', ACTIONS_KEY);
        if (!actionRaw) break;
        const action = JSON.parse(actionRaw);
        if (Date.now() - action.at < 15000) actions.push(action.message);
      }
      return json({ control, actions });
    }
    return json({ error: 'invalid_kind' }, 400);
  } catch {
    return json({ error: 'relay_unavailable' }, 503);
  }
}

export async function POST(request: Request) {
  if (!configured()) return json({ error: 'relay_not_configured' }, 503);
  if (!authorized(request)) return json({ error: 'unauthorized' }, 401);

  try {
    const body = await request.json();
    const now = Date.now();
    if (body.kind === 'state' && body.state && typeof body.state === 'object') {
      await redis('SET', STATE_KEY, JSON.stringify({ ...body.state, relay_t: now }), 'EX', '5');
      return json({ ok: true });
    }

    const message = body.message;
    if (!message || typeof message.type !== 'string') return json({ error: 'invalid_message' }, 400);
    if (body.kind === 'command' && message.type === 'cmd') {
      const vector = ['fwd', 'strafe', 'rot'].map((key) => Number(message[key] ?? 0));
      const sequence = Number(body.sequence);
      if (!vector.every(Number.isFinite) || !Number.isSafeInteger(sequence) || sequence < 1) return json({ error: 'invalid_vector' }, 400);
      const cmd = Object.fromEntries(['fwd', 'strafe', 'rot'].map((key, index) => [key, Math.max(-100, Math.min(100, vector[index]))]));
      await setControl({ type: 'cmd', ...cmd }, sequence, now);
      return json({ ok: true });
    }

    if (body.kind !== 'action') return json({ error: 'invalid_kind' }, 400);
    if (message.type === 'mode' && !MODES.has(message.mode)) return json({ error: 'invalid_mode' }, 400);
    if (!['stop', 'mode', 'text', 'scan', 'calibrate'].includes(message.type)) return json({ error: 'invalid_action' }, 400);
    if (message.type === 'text') message.text = String(message.text ?? '').slice(0, 500);
    if (message.type === 'stop') {
      const sequence = Number(body.sequence);
      if (!Number.isSafeInteger(sequence) || sequence < 1) return json({ error: 'invalid_sequence' }, 400);
      await setControl({ type: 'cmd', fwd: 0, strafe: 0, rot: 0 }, sequence, now);
    }
    await redis('LPUSH', ACTIONS_KEY, JSON.stringify({ message, at: now }));
    await redis('LTRIM', ACTIONS_KEY, '0', '49');
    return json({ ok: true });
  } catch {
    return json({ error: 'relay_unavailable' }, 503);
  }
}