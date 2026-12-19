import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, RotateCcw, Sparkles } from 'lucide-react';
import type {
  CalisthenicsExercise,
  CoachAction,
  CoachMessage,
  DayActivityLog,
  WeekdaySchedule,
  WorkoutNote,
} from '../types/cadence';

interface CoachViewProps {
  exercises: CalisthenicsExercise[];
  notes: WorkoutNote[];
  weekdaySchedule: WeekdaySchedule;
  dayActivityLogs: Record<string, DayActivityLog>;
  weightUnit: 'kg' | 'lbs';
  defaultRestSeconds: number;
  messages: CoachMessage[];
  onUpdateMessages: (updater: (prev: CoachMessage[]) => CoachMessage[]) => void;
  onApplyActions: (actions: CoachAction[]) => void;
  onTactile: (type: 'tap' | 'complete' | 'chime') => void;
}

const STARTER_QUESTIONS = [
  'Review my weekly schedule and recent Cardio/Sports logs',
  'Add strict muscle-ups 3×5 and set rest timer to 120s',
  'Bump pull-ups to 5 sets and add a 30s handstand hold',
  'Add a pinned skill cue for front lever scapular depression',
];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        const isBullet = /^[-*•]\s+/.test(trimmed);
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const parts = content.split(/(\*\*[^*]+\*\*)/g);

        const renderedParts = parts.map((part, idx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        });

        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-[#007AFF] dark:text-[#0A84FF] font-bold mt-0.5 shrink-0">·</span>
              <span className="flex-1">{renderedParts}</span>
            </div>
          );
        }

        return <p key={i}>{renderedParts}</p>;
      })}
    </div>
  );
}

let coachBackendUnavailable =
  typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname);

const DAY_NAME_TO_NUMBER: Record<string, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const SKILL_GUIDES: {
  keywords: RegExp;
  title: string;
  bullets: string[];
}[] = [
  {
    keywords: /muscle[\s-]?up/i,
    title: 'Muscle-Up Progression',
    bullets: [
      '**Prerequisites**: Aim for 8–10 strict chest-to-bar pull-ups and 10 deep bar/ring dips before chasing transitions.',
      '**Key Drill**: Pair explosive high pull-ups (to lower chest/sternum) with slow negative transitions from top support to hang.',
      '**Form Cue**: Keep the bar close, sweep slightly around in a C-arc, and drive elbows forward fast over the bar.',
    ],
  },
  {
    keywords: /handstand|hspu/i,
    title: 'Handstand & HSPU Tips',
    bullets: [
      '**Alignment**: Push tall through the shoulders, tuck ribs slightly in, and squeeze glutes so wrists, shoulders, hips, and ankles stack.',
      '**Balance Drill**: Practice chest-to-wall holds with gentle fingertip presses to pull yourself off the wall and catch balance.',
      '**Volume**: Use 4–5 crisp sets of 20–40s holds with 90s rest rather than fatiguing sets.',
    ],
  },
  {
    keywords: /front\s*lever|back\s*lever/i,
    title: 'Lever Progression',
    bullets: [
      '**Progression Ladder**: Tuck → Advanced Tuck → One-Leg → Straddle → Full Lever.',
      '**Form Cue**: Lock elbows straight, depress and retract the scapula slightly, and keep hips level with shoulders.',
      '**Programming**: Train 4–5 clean holds (8–15s each) fresh at the start of Pull/Skills days with 2–3 min rest.',
    ],
  },
  {
    keywords: /planche/i,
    title: 'Planche Progression',
    bullets: [
      '**Prep**: Spend 3–5 minutes warming up wrists before leaning forward.',
      '**Key Drills**: Planche leans (protracted scapula, locked elbows), tuck planche holds, and pseudo-planche push-ups.',
      '**Form Cue**: Push hard through the floor to round the upper back slightly and keep elbows fully straight.',
    ],
  },
  {
    keywords: /l[\s-]?sit|v[\s-]?sit/i,
    title: 'L-Sit & Compression',
    bullets: [
      '**Progression**: Foot-supported L-sit → One-leg tucked → Tuck L-sit → Full L-sit.',
      '**Key Drill**: Add seated pike leg lifts (3×10) to build hip flexor compression alongside your holds.',
      '**Form Cue**: Depress shoulders down away from your ears and point toes forward.',
    ],
  },
  {
    keywords: /pull[\s-]?up|chin[\s-]?up/i,
    title: 'Pull-Up Guidance',
    bullets: [
      '**Form Cue**: Start each rep from a dead hang, pull shoulder blades down first, and bring your chin/upper chest cleanly above the bar.',
      '**Strength Progression**: Once you own 3×8–10 strict reps, add weight or shift to L-sit/archer pull-ups.',
      '**Rest**: Use 90–150s between heavy working sets to keep rep quality high.',
    ],
  },
  {
    keywords: /dip|push[\s-]?up|pike/i,
    title: 'Push Strength Guidance',
    bullets: [
      '**Form Cue**: Keep elbows tracking ~45° back, lock out tall at the top with full scapular protraction, and control the 2-second lowering phase.',
      '**Progression**: When you hit the top of your rep range cleanly, move to weighted dips, ring push-ups, or elevated pike push-ups.',
    ],
  },
  {
    keywords: /squat|pistol|nordic|leg|calf/i,
    title: 'Legs & Core Guidance',
    bullets: [
      '**Progression**: Assisted pistol squats (box or pole) → tempo eccentrics → full pistol squats.',
      '**Form Cue**: Keep the working heel flat, chest upright, and knee tracking cleanly over the toes.',
    ],
  },
  {
    keywords: /warm[\s-]?up|mobility|stretch|recover|sore|pain|deload/i,
    title: 'Warm-Up & Recovery',
    bullets: [
      '**5-Min Warm-Up**: Wrist circles/rocks, scapular pull-ups/push-ups (2×8), shoulder dislocates, and 2 easy ramp-up sets.',
      '**Recovery**: Stop sets 1–2 reps short of breakdown on most days, and take a lighter deload week every 4–6 weeks if joints feel stiff.',
    ],
  },
];

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function inferSplit(name: string): 'Push' | 'Pull' | 'Skills' | 'Legs & Core' {
  if (/handstand|planche|lever|l-sit|v-sit|flag|frog|crow/i.test(name)) return 'Skills';
  if (/dip|push|pike|hspu/i.test(name)) return 'Push';
  if (/pull|chin|row|muscle/i.test(name)) return 'Pull';
  return 'Legs & Core';
}

function inferFocusType(
  raw: string
): 'Push' | 'Pull' | 'Skills' | 'Legs & Core' | 'Full Body' | 'Cardio' | 'Sports' | 'Rest' | null {
  const s = raw.toLowerCase();
  if (/full\s*body/.test(s)) return 'Full Body';
  if (/leg|core|abs/.test(s)) return 'Legs & Core';
  if (/push/.test(s)) return 'Push';
  if (/pull/.test(s)) return 'Pull';
  if (/skill/.test(s)) return 'Skills';
  if (/cardio|run|jog|bike|cycl|swim|hiit/.test(s)) return 'Cardio';
  if (/sport|football|soccer|basket|tennis|climb|boulder/.test(s)) return 'Sports';
  if (/rest|off|recover/.test(s)) return 'Rest';
  return null;
}

function buildLocalCoachResponse(params: {
  question: string;
  exercises: CalisthenicsExercise[];
  notes: WorkoutNote[];
  weekdaySchedule: WeekdaySchedule;
  dayActivityLogs: Record<string, DayActivityLog>;
  weightUnit: 'kg' | 'lbs';
  defaultRestSeconds: number;
}): { reply: string; actions: CoachAction[]; actionSummaries: string[] } {
  const {
    question,
    exercises,
    notes,
    weekdaySchedule,
    dayActivityLogs,
    weightUnit,
    defaultRestSeconds,
  } = params;
  const q = question.trim().toLowerCase();
  const actions: CoachAction[] = [];
  const actionSummaries: string[] = [];

  // 1. Parse explicit rest / hold timer instructions (require unit or to/for so "rest day" doesn't trigger)
  const restMatch = q.match(
    /(?:rest(?:\s*timer)?\s*(?:to|for)\s*(\d+)\s*(s|sec|secs|seconds|m|min|mins)?|rest(?:\s*timer)?\s+(\d+)\s*(s|sec|secs|seconds|m|min|mins))/i
  );
  if (restMatch) {
    const num = Number(restMatch[1] || restMatch[3]);
    const unit = (restMatch[2] || restMatch[4] || 's').toLowerCase();
    const seconds = unit.startsWith('m')
      ? Math.min(3599, Math.max(30, num * 60))
      : Math.min(3599, Math.max(15, num));
    actions.push({
      type: 'configure_timer',
      mode: 'Rest',
      seconds,
      label: `Rest ${seconds}s`,
      autoStart: /\bstart\b/.test(q),
      saveAsDefaultRest: true,
    });
    actionSummaries.push(`Set default rest to ${seconds}s`);
  }

  const holdTimerMatch = q.match(
    /(?:start|set)\s+(?:a\s+)?(\d+)\s*(s|sec|secs|seconds|m|min|mins)\s+(?:hold\s*)?timer/i
  );
  if (holdTimerMatch && !restMatch) {
    const num = Number(holdTimerMatch[1]);
    const unit = holdTimerMatch[2].toLowerCase();
    const seconds = unit.startsWith('m') ? Math.min(3599, num * 60) : Math.min(3599, Math.max(5, num));
    actions.push({
      type: 'configure_timer',
      mode: 'Hold',
      seconds,
      label: `Hold ${seconds}s`,
      autoStart: /^start|start\s+a/.test(q),
    });
    actionSummaries.push(`Hold timer set to ${seconds}s`);
  }

  // 2. Parse weekday schedule changes (e.g. "set Monday to Pull", "make Friday rest")
  const dayMatch = q.match(
    /(?:set|make|change|switch)\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\s+(?:to|as)\s+([a-z\s&]+)/i
  );
  if (dayMatch) {
    const dayKey = DAY_NAME_TO_NUMBER[dayMatch[1].toLowerCase()];
    const focus = inferFocusType(dayMatch[2]);
    if (dayKey !== undefined && focus) {
      const dayLabel = toTitleCase(dayMatch[1]);
      actions.push({
        type: 'set_day_focus',
        weekday: dayKey,
        focus,
      });
      actionSummaries.push(`${dayLabel} → ${focus}`);
    }
  }

  // 3. Parse level up / level down on existing exercise
  const levelMatch = q.match(/\blevel\s+(up|down)\s+([a-z0-9\s-]+)/i);
  if (levelMatch) {
    const direction = levelMatch[1].toLowerCase() === 'down' ? 'down' : 'up';
    const targetName = levelMatch[2].trim();
    const found = exercises.find((ex) => ex.name.toLowerCase().includes(targetName));
    if (found) {
      actions.push({
        type: 'level_up_exercise',
        id: found.id,
        direction,
      });
      actionSummaries.push(`Leveled ${direction} ${found.name}`);
    }
  }

  // 4. Parse remove / delete exercise
  const removeMatch = q.match(/(?:remove|delete)\s+(?:exercise\s+)?([a-z0-9\s-]+)/i);
  if (removeMatch) {
    const targetName = removeMatch[1].trim();
    const found = exercises.find((ex) => ex.name.toLowerCase().includes(targetName));
    if (found) {
      actions.push({
        type: 'remove_exercise',
        id: found.id,
      });
      actionSummaries.push(`Removed ${found.name}`);
    }
  }

  // 5. Parse explicit set bumps on existing exercises
  const bumpMatch = q.match(
    /(?:bump|set|increase|change)\s+([a-z0-9\s-]+?)\s+(?:to|at)\s+(\d+)\s+sets?/i
  );
  if (bumpMatch) {
    const targetName = bumpMatch[1].trim();
    const sets = Math.min(6, Math.max(1, Number(bumpMatch[2])));
    const found = exercises.find((ex) => ex.name.toLowerCase().includes(targetName));
    if (found) {
      actions.push({
        type: 'update_exercise',
        id: found.id,
        patch: { sets },
      });
      actionSummaries.push(`${found.name} → ${sets} sets`);
    }
  }

  // 6. Parse adding a hold exercise (both "add 30s handstand hold" AND "add handstand hold 30s")
  const addHoldBeforeMatch = q.match(
    /add\s+(?:a\s+)?(\d+)\s*s(?:ec(?:ond)?s?)?\s+([a-z0-9\s-]+?)(?:\s+hold)?(?:\s+to|\s*$|\s+and)/i
  );
  const addHoldAfterMatch = q.match(
    /add\s+(?:a\s+)?([a-z-]+(?:\s+[a-z-]+){0,3})(?:\s+hold)?\s+(?:for\s+)?(\d+)\s*s(?:ec(?:ond)?s?)?(?:\s+hold)?(?:\s+to|\s*$|\s+and)/i
  );
  if (addHoldBeforeMatch || addHoldAfterMatch) {
    const secondsRaw = addHoldBeforeMatch ? addHoldBeforeMatch[1] : addHoldAfterMatch![2];
    const nameRaw = addHoldBeforeMatch ? addHoldBeforeMatch[2] : addHoldAfterMatch![1];
    const seconds = Math.min(180, Math.max(5, Number(secondsRaw)));
    const cleanBase = toTitleCase(nameRaw.replace(/\bhold\b/gi, '').trim());
    if (cleanBase && !/\b(rest|timer|sets?)\b/i.test(cleanBase)) {
      const displayName = `${cleanBase} Hold`;
      const split = inferSplit(displayName);
      actions.push({
        type: 'add_exercise',
        exercise: {
          name: displayName,
          split,
          progression: 'Bodyweight',
          sets: 3,
          targetType: 'hold',
          targetValue: seconds,
          addedWeight: 0,
        },
      });
      actionSummaries.push(`Added ${displayName} (${seconds}s hold)`);
    }
  } else {
    const addRepsMatch = q.match(
      /add\s+(?:strict\s+)?([a-z0-9\s-]+?)\s+(\d+)\s*[x×]\s*(\d+)/i
    );
    if (addRepsMatch) {
      const sets = Math.min(6, Math.max(1, Number(addRepsMatch[2])));
      const reps = Math.min(50, Math.max(1, Number(addRepsMatch[3])));
      const cleanName = toTitleCase(addRepsMatch[1]);
      if (cleanName) {
        const split = inferSplit(cleanName);
        actions.push({
          type: 'add_exercise',
          exercise: {
            name: cleanName,
            split,
            progression: 'Bodyweight',
            sets,
            targetType: 'reps',
            targetValue: reps,
            addedWeight: 0,
          },
        });
        actionSummaries.push(`Added ${cleanName} (${sets}×${reps})`);
      }
    }
  }

  // 7. Parse skill cue requests
  if (/\b(?:cue|note)\b/i.test(q) && /\b(?:add|save|pin|write|create)\b/i.test(q)) {
    const topic = q.replace(/^.*?(?:cue|note)\s*(?:for|on|about)?\s*/i, '').trim();
    if (topic.length > 2) {
      const titleCase = topic.charAt(0).toUpperCase() + topic.slice(1);
      const split = inferSplit(topic);
      actions.push({
        type: 'add_skill_cue',
        cue: {
          title: titleCase.slice(0, 56),
          body: `Keep strict alignment, brace the ribs down, and own clean tempo throughout each set of ${topic}.`,
          split,
          pinned: q.includes('pin'),
        },
      });
      actionSummaries.push(`Saved skill cue (${split})`);
    }
  }

  if (actions.length > 0) {
    return {
      reply:
        `Updated your plan (${actionSummaries.join(' · ')}).\n` +
        `- Current default rest is **${defaultRestSeconds}s** and weights are tracked in **${weightUnit}**.\n` +
        `- Keep 1–2 reps in reserve on early sets so form stays crisp across all working volume.`,
      actions,
      actionSummaries,
    };
  }

  // 8. Check if user is asking about a specific calisthenics skill or exercise
  const matchedGuide = SKILL_GUIDES.find((g) => g.keywords.test(q));
  if (matchedGuide) {
    const matchingExercises = exercises.filter((ex) => matchedGuide.keywords.test(ex.name));
    const lines = [`**${matchedGuide.title}**`, ...matchedGuide.bullets.map((b) => `- ${b}`)];
    if (matchingExercises.length > 0) {
      const summary = matchingExercises
        .map(
          (ex) =>
            `${ex.name} (${ex.progression || 'Bodyweight'}, ${ex.sets}×${ex.targetValue}${
              ex.targetType === 'hold' ? 's' : ' reps'
            })`
        )
        .join(' · ');
      lines.push(`- **In Your Plan**: ${summary}`);
    }
    return { reply: lines.join('\n'), actions: [], actionSummaries: [] };
  }

  // 9. Contextual schedule & training review response
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  const todayIndex = new Date().getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const todayFocus = weekdaySchedule[todayIndex]?.focus ?? 'Full Body';
  const scheduleSummary = weekdayNames
    .map((day, i) => `${day}: ${weekdaySchedule[i as 0 | 1 | 2 | 3 | 4 | 5 | 6]?.focus ?? 'Rest'}`)
    .join(' · ');

  const recentLogs = Object.values(dayActivityLogs)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 3);

  const pinnedNotes = notes.filter((n) => n.pinned).slice(0, 2);
  const topExercises = exercises.slice(0, 4).map((ex) => {
    const unitLabel = ex.targetType === 'hold' ? `${ex.targetValue}s` : `${ex.targetValue} reps`;
    const loadLabel = ex.addedWeight > 0 ? ` (+${ex.addedWeight}${weightUnit})` : '';
    return `**${ex.name}** (${ex.progression}, ${ex.sets}×${unitLabel}${loadLabel})`;
  });

  const lines: string[] = [
    `**Today's Focus (${weekdayNames[todayIndex]}): ${todayFocus}** · Default rest **${defaultRestSeconds}s**`,
    `- **Weekly Split**: ${scheduleSummary}`,
  ];

  if (topExercises.length > 0) {
    lines.push(`- **Active Movements**: ${topExercises.join(', ')}`);
  }
  if (recentLogs.length > 0) {
    const logText = recentLogs
      .map((l) => `${l.activityName} (${l.durationMinutes ?? 30}m, ${l.intensity ?? 'Moderate'})`)
      .join(' · ');
    lines.push(`- **Recent Activity Logs**: ${logText}`);
  } else {
    lines.push(
      `- **Activity Balance**: No Cardio or Sports sessions logged yet—aim for 2 easy cardio or mobility days between heavy Push/Pull work.`
    );
  }
  if (pinnedNotes.length > 0) {
    lines.push(`- **Pinned Cues**: ${pinnedNotes.map((n) => n.title).join(' · ')}`);
  }
  lines.push(
    `- **Quick Commands You Can Try**: "add handstand hold 30s", "bump pull-ups to 5 sets", "set rest timer to 120s", "set Friday to Rest", or ask about a skill like muscle-ups, levers, or planche.`
  );

  return { reply: lines.join('\n'), actions: [], actionSummaries: [] };
}

export const CoachView: React.FC<CoachViewProps> = ({
  exercises,
  notes,
  weekdaySchedule,
  dayActivityLogs,
  weightUnit,
  defaultRestSeconds,
  messages,
  onUpdateMessages,
  onApplyActions,
  onTactile,
}) => {
  const [input, setInput] = useState('');
  const [includePlan, setIncludePlan] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const handleSend = async (promptText?: string) => {
    const question = (promptText ?? input).trim();
    if (!question || isLoading) return;

    onTactile('tap');
    setError(null);
    setFailedQuestion(null);
    if (!promptText) setInput('');

    const userMsg: CoachMessage = {
      id: `cm-${Date.now()}`,
      role: 'user',
      text: question,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onUpdateMessages(() => nextHistory);
    setIsLoading(true);

    try {
      const recentActivityLogs = Object.values(dayActivityLogs)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 14)
        .map((log) => ({
          dateKey: log.dateKey,
          focus: log.focus,
          activityName: log.activityName,
          durationMinutes: log.durationMinutes,
          intensity: log.intensity,
          completed: Boolean(log.completed),
          notes: log.notes,
        }));

      const appState = includePlan
        ? {
            weightUnit,
            defaultRestSeconds,
            weekdaySchedule,
            dayActivityLogs: recentActivityLogs,
            exercises: exercises.map((ex) => ({
              id: ex.id,
              name: ex.name,
              split: ex.split,
              progression: ex.progression || 'Bodyweight',
              sets: ex.sets,
              targetType: ex.targetType,
              targetValue: ex.targetValue,
              addedWeight: ex.addedWeight ?? 0,
            })),
            notes: notes.map((n) => ({
              id: n.id,
              title: n.title,
              body: n.body,
              split: n.split,
              pinned: Boolean(n.pinned),
            })),
          }
        : {
            weightUnit,
            defaultRestSeconds,
          };

      let resolvedReply: string | null = null;
      let resolvedActions: CoachAction[] = [];
      let resolvedSummaries: string[] = [];

      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (isOnline && !coachBackendUnavailable) {
        let serverValidationError: string | null = null;
        try {
          const res = await fetch('/api/coach/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
              appState,
            }),
          });

          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          const isStaticFallback =
            res.status === 404 ||
            res.status === 405 ||
            res.status === 501 ||
            contentType.includes('text/html') ||
            (!res.ok && !contentType.includes('application/json'));

          if (isStaticFallback) {
            coachBackendUnavailable = true;
          } else {
            const rawText = await res.text();
            let data: {
              reply?: string;
              actions?: CoachAction[];
              actionSummaries?: string[];
              error?: string;
              code?: string;
            } = {};
            try {
              data = rawText ? (JSON.parse(rawText) as typeof data) : {};
            } catch {
              data = {};
            }

            if (res.ok && data.reply) {
              resolvedReply = data.reply;
              resolvedActions = Array.isArray(data.actions) ? data.actions : [];
              resolvedSummaries = Array.isArray(data.actionSummaries) ? data.actionSummaries : [];
            } else if (!res.ok && (res.status < 500 || data.code === 'MISSING_API_KEY') && data.error) {
              serverValidationError = data.error;
            }
          }
        } catch {
          // Network or iOS Safari "Load failed" error — fall back cleanly to on-device coach
        }

        if (serverValidationError) {
          throw new Error(serverValidationError);
        }
      }

      if (!resolvedReply) {
        const local = buildLocalCoachResponse({
          question,
          exercises,
          notes,
          weekdaySchedule,
          dayActivityLogs,
          weightUnit,
          defaultRestSeconds,
        });
        resolvedReply = local.reply;
        resolvedActions = local.actions;
        resolvedSummaries = local.actionSummaries;
      }

      if (resolvedActions.length > 0) {
        onApplyActions(resolvedActions);
      }

      onTactile('complete');
      const replyMsg: CoachMessage = {
        id: `cm-${Date.now() + 1}`,
        role: 'model',
        text: resolvedReply,
        actionSummaries: resolvedSummaries.length > 0 ? resolvedSummaries : undefined,
        createdAt: new Date().toISOString(),
      };
      onUpdateMessages((prev) => [...prev, replyMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to send question.';
      setError(msg);
      setFailedQuestion(question);
      onUpdateMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      if (!promptText) setInput(question);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    onTactile('tap');
    setError(null);
    setFailedQuestion(null);
    onUpdateMessages(() => []);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Calisthenics AI</p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Training Coach</h2>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        )}
      </div>

      {/* Context Toggle */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900 dark:text-white">Sync schedule, logs &amp; skills</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Shares weekday plan, {exercises.length} movements, {notes.length} cues &amp; activity logs
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={includePlan}
          aria-label="Sync exercises, timer, and skill cues with AI coach"
          onClick={() => {
            onTactile('tap');
            setIncludePlan((v) => !v);
          }}
          className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
            includePlan ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
              includePlan ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Conversation or Starter Questions */}
      {messages.length === 0 ? (
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ask questions or update your training directly
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Ask for calisthenics advice or tell the coach to add movements, adjust sets/holds, start timers, level up exercises, or save skill cues.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80 pt-1">
            {STARTER_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleSend(q)}
                className="w-full min-h-[48px] py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-[#007AFF] dark:hover:text-[#0A84FF] transition-colors flex items-center justify-between gap-3"
              >
                <span>{q}</span>
                <ArrowUp className="w-4 h-4 rotate-45 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={
                    isUser
                      ? 'max-w-[85%] rounded-2xl rounded-br-md bg-[#007AFF] dark:bg-[#0A84FF] text-white px-4 py-3 text-sm leading-relaxed'
                      : 'w-full rounded-2xl rounded-bl-md bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-200 px-4 py-3.5 space-y-2.5'
                  }
                >
                  {isUser ? <p>{msg.text}</p> : renderFormattedText(msg.text)}

                  {!isUser && msg.actionSummaries && msg.actionSummaries.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Applied: {msg.actionSummaries.join(' · ')}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-md bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                Updating plan and preparing response...
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300"
        >
          <span className="leading-relaxed">{error}</span>
          {failedQuestion && (
            <button
              type="button"
              onClick={() => void handleSend(failedQuestion)}
              className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0 transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Question Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-2 flex items-center gap-2"
      >
        <label htmlFor="coach-question-input" className="sr-only">
          Ask or instruct the AI calisthenics coach
        </label>
        <input
          id="coach-question-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question or say 'add handstand hold 30s'..."
          disabled={isLoading}
          className="flex-1 min-h-[44px] px-3 bg-transparent text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          aria-label="Send message"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-40 disabled:hover:bg-[#007AFF] text-white transition-all shrink-0 active:scale-95"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </form>

      <div ref={endRef} />
    </div>
  );
};
