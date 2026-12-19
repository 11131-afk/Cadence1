import { GoogleGenAI, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';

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
    if (
      lower.includes('sport') ||
      lower.includes('football') ||
      lower.includes('basketball') ||
      lower.includes('climb')
    ) {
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

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const coachTools: FunctionDeclaration[] = [
  {
    name: 'add_exercise',
    description: 'Add a new calisthenics movement or isometric skill hold to the user’s workout list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Movement or skill name, e.g. Strict Muscle-Up' },
        split: { type: Type.STRING, description: 'Focus split: Push, Pull, Skills, or Legs & Core' },
        progression: { type: Type.STRING, description: 'Progression or setup, e.g. Bodyweight, Adv. Tuck, Rings' },
        sets: { type: Type.INTEGER, description: 'Number of sets (1 to 8)' },
        targetType: { type: Type.STRING, description: 'Either "reps" or "hold"' },
        targetValue: { type: Type.INTEGER, description: 'Target reps per set or hold duration in seconds' },
        addedWeight: { type: Type.NUMBER, description: 'Optional added weight (0 for bodyweight)' },
      },
      required: ['name', 'split', 'sets', 'targetType', 'targetValue'],
    },
  },
  {
    name: 'update_exercise',
    description: 'Modify an existing calisthenics movement.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchName: { type: Type.STRING },
        name: { type: Type.STRING },
        split: { type: Type.STRING },
        progression: { type: Type.STRING },
        sets: { type: Type.INTEGER },
        targetType: { type: Type.STRING },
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
              split: { type: Type.STRING },
              progression: { type: Type.STRING },
              sets: { type: Type.INTEGER },
              targetType: { type: Type.STRING },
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
    description: 'Set, start, or update the Rest or Isometric Hold timer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: { type: Type.STRING, description: 'Either "Rest" or "Hold"' },
        seconds: { type: Type.INTEGER, description: 'Countdown duration in seconds (5 to 1800)' },
        label: { type: Type.STRING },
        autoStart: { type: Type.BOOLEAN },
        saveAsDefaultRest: { type: Type.BOOLEAN },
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
        title: { type: Type.STRING },
        body: { type: Type.STRING },
        split: { type: Type.STRING },
        pinned: { type: Type.BOOLEAN },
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
    description: 'Advance or step back an exercise on its progression ladder.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        matchName: { type: Type.STRING },
        direction: { type: Type.STRING, description: '"up" or "down"' },
      },
    },
  },
  {
    name: 'set_day_focus',
    description: 'Set or update a weekday’s scheduled focus.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        weekday: { type: Type.STRING },
        focus: { type: Type.STRING },
        activityLabel: { type: Type.STRING },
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
        action: { type: 'replace_workout_plan', exercises },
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
        action: { type: 'configure_timer', mode, seconds, label, autoStart, saveAsDefaultRest },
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

export default async function handler(req: { method?: string; body?: unknown }, res: { status: (code: number) => { json: (data: unknown) => void }; json: (data: unknown) => void }) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawKey =
    process.env.GEMINI_API_KEY ||
    process.env.CADENCE_GEMINI_KEY ||
    process.env.API_KEY ||
    '';
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');
  if (!apiKey) {
    res.status(503).json({
      code: 'MISSING_API_KEY',
      error: 'Add GEMINI_API_KEY in Vercel → Project Settings → Environment Variables, then redeploy.',
    });
    return;
  }

  let parsedBody: { messages?: IncomingMessage[]; appState?: AppStateSnapshot } = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as typeof parsedBody;
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as typeof parsedBody;
  }

  const messages = Array.isArray(parsedBody.messages) ? parsedBody.messages : [];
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
      retryOptions: { attempts: 1 },
    },
  });

  const snapshot = parsedBody.appState;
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
            retryOptions: { attempts: retryAttempts, initialDelay: 0.4, maxDelay: 1.0 },
          },
          ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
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

    return await attempt('gemini-3.1-flash-lite', false, 2, 20000);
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
        const built = buildActionFromCall(call.name, (call.args ?? {}) as Record<string, unknown>);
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

    res.status(200).json({ reply: finalReply, actions, actionSummaries });
  } catch (err: unknown) {
    if (actions.length > 0) {
      res.status(200).json({
        reply: `Updated your Cadence app: ${actionSummaries.join(', ')}.`,
        actions,
        actionSummaries,
      });
      return;
    }

    const rawMessage = err instanceof Error ? err.message : String(err || 'Unable to reach coach service.');
    let readableMessage = rawMessage;
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
      if (parsed?.error?.message) readableMessage = parsed.error.message;
    } catch {
      // Keep rawMessage
    }

    if (
      rawMessage.includes('API_KEY_INVALID') ||
      rawMessage.includes('API key not valid') ||
      rawMessage.includes('PERMISSION_DENIED') ||
      rawMessage.includes('403') ||
      rawMessage.includes('401')
    ) {
      res.status(403).json({
        error: 'Gemini rejected the API key. Double-check GEMINI_API_KEY in Vercel Environment Variables and redeploy.',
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
      res.status(502).json({
        error: 'Gemini model is currently unavailable for this key or project.',
      });
      return;
    }
    res.status(500).json({
      error: `Coach request failed: ${readableMessage.slice(0, 180)}`,
    });
  }
}
