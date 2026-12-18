import React, { useMemo, useState } from 'react';
import { Pin, Plus, Search, TrendingUp } from 'lucide-react';
import { formatDateKey } from '../data/defaults';
import type {
  CalisthenicsExercise,
  CalisthenicsSplit,
  DayActivityLog,
  TimedWorkoutSession,
  WorkoutNote,
} from '../types/cadence';
import { computeWeeklyXpAndVolumeTrend } from '../utils/xpSystem';

interface HistoryViewProps {
  exercises: CalisthenicsExercise[];
  sessions: TimedWorkoutSession[];
  notes: WorkoutNote[];
  dayActivityLogs: Record<string, DayActivityLog>;
  dailySetGoal: number;
  onOpenNewNote: () => void;
  onEditNote: (note: WorkoutNote) => void;
  onTogglePin: (id: string) => void;
}

const SPLITS: ('All' | CalisthenicsSplit)[] = ['All', 'Push', 'Pull', 'Skills', 'Legs & Core'];

function formatRelativeTime(iso: string): string {
  const diffMins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.max(1, Math.round(diffHours / 24));
  return `${diffDays}d ago`;
}

function getWeekdayFromDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 'Day';
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'long' });
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  exercises,
  sessions,
  notes,
  dayActivityLogs,
  dailySetGoal,
  onOpenNewNote,
  onEditNote,
  onTogglePin,
}) => {
  const [query, setQuery] = useState('');
  const [split, setSplit] = useState<'All' | CalisthenicsSplit>('All');

  const stats = useMemo(() => {
    let totalReps = 0;
    let totalHoldSeconds = 0;
    const activeDates = new Set<string>();

    for (const ex of exercises) {
      for (const [dateKey, indices] of Object.entries(ex.completedSetsByDate)) {
        if (indices.length > 0) {
          activeDates.add(dateKey);
          if (ex.targetType === 'reps') {
            totalReps += indices.length * ex.targetValue;
          } else {
            totalHoldSeconds += indices.length * ex.targetValue;
          }
        }
      }
    }

    for (const log of Object.values(dayActivityLogs)) {
      if (log.completed) {
        activeDates.add(log.dateKey);
      }
    }

    const today = new Date();
    const todayKey = formatDateKey(today);
    let currentStreak = 0;
    let offset = activeDates.has(todayKey) ? 0 : -1;
    while (true) {
      const dt = new Date(today);
      dt.setDate(today.getDate() + offset);
      if (!activeDates.has(formatDateKey(dt))) break;
      currentStreak += 1;
      offset -= 1;
    }

    return {
      activeDays: activeDates.size,
      currentStreak,
      totalReps,
      totalHoldSeconds,
    };
  }, [exercises, dayActivityLogs]);

  const weeklyTrend = useMemo(
    () =>
      computeWeeklyXpAndVolumeTrend({
        exercises,
        sessions,
        dayActivityLogs,
        dailySetGoal,
        days: 7,
      }),
    [exercises, sessions, dayActivityLogs, dailySetGoal]
  );

  const weeklyTotals = useMemo(() => {
    const totalXp = weeklyTrend.reduce((sum, d) => sum + d.xpEarned, 0);
    const totalSets = weeklyTrend.reduce((sum, d) => sum + d.setsCompleted, 0);
    const maxXp = Math.max(100, ...weeklyTrend.map((d) => d.xpEarned));
    return { totalXp, totalSets, maxXp };
  }, [weeklyTrend]);

  const completedActivities = useMemo(() => {
    return Object.values(dayActivityLogs)
      .filter((log) => log.completed)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);
  }, [dayActivityLogs]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => (split === 'All' ? true : n.split === split))
      .filter((n) => (!q ? true : n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [notes, split, query]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Skill Journal</p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">History &amp; Cues</h2>
        </div>

        <button
          type="button"
          onClick={onOpenNewNote}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-medium transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Add Cue</span>
        </button>
      </div>

      {/* Cumulative Calisthenics Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Streak</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.currentStreak}d
          </p>
        </div>
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Active Days</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.activeDays}
          </p>
        </div>
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Total Reps</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.totalReps.toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Hold Time</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.totalHoldSeconds}s
          </p>
        </div>
      </div>

      {/* Weekly XP & Volume Trend */}
      <section
        aria-label="Weekly XP and Volume Trend"
        className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              7-Day XP &amp; Volume Trend
            </h3>
          </div>
          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <span className="font-bold text-slate-900 dark:text-white">
              +{weeklyTotals.totalXp.toLocaleString()} XP
            </span>
            {' · '}
            <span>{weeklyTotals.totalSets} sets</span>
          </p>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end pt-1">
          {weeklyTrend.map((day) => {
            const heightPct =
              day.xpEarned > 0 ? Math.max(12, Math.round((day.xpEarned / weeklyTotals.maxXp) * 100)) : 4;
            return (
              <div
                key={day.dateKey}
                aria-label={`${day.dayShort}: ${day.xpEarned} XP, ${day.setsCompleted} sets`}
                title={`${day.dayShort}: +${day.xpEarned} XP · ${day.setsCompleted} sets`}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 h-3.5 leading-none">
                  {day.xpEarned > 0 ? day.xpEarned : ''}
                </span>
                <div className="w-full h-24 rounded-lg bg-slate-100 dark:bg-[#1D2330] flex items-end overflow-hidden p-0.5">
                  <div
                    className={`w-full rounded-md transition-all duration-300 ${
                      day.xpEarned === 0
                        ? 'bg-slate-200/80 dark:bg-slate-700/60'
                        : day.isToday
                          ? 'bg-[#007AFF] dark:bg-[#0A84FF]'
                          : 'bg-emerald-500 dark:bg-emerald-400'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    day.isToday
                      ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {day.dayShort}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 leading-none">
                  {day.setsCompleted > 0 ? `${day.setsCompleted}s` : day.hasActivity ? 'Act' : '–'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {completedActivities.length > 0 && (
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Cardio, Sports &amp; Recovery Logs
            </h3>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
              {completedActivities.length}
            </span>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {completedActivities.map((log) => (
              <li key={log.dateKey} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {log.activityName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {getWeekdayFromDateKey(log.dateKey)} · {log.focus}
                    {log.durationMinutes ? ` · ${log.durationMinutes}m` : ''}
                    {log.focus !== 'Rest' && log.intensity ? ` · ${log.intensity}` : ''}
                    {log.notes ? ` · ${log.notes}` : ''}
                  </p>
                </div>
                <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                  {formatRelativeTime(log.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skill cues or progressions"
          aria-label="Search skill cues"
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#007AFF] focus:outline-none"
        />
      </div>

      {/* Split Filter */}
      <div className="grid grid-cols-5 gap-1 p-1 bg-slate-200/70 dark:bg-[#151922] border border-transparent dark:border-slate-800/80 rounded-xl">
        {SPLITS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSplit(s)}
            className={`min-h-[38px] px-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
              split === s
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {s === 'Legs & Core' ? 'Legs/Core' : s}
          </button>
        ))}
      </div>

      {/* Notes List */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
        {filteredNotes.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No skill cues yet</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Record form cues, lever progressions, or handstand balance notes.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredNotes.map((note) => (
              <li key={note.id} className="flex items-start gap-2 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => onEditNote(note)}
                  className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#007AFF] rounded-lg"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{note.title}</p>
                  {note.body && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {note.body}
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
                    {note.split} · {note.pinned ? 'Pinned · ' : ''}
                    {formatRelativeTime(note.updatedAt)}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onTogglePin(note.id)}
                  aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                  className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                    note.pinned
                      ? 'text-[#007AFF] dark:text-[#0A84FF]'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }`}
                >
                  <Pin className={`w-4 h-4 ${note.pinned ? 'fill-current' : ''}`} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
