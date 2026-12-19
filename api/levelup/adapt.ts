import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export default async function handler(req: { method?: string; body?: unknown }, res: { status: (code: number) => { json: (data: unknown) => void } }) {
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

  let body: {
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
  } = {};

  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as typeof body;
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as typeof body;
  }

  const ex = body.exercise;
  const achievable = Number(body.achievablePerSet);
  if (!ex || !ex.name || !Number.isFinite(achievable) || achievable < 0) {
    res.status(400).json({
      error: 'Please enter a valid number of reps or hold seconds per set.',
    });
    return;
  }

  const targetType = ex.targetType === 'hold' ? 'hold' : 'reps';
  const currentSets = clampInt(ex.sets, 1, 8, 4);
  const currentTarget = clampInt(ex.targetValue, 1, 600, targetType === 'hold' ? 15 : 8);
  const ladder =
    Array.isArray(ex.levelLadder) && ex.levelLadder.length >= 2
      ? ex.levelLadder.map((s) => String(s))
      : [String(ex.progression || ex.name)];
  const maxLevel = Math.max(2, ladder.length);
  const currentLevel = clampInt(ex.level, 1, maxLevel, 1);
  const weightUnit = body.weightUnit === 'lbs' ? 'lbs' : 'kg';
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
- If capacity is noticeably ABOVE the current target, make it HARDER: advance newLevel by 1 (if below maxLevel) and pick the next harder progression from the ladder (or add reasonable weight / harder rep target).
- If capacity is BELOW the current target, make it EASIER: step down newLevel by 1 (if above 1) or prescribe an easier progression / lower working target so they can complete clean quality sets.
- If capacity matches the target well, mark "calibrated" and fine-tune slightly for steady overload.
- Keep "reason" concise (1-2 short sentences) and "coachingCue" actionable (1 short sentence).`;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 25000, retryOptions: { attempts: 1 } },
  });

  const schema = {
    type: Type.OBJECT,
    properties: {
      direction: { type: Type.STRING, description: '"harder", "easier", or "calibrated"' },
      newName: { type: Type.STRING },
      newProgression: { type: Type.STRING },
      newLevel: { type: Type.INTEGER },
      newSets: { type: Type.INTEGER },
      newTargetType: { type: Type.STRING },
      newTargetValue: { type: Type.INTEGER },
      newAddedWeight: { type: Type.NUMBER },
      reason: { type: Type.STRING },
      coachingCue: { type: Type.STRING },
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
        httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } },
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

    res.status(200).json({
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
    res.status(500).json({ error: rawMessage.slice(0, 180) });
  }
}
