import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const SESSION_COOKIE_NAME = 'cadence_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const DATA_DIR = path.resolve(__dirname, '.data');
const ACCOUNTS_FILE = path.resolve(DATA_DIR, 'cadence-accounts.json');
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session-secret');

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.CADENCE_SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

interface StoredUserRecord {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  state: Record<string, unknown> | null;
}

interface AccountsStore {
  users: Record<string, StoredUserRecord>;
}

function readAccountsStore(): AccountsStore {
  try {
    if (!fs.existsSync(ACCOUNTS_FILE)) {
      return { users: {} };
    }
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AccountsStore>;
    if (parsed && typeof parsed.users === 'object' && parsed.users) {
      return { users: parsed.users };
    }
  } catch (err) {
    console.error('Failed to read accounts store:', err);
  }
  return { users: {} };
}

function writeAccountsStore(store: AccountsStore) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${ACCOUNTS_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, ACCOUNTS_FILE);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signSessionToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { uid: string } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      out[key] = decodeURIComponent(val);
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAuthenticatedUser(req: Request): StoredUserRecord | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  const verified = verifySessionToken(token);
  if (!verified) return null;
  const store = readAccountsStore();
  return store.users[verified.uid] ?? null;
}

function passesCsrfCheck(req: Request): boolean {
  if (req.get('x-requested-with') === 'CadenceApp') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function sanitizeSyncState(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const allowedKeys = [
    'exercises',
    'sessions',
    'notes',
    'weekdaySchedule',
    'dayActivityLogs',
    'settings',
    'coachMessages',
  ];
  const sanitized: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (key in obj) {
      sanitized[key] = obj[key];
    }
  }
  sanitized.updatedAt = new Date().toISOString();
  return sanitized;
}

function toPublicUser(u: StoredUserRecord) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt,
  };
}

const VALID_SPLITS = ['Push', 'Pull', 'Skills', 'Legs & Core'] as const;
type SplitType = (typeof VALID_SPLITS)[number];
type DayFocusType =
  | 'Push'
  | 'Pull'
  | 'Skills'
  | 'Legs & Core'
  | 'Full Body'
  | 'Cardio'
  | 'Sports'
  | 'Rest';

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function normalizeSplit(value: unknown): SplitType {
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (lower === 'push') return 'Push';
    if (lower === 'pull') return 'Pull';
    if (lower === 'skills' || lower === 'skill') return 'Skills';
    if (lower.includes('leg') || lower.includes('core')) return 'Legs & Core';
  }
  return 'Skills';
}

function normalizeDayFocus(value: unknown): DayFocusType {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'push') return 'Push';
    if (lower === 'pull') return 'Pull';
    if (lower === 'skills' || lower === 'skill') return 'Skills';
    if (lower.includes('leg') || lower.includes('core')) return 'Legs & Core';
    if (lower.includes('full')) return 'Full Body';
    if (lower.includes('cardio') || lower.includes('run') || lower.includes('conditioning')) {
      return 'Cardio';
    }
    if (lower.includes('sport') || lower.includes('football') || lower.includes('basketball') || lower.includes('climb')) {
      return 'Sports';
    }
    if (lower.includes('rest') || lower.includes('recovery')) return 'Rest';
  }
  return 'Full Body';
}

function normalizeWeekdayNumber(value: unknown): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6) {
    return value as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^[0-6]$/.test(trimmed)) {
      return Number(trimmed) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
    }
    const lower = trimmed.toLowerCase();
    const idx = WEEKDAY_NAMES.findIndex(
      (name) => name.toLowerCase() === lower || name.slice(0, 3).toLowerCase() === lower.slice(0, 3)
    );
    if (idx >= 0) return idx as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  }
  return new Date().getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

const coachTools: FunctionDeclaration[] = [
  {
    name: 'add_exercise',
    description: 'Add a new calisthenics movement or isometric skill hold to the user’s workout list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Movement or skill name, e.g. Strict Muscle-Up' },
        split: {
          type: Type.STRING,
          description: 'Focus split: Push, Pull, Skills, or Legs & Core',
        },
        progression: {
          type: Type.STRING,
          description: 'Progression or setup, e.g. Bodyweight, Adv. Tuck, Rings, Parallettes',
        },
        sets: { type: Type.INTEGER, description: 'Number of sets (1 to 8)' },
        targetType: { type: Type.STRING, description: 'Either "reps" or "hold"' },
        targetValue: {
          type: Type.INTEGER,
          description: 'Target reps per set or hold duration in seconds',
        },
        addedWeight: {
          type: Type.NUMBER,
          description: 'Optional added weight (0 for bodyweight)',
        },
      },
      required: ['name', 'split', 'sets', 'targetType', 'targetValue'],
    },
  },
  {
    name: 'update_exercise',
    description: 'Modify an existing calisthenics movement (sets, reps/hold seconds, progression, split, or added weight).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Exact exercise ID from context if available' },
        matchName: { type: Type.STRING, description: 'Exercise name to match if ID is omitted' },
        name: { type: Type.STRING },
        split: { type: Type.STRING, description: 'Push, Pull, Skills, or Legs & Core' },
        progression: { type: Type.STRING },
        sets: { type: Type.INTEGER },
        targetType: { type: Type.STRING, description: 'reps or hold' },
        targetValue: { type: Type.INTEGER },
        addedWeight: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'remove_exercise',
    description: 'Remove a movement from the user’s workout list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchName: { type: Type.STRING },
      },
    },
  },
  {
    name: 'replace_workout_plan',
    description: 'Replace the entire workout list with a newly designed calisthenics routine.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        exercises: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              split: { type: Type.STRING, description: 'Push, Pull, Skills, or Legs & Core' },
              progression: { type: Type.STRING },
              sets: { type: Type.INTEGER },
              targetType: { type: Type.STRING, description: 'reps or hold' },
              targetValue: { type: Type.INTEGER },
              addedWeight: { type: Type.NUMBER },
            },
            required: ['name', 'split', 'sets', 'targetType', 'targetValue'],
          },
        },
      },
      required: ['exercises'],
    },
  },
  {
    name: 'configure_timer',
    description:
      'Set, start, or update the Rest or Isometric Hold timer (and optionally save the default rest duration).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: { type: Type.STRING, description: 'Either "Rest" or "Hold"' },
        seconds: { type: Type.INTEGER, description: 'Countdown duration in seconds (5 to 1800)' },
        label: { type: Type.STRING, description: 'Timer label, e.g. Front Lever Hold or Set Rest' },
        autoStart: {
          type: Type.BOOLEAN,
          description: 'True to start counting down immediately, false to just load preset',
        },
        saveAsDefaultRest: {
          type: Type.BOOLEAN,
          description: 'If mode is Rest, also save seconds as the user’s default rest duration (30-300s)',
        },
      },
      required: ['mode', 'seconds', 'label'],
    },
  },
  {
    name: 'add_skill_cue',
    description: 'Add a new technique cue or progression note to the Skills journal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Short cue title' },
        body: { type: Type.STRING, description: 'Actionable form cue or progression note' },
        split: { type: Type.STRING, description: 'Push, Pull, Skills, or Legs & Core' },
        pinned: { type: Type.BOOLEAN, description: 'Pin cue to the top of the Skills list' },
      },
      required: ['title', 'body', 'split'],
    },
  },
  {
    name: 'update_skill_cue',
    description: 'Edit or pin/unpin an existing skill cue in the Skills journal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
        title: { type: Type.STRING },
        body: { type: Type.STRING },
        split: { type: Type.STRING },
        pinned: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'remove_skill_cue',
    description: 'Remove a skill cue from the Skills journal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
      },
    },
  },
  {
    name: 'level_up_exercise',
    description: 'Advance or step back an exercise on its progression ladder in the Level Up section.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchName: { type: Type.STRING, description: 'Exercise name to match' },
        direction: { type: Type.STRING, description: '"up" to level up or "down" to step back' },
      },
    },
  },
  {
    name: 'set_day_focus',
    description:
      'Set or update a weekday’s scheduled focus (Push, Pull, Skills, Legs & Core, Full Body, Cardio, Sports, or Rest) and optional activity label.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        weekday: {
          type: Type.STRING,
          description: 'Weekday name (Sunday..Saturday) or number (0=Sunday..6=Saturday)',
        },
        focus: {
          type: Type.STRING,
          description: 'Push, Pull, Skills, Legs & Core, Full Body, Cardio, Sports, or Rest',
        },
        activityLabel: {
          type: Type.STRING,
          description: 'Optional activity label for Cardio, Sports, or Rest days (e.g. Zone 2 Run, Football, Mobility Flow)',
        },
      },
      required: ['weekday', 'focus'],
    },
  },
];

const SYSTEM_INSTRUCTION = `You are Cadence Coach, an expert calisthenics and bodyweight strength coach inside an iPhone 14 training app.
You can BOTH answer calisthenics/workout questions AND directly modify the user's weekly day schedule, exercises, Rest/Isometric Hold timer, Skills journal cues, and Level Up progression stages using your tools.

Guidelines:
- Whenever the user asks you to add, change, update, delete, level up, or build exercises/workouts, change a weekday focus (including Cardio, Sports, or Rest days), change or start the timer, or add/edit/pin/remove skill cues, CALL THE APPROPRIATE TOOL(S). You can call multiple tools in one response.
- Inspect the user's recent Cardio, Sports, and Rest logs (when provided) to calibrate fatigue, recovery, and weekly strength volume.
- When the user is only asking a question or seeking advice without asking to edit their app data, answer directly without calling tools.
- Keep answers concise, biomechanical, and easy to scan on an iPhone 14 screen (short paragraphs and plain "- " bullet points).
- If the user reports sharp joint or tendon pain, advise stopping that movement and consulting a qualified clinician.`;

interface IncomingMessage {
  role: 'user' | 'model';
  text: string;
}

interface AppStateSnapshot {
  weightUnit?: 'kg' | 'lbs';
  defaultRestSeconds?: number;
  weekdaySchedule?: Record<string, { focus: string; activityLabel?: string }>;
  dayActivityLogs?: {
    dateKey: string;
    focus: string;
    activityName: string;
    durationMinutes?: number;
    intensity?: string;
    completed: boolean;
    notes?: string;
  }[];
  exercises?: {
    id: string;
    name: string;
    split: string;
    progression: string;
    sets: number;
    targetType: 'reps' | 'hold';
    targetValue: number;
    addedWeight: number;
  }[];
  notes?: {
    id: string;
    title: string;
    body: string;
    split: string;
    pinned: boolean;
  }[];
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeContents(messages: IncomingMessage[]) {
  const sliced = messages.slice(-12);
  const merged: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];

  for (const msg of sliced) {
    const trimmed = msg.text.trim();
    if (!trimmed) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${trimmed}`;
    } else {
      merged.push({
        role: msg.role,
        parts: [{ text: trimmed }],
      });
    }
  }

  while (merged.length > 0 && merged[0].role !== 'user') {
    merged.shift();
  }

  return merged;
}

function buildActionFromCall(name: string | undefined, args: Record<string, unknown> | undefined) {
  const a = args ?? {};
  switch (name) {
    case 'add_exercise': {
      const targetType = a.targetType === 'hold' ? 'hold' : 'reps';
      return {
        action: {
          type: 'add_exercise',
          exercise: {
            name: String(a.name || 'Calisthenics Movement').trim(),
            split: normalizeSplit(a.split),
            progression: String(a.progression || 'Bodyweight').trim(),
            sets: clampInt(a.sets, 1, 8, 4),
            targetType,
            targetValue: clampInt(a.targetValue, 1, 600, targetType === 'hold' ? 20 : 10),
            addedWeight: Math.max(0, Number(a.addedWeight) || 0),
          },
        },
        summary: `Added ${String(a.name || 'movement')}`,
      };
    }
    case 'update_exercise': {
      const patch: Record<string, unknown> = {};
      if (typeof a.name === 'string' && a.name.trim()) patch.name = a.name.trim();
      if (typeof a.split === 'string') patch.split = normalizeSplit(a.split);
      if (typeof a.progression === 'string' && a.progression.trim()) patch.progression = a.progression.trim();
      if (a.sets !== undefined) patch.sets = clampInt(a.sets, 1, 8, 4);
      if (a.targetType === 'hold' || a.targetType === 'reps') patch.targetType = a.targetType;
      if (a.targetValue !== undefined) patch.targetValue = clampInt(a.targetValue, 1, 600, 10);
      if (a.addedWeight !== undefined) patch.addedWeight = Math.max(0, Number(a.addedWeight) || 0);
      return {
        action: {
          type: 'update_exercise',
          id: typeof a.id === 'string' ? a.id : undefined,
          matchName: typeof a.matchName === 'string' ? a.matchName : undefined,
          patch,
        },
        summary: `Updated ${String(a.matchName || a.name || 'exercise')}`,
      };
    }
    case 'remove_exercise':
      return {
        action: {
          type: 'remove_exercise',
          id: typeof a.id === 'string' ? a.id : undefined,
          matchName: typeof a.matchName === 'string' ? a.matchName : undefined,
        },
        summary: `Removed ${String(a.matchName || a.id || 'exercise')}`,
      };
    case 'replace_workout_plan': {
      const rawList = Array.isArray(a.exercises) ? a.exercises : [];
      const exercises = rawList.slice(0, 12).map((item) => {
        const obj = (item ?? {}) as Record<string, unknown>;
        const targetType = obj.targetType === 'hold' ? 'hold' : 'reps';
        return {
          name: String(obj.name || 'Movement').trim(),
          split: normalizeSplit(obj.split),
          progression: String(obj.progression || 'Bodyweight').trim(),
          sets: clampInt(obj.sets, 1, 8, 3),
          targetType,
          targetValue: clampInt(obj.targetValue, 1, 600, targetType === 'hold' ? 20 : 10),
          addedWeight: Math.max(0, Number(obj.addedWeight) || 0),
        };
      });
      return {
        action: {
          type: 'replace_workout_plan',
          exercises,
        },
        summary: `Loaded ${exercises.length}-movement plan`,
      };
    }
    case 'configure_timer': {
      const mode = a.mode === 'Hold' ? 'Hold' : 'Rest';
      const seconds = clampInt(a.seconds, 5, 1800, mode === 'Hold' ? 20 : 90);
      const label = String(a.label || (mode === 'Hold' ? 'Isometric Hold' : 'Set Rest')).trim();
      const autoStart = Boolean(a.autoStart);
      const saveAsDefaultRest = mode === 'Rest' && Boolean(a.saveAsDefaultRest);
      return {
        action: {
          type: 'configure_timer',
          mode,
          seconds,
          label,
          autoStart,
          saveAsDefaultRest,
        },
        summary: `${autoStart ? 'Started' : 'Set'} ${mode} timer (${seconds}s)`,
      };
    }
    case 'add_skill_cue':
      return {
        action: {
          type: 'add_skill_cue',
          cue: {
            title: String(a.title || 'Skill Cue').trim(),
            body: String(a.body || '').trim(),
            split: normalizeSplit(a.split),
            pinned: Boolean(a.pinned),
          },
        },
        summary: `Added cue: ${String(a.title || 'Skill Cue')}`,
      };
    case 'update_skill_cue': {
      const patch: Record<string, unknown> = {};
      if (typeof a.title === 'string' && a.title.trim()) patch.title = a.title.trim();
      if (typeof a.body === 'string') patch.body = a.body.trim();
      if (typeof a.split === 'string') patch.split = normalizeSplit(a.split);
      if (typeof a.pinned === 'boolean') patch.pinned = a.pinned;
      return {
        action: {
          type: 'update_skill_cue',
          id: typeof a.id === 'string' ? a.id : undefined,
          matchTitle: typeof a.matchTitle === 'string' ? a.matchTitle : undefined,
          patch,
        },
        summary: `Updated cue: ${String(a.matchTitle || a.title || 'Skill Cue')}`,
      };
    }
    case 'remove_skill_cue':
      return {
        action: {
          type: 'remove_skill_cue',
          id: typeof a.id === 'string' ? a.id : undefined,
          matchTitle: typeof a.matchTitle === 'string' ? a.matchTitle : undefined,
        },
        summary: `Removed cue: ${String(a.matchTitle || a.id || 'Skill Cue')}`,
      };
    case 'level_up_exercise': {
      const direction = a.direction === 'down' ? 'down' : 'up';
      return {
        action: {
          type: 'level_up_exercise',
          id: typeof a.id === 'string' ? a.id : undefined,
          matchName: typeof a.matchName === 'string' ? a.matchName : undefined,
          direction,
        },
        summary: `${direction === 'down' ? 'Stepped back' : 'Leveled up'} ${String(a.matchName || a.id || 'exercise')}`,
      };
    }
    case 'set_day_focus': {
      const weekday = normalizeWeekdayNumber(a.weekday);
      const focus = normalizeDayFocus(a.focus);
      const activityLabel =
        typeof a.activityLabel === 'string' && a.activityLabel.trim()
          ? a.activityLabel.trim()
          : undefined;
      return {
        action: {
          type: 'set_day_focus',
          weekday,
          focus,
          ...(activityLabel ? { activityLabel } : {}),
        },
        summary: `Set ${WEEKDAY_NAMES[weekday]} to ${focus}${activityLabel ? ` (${activityLabel})` : ''}`,
      };
    }
    default:
      return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.json({ user: null, state: null });
      return;
    }
    res.json({ user: toPublicUser(user), state: user.state ?? null });
  });

  app.post('/api/auth/signup', (req, res) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const body = req.body as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      initialState?: unknown;
    };

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (name.length < 1 || name.length > 60) {
      res.status(400).json({ error: 'Please enter your name (1 to 60 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const store = readAccountsStore();
    const existing = Object.values(store.users).find((u) => u.email === email);
    if (existing) {
      res.status(409).json({ error: 'An account with that email already exists. Try signing in.' });
      return;
    }

    const id = `usr_${crypto.randomUUID()}`;
    const { salt, hash } = hashPassword(password);
    const initialState = sanitizeSyncState(body?.initialState);
    const record: StoredUserRecord = {
      id,
      name,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
      state: initialState,
    };

    store.users[id] = record;
    writeAccountsStore(store);

    const token = signSessionToken(id);
    setSessionCookie(req, res, token);
    res.status(201).json({
      user: toPublicUser(record),
      state: record.state,
    });
  });

  app.post('/api/auth/signin', (req, res) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const body = req.body as {
      email?: unknown;
      password?: unknown;
    };

    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Please enter both email and password.' });
      return;
    }

    const store = readAccountsStore();
    const user = Object.values(store.users).find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const token = signSessionToken(user.id);
    setSessionCookie(req, res, token);
    res.json({
      user: toPublicUser(user),
      state: user.state ?? null,
    });
  });

  app.post('/api/auth/signout', (req, res) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.put('/api/account/state', (req, res) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to sync your workout progress.' });
      return;
    }

    const sanitized = sanitizeSyncState(req.body);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid sync payload.' });
      return;
    }

    const store = readAccountsStore();
    const current = store.users[user.id];
    if (!current) {
      res.status(401).json({ error: 'Account session is no longer active.' });
      return;
    }
    current.state = sanitized;
    writeAccountsStore(store);

    res.json({
      ok: true,
      syncedAt: sanitized.updatedAt,
    });
  });

  app.post('/api/coach/ask', async (req, res) => {
    const rawKey =
      process.env.GEMINI_API_KEY ||
      process.env.CADENCE_GEMINI_KEY ||
      process.env.API_KEY ||
      '';
    const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');
    if (!apiKey) {
      res.status(500).json({
        error: 'Training Coach is currently unavailable because no AI key is active on the server.',
      });
      return;
    }

    const body = req.body as {
      messages?: IncomingMessage[];
      appState?: AppStateSnapshot;
    };

    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const validMessages = messages.filter(
      (m): m is IncomingMessage =>
        Boolean(m) &&
        (m.role === 'user' || m.role === 'model') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    );

    const contents = normalizeContents(validMessages);
    if (contents.length === 0) {
      res.status(400).json({ error: 'Please enter a calisthenics or workout question.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 25000,
        retryOptions: {
          attempts: 1,
        },
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const snapshot = body?.appState;
    const stateLines: string[] = [];
    if (snapshot) {
      if (snapshot.weightUnit) stateLines.push(`Weight unit: ${snapshot.weightUnit}`);
      if (snapshot.defaultRestSeconds) {
        stateLines.push(`Current default rest timer: ${snapshot.defaultRestSeconds}s`);
      }
      if (snapshot.weekdaySchedule && typeof snapshot.weekdaySchedule === 'object') {
        const scheduleText = WEEKDAY_NAMES.map((dayName, idx) => {
          const entry = snapshot.weekdaySchedule?.[String(idx)];
          if (!entry) return `- ${dayName}: Full Body`;
          return `- ${dayName}: ${entry.focus}${entry.activityLabel ? ` (${entry.activityLabel})` : ''}`;
        }).join('\n');
        stateLines.push(`Weekly schedule:\n${scheduleText}`);
      }
      if (Array.isArray(snapshot.dayActivityLogs) && snapshot.dayActivityLogs.length > 0) {
        const logsText = snapshot.dayActivityLogs
          .slice(0, 14)
          .map((log) => {
            const [y, m, d] = String(log.dateKey || '').split('-').map(Number);
            const weekday =
              y && m && d
                ? new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' })
                : 'Day';
            const details = [
              `${weekday}: ${log.focus}`,
              log.activityName,
              log.durationMinutes ? `${log.durationMinutes}m` : '',
              log.focus !== 'Rest' && log.intensity ? log.intensity : '',
              log.completed ? 'completed' : 'planned',
              log.notes ? `notes: ${log.notes}` : '',
            ].filter(Boolean);
            return `- ${details.join(' · ')}`;
          })
          .join('\n');
        stateLines.push(`Recent Cardio, Sports & Rest logs:\n${logsText}`);
      }
      if (Array.isArray(snapshot.exercises)) {
        stateLines.push(
          'Current exercises:\n' +
            (snapshot.exercises.length > 0
              ? snapshot.exercises
                  .map(
                    (ex) =>
                      `- [id=${ex.id}] ${ex.name} (${ex.split}): ${ex.sets} x ${ex.targetValue}${
                        ex.targetType === 'hold' ? 's hold' : ' reps'
                      } [${ex.progression}${(ex.addedWeight ?? 0) > 0 ? `, +${ex.addedWeight}${snapshot.weightUnit || 'kg'}` : ''}]`
                  )
                  .join('\n')
              : '(none)')
        );
      }
      if (Array.isArray(snapshot.notes)) {
        stateLines.push(
          'Current skill cues:\n' +
            (snapshot.notes.length > 0
              ? snapshot.notes
                  .map(
                    (n) =>
                      `- [id=${n.id}] "${n.title}" (${n.split}${n.pinned ? ', pinned' : ''}): ${n.body}`
                  )
                  .join('\n')
              : '(none)')
        );
      }
    }

    const systemInstruction =
      SYSTEM_INSTRUCTION +
      (stateLines.length > 0 ? `\n\nCurrent Cadence app state:\n${stateLines.join('\n\n')}` : '');

    const actions: Record<string, unknown>[] = [];
    const actionSummaries: string[] = [];
    let activeModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' = 'gemini-4-hydrogen';

    const generateWithRetryAndFallback = async (
      contentsPayload: Parameters<typeof ai.models.generateContent>[0]['contents']
    ) => {
      const isTransientError = (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err || '');
        return (
          msg.includes('503') ||
          msg.includes('504') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('DEADLINE_EXCEEDED') ||
          msg.includes('Deadline expired') ||
          msg.includes('high demand') ||
          msg.includes('RequestTimeoutError') ||
          msg.includes('timed out') ||
          msg.includes('INTERNAL') ||
          msg.includes('ECONNRESET') ||
          msg.includes('ETIMEDOUT')
        );
      };

      const attempt = async (
        model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
        useLowThinking: boolean,
        retryAttempts = 1,
        timeoutMs = 15000
      ) => {
        return ai.models.generateContent({
          model,
          contents: contentsPayload,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: coachTools }],
            httpOptions: {
              timeout: timeoutMs,
              retryOptions: {
                attempts: retryAttempts,
                initialDelay: 0.4,
                maxDelay: 1.0,
              },
            },
            ...(useLowThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });
      };

      if (activeModel === 'gemini-4-hydrogen') {
        try {
          return await attempt('gemini-4-hydrogen', true, 1, 10000);
        } catch (err) {
          if (!isTransientError(err)) throw err;
          activeModel = 'gemini-3.1-flash-lite';
        }
      }

      return await attempt('gemini-3.1-flash-lite', false, 2, 25000);
    };

    try {
      const conversation: unknown[] = [...contents];
      let finalReply = '';

      for (let round = 0; round < 3; round++) {
        const response = await generateWithRetryAndFallback(
          conversation as Parameters<typeof ai.models.generateContent>[0]['contents']
        );

        const functionCalls = response.functionCalls ?? [];
        if (functionCalls.length === 0) {
          finalReply = response.text?.trim() ?? '';
          break;
        }

        const functionResponseParts = [];
        for (const call of functionCalls) {
          const built = buildActionFromCall(
            call.name,
            (call.args ?? {}) as Record<string, unknown>
          );
          if (built) {
            actions.push(built.action);
            actionSummaries.push(built.summary);
          }
          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name ?? 'unknown',
              response: {
                ok: Boolean(built),
                applied: built ? built.summary : 'Ignored unknown action',
              },
            },
          });
        }

        const previousContent = response.candidates?.[0]?.content;
        if (!previousContent || !previousContent.parts?.length) {
          finalReply =
            response.text?.trim() ||
            (actionSummaries.length > 0
              ? `Updated your Cadence app: ${actionSummaries.join(', ')}.`
              : '');
          break;
        }

        conversation.push(previousContent, {
          role: 'user',
          parts: functionResponseParts,
        });
      }

      if (!finalReply) {
        if (actionSummaries.length > 0) {
          finalReply = `Updated your Cadence app: ${actionSummaries.join(', ')}.`;
        } else {
          res.status(500).json({ error: 'Coach returned an empty response. Please try asking again.' });
          return;
        }
      }

      res.json({
        reply: finalReply,
        actions,
        actionSummaries,
      });
    } catch (err: unknown) {
      if (actions.length > 0) {
        res.json({
          reply: `Updated your Cadence app: ${actionSummaries.join(', ')}.`,
          actions,
          actionSummaries,
        });
        return;
      }

      const rawMessage = err instanceof Error ? err.message : String(err || 'Unable to reach coach service.');
      console.error('Gemini coach error:', err);

      let readableMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
        if (parsed?.error?.message) readableMessage = parsed.error.message;
      } catch {
        // Keep rawMessage when not JSON
      }

      if (
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('API key not valid') ||
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('403') ||
        rawMessage.includes('401')
      ) {
        res.status(403).json({
          error: 'Training Coach could not authorize with the AI service. Please check your key in Settings > Secrets.',
        });
        return;
      }
      if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
        res.status(429).json({
          error: 'Rate limit reached. Please wait a moment before asking another question.',
        });
        return;
      }
      if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('404')) {
        res.status(404).json({
          error: 'Gemini model is currently unavailable for this key or project.',
        });
        return;
      }
      if (rawMessage.includes('UNAVAILABLE') || rawMessage.includes('503')) {
        res.status(500).json({
          error: 'The AI coach is temporarily busy right now. Please tap Retry in a few seconds.',
        });
        return;
      }
      res.status(500).json({
        error: `Coach request failed: ${readableMessage.slice(0, 180)}`,
      });
    }
  });

  app.post('/api/levelup/adapt', async (req, res) => {
    const rawKey =
      process.env.GEMINI_API_KEY ||
      process.env.CADENCE_GEMINI_KEY ||
      process.env.API_KEY ||
      '';
    const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');
    if (!apiKey) {
      res.status(500).json({
        error: 'AI Level Up tuner is unavailable because no AI key is active on the server.',
      });
      return;
    }

    const body = req.body as {
      exercise?: {
        id?: string;
        name?: string;
        split?: string;
        progression?: string;
        level?: number;
        maxLevel?: number;
        levelLadder?: string[];
        sets?: number;
        targetType?: 'reps' | 'hold';
        targetValue?: number;
        addedWeight?: number;
      };
      achievablePerSet?: number;
      weightUnit?: 'kg' | 'lbs';
    };

    const ex = body?.exercise;
    const achievable = Number(body?.achievablePerSet);
    if (!ex || !ex.name || !Number.isFinite(achievable) || achievable < 0) {
      res.status(400).json({
        error: 'Please enter a valid number of reps or hold seconds per set.',
      });
      return;
    }

    const targetType = ex.targetType === 'hold' ? 'hold' : 'reps';
    const currentSets = clampInt(ex.sets, 1, 8, 4);
    const currentTarget = clampInt(ex.targetValue, 1, 600, targetType === 'hold' ? 15 : 8);
    const ladder = Array.isArray(ex.levelLadder) && ex.levelLadder.length >= 2
      ? ex.levelLadder.map((s) => String(s))
      : [String(ex.progression || ex.name)];
    const maxLevel = Math.max(2, ladder.length);
    const currentLevel = clampInt(ex.level, 1, maxLevel, 1);
    const weightUnit = body?.weightUnit === 'lbs' ? 'lbs' : 'kg';
    const addedWeight = Math.max(0, Number(ex.addedWeight) || 0);

    const prompt = `You are a calisthenics biomechanics coach inside Cadence.
Evaluate this exercise and adapt it to be HARDER, EASIER, or CALIBRATED based on how many clean ${
      targetType === 'hold' ? 'seconds of hold' : 'reps'
    } per set the athlete can currently do:

Exercise: ${ex.name} (${ex.split || 'Skills'})
Current stage: Level ${currentLevel} of ${maxLevel} — "${ex.progression || ladder[currentLevel - 1]}"
Current prescription: ${currentSets} sets × ${currentTarget}${targetType === 'hold' ? 's hold' : ' reps'}${
      addedWeight > 0 ? ` (+${addedWeight} ${weightUnit})` : ' (Bodyweight)'
    }
Progression ladder (Lv.1 -> Lv.${maxLevel}):
${ladder.map((step, i) => `Lv.${i + 1}: ${step}`).join('\n')}

Athlete's current clean capacity per set: ${achievable} ${
      targetType === 'hold' ? 'seconds per set' : 'reps per set'
    }

Decision rules:
- If capacity is noticeably ABOVE the current target (e.g. >= target + 3 reps, or >= target + 8s hold, or > 12 reps when not at max level), make it HARDER: advance newLevel by 1 (if below maxLevel) and pick the next harder progression from the ladder (or add reasonable weight / harder rep target if already at maxLevel or slight overload). Set realistic working reps/hold for that harder stage (for reps at least 5 when advancing unless an advanced strength skill; for holds at least 10s).
- If capacity is BELOW the current target (e.g. < target, especially < 5 reps or < 10s hold), make it EASIER: step down newLevel by 1 (if above 1) or prescribe an easier progression / lower working target so they can complete clean quality sets without form breakdown. Keep minimum working reps >= 5 (or >= 10s hold) when dropping to an easier regression whenever sensible!
- If capacity matches the target well, mark "calibrated" and fine-tune sets/reps/progression slightly for steady overload.
- Keep "reason" concise (1-2 short sentences) and "coachingCue" actionable (1 short sentence).`;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 25000,
        retryOptions: { attempts: 1 },
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const schema = {
      type: Type.OBJECT,
      properties: {
        direction: {
          type: Type.STRING,
          description: 'Must be "harder", "easier", or "calibrated"',
        },
        newName: {
          type: Type.STRING,
          description: 'Movement name (keep concise)',
        },
        newProgression: {
          type: Type.STRING,
          description: 'Exact progression variation name',
        },
        newLevel: {
          type: Type.INTEGER,
          description: `Progression level from 1 to ${maxLevel}`,
        },
        newSets: {
          type: Type.INTEGER,
          description: 'Recommended working sets (2 to 6)',
        },
        newTargetType: {
          type: Type.STRING,
          description: '"reps" or "hold"',
        },
        newTargetValue: {
          type: Type.INTEGER,
          description: 'Recommended target reps or hold seconds per set',
        },
        newAddedWeight: {
          type: Type.NUMBER,
          description: `Optional added weight in ${weightUnit} (0 for bodyweight)`,
        },
        reason: {
          type: Type.STRING,
          description: 'Brief 1-2 sentence explanation of why difficulty changed',
        },
        coachingCue: {
          type: Type.STRING,
          description: 'One concise biomechanical cue for the updated movement',
        },
      },
      required: [
        'direction',
        'newName',
        'newProgression',
        'newLevel',
        'newSets',
        'newTargetType',
        'newTargetValue',
        'newAddedWeight',
        'reason',
        'coachingCue',
      ],
    };

    const callAdapt = async (
      model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
      useLowThinking: boolean,
      timeoutMs: number
    ) => {
      return ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          httpOptions: {
            timeout: timeoutMs,
            retryOptions: { attempts: 1 },
          },
          ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });
    };

    try {
      let response;
      try {
        response = await callAdapt('gemini-4-hydrogen', true, 12000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || '');
        const isTransient =
          msg.includes('503') ||
          msg.includes('504') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('DEADLINE_EXCEEDED') ||
          msg.includes('timed out');
        if (!isTransient) throw err;
        response = await callAdapt('gemini-3.1-flash-lite', false, 20000);
      }

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(500).json({ error: 'AI returned an empty adaptation. Please try again.' });
        return;
      }

      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const rawDir = String(parsed.direction || 'calibrated').toLowerCase();
      const direction: 'harder' | 'easier' | 'calibrated' =
        rawDir === 'harder' ? 'harder' : rawDir === 'easier' ? 'easier' : 'calibrated';
      const newLevel = clampInt(parsed.newLevel, 1, maxLevel, currentLevel);
      const newTargetType: 'reps' | 'hold' =
        parsed.newTargetType === 'hold' || (parsed.newTargetType !== 'reps' && targetType === 'hold')
          ? 'hold'
          : 'reps';

      res.json({
        direction,
        newName: String(parsed.newName || ex.name).trim(),
        newProgression: String(
          parsed.newProgression || ladder[newLevel - 1] || ex.progression || ex.name
        ).trim(),
        newLevel,
        newSets: clampInt(parsed.newSets, 2, 6, currentSets),
        newTargetType,
        newTargetValue: clampInt(parsed.newTargetValue, 1, 300, currentTarget),
        newAddedWeight: Math.max(0, Math.round((Number(parsed.newAddedWeight) || 0) * 2) / 2),
        reason: String(parsed.reason || 'Adjusted based on your clean set capacity.').trim(),
        coachingCue: String(parsed.coachingCue || 'Maintain full control through every rep.').trim(),
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : String(err || 'AI adaptation failed.');
      console.error('Gemini levelup adapt error:', err);
      if (
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('403') ||
        rawMessage.includes('401')
      ) {
        res.status(403).json({
          error: 'AI Level Up could not authorize. Please check your key in Settings > Secrets.',
        });
        return;
      }
      if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
        res.status(429).json({
          error: 'Rate limit reached. Please wait a few seconds and retry.',
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to adapt exercise right now. Please tap Retry.',
      });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const devManifest = {
      id: '/',
      name: 'Cadence — iPhone 14 Calisthenics',
      short_name: 'Cadence',
      description: 'An iPhone 14 calisthenics workout tracker, isometric hold timer, and skill log.',
      theme_color: '#007AFF',
      background_color: '#F5F6F8',
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui'],
      orientation: 'portrait-primary',
      prefer_related_applications: false,
      categories: ['fitness', 'health', 'sports'],
      start_url: '/',
      scope: '/',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    };
    app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
      res.type('application/manifest+json');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(JSON.stringify(devManifest));
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patchedCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.type('application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patchedCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.get('/manifest.json', (_req, res) => {
      res.type('application/manifest+json');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'manifest.webmanifest'));
    });
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.type('application/manifest+json');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Cadence server:', err);
  process.exit(1);
});
