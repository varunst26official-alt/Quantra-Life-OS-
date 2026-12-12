import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Dumbbell,
  FastForward,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Zap,
} from 'lucide-react';
import { BottomSheetDrawer } from '@/components/ui/BottomSheetDrawer';
import { ExerciseDemoVisual } from '@/components/wellness/ExerciseDemoVisual';
import { ExerciseItem } from '@/services/adaptiveLifeEngine';
import { getExerciseGuide } from '@/services/exerciseGuides';
import { backgroundTimerManager } from '@/services/backgroundTimerService';
import { useAuthStore } from '@/stores/authStore';

function getDrawerProgressKey(userId: string | undefined, exerciseName: string): string {
  const today = new Date().toISOString().split('T')[0];
  const uid = userId || 'anon';
  const slug = exerciseName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  return `quantra_drawer_sets_${uid}_${today}_${slug}`;
}

export interface DrawerSetEntry {
  setNumber: number;
  weightKg: number;
  reps: number;
  done: boolean;
}

export interface InteractiveWorkoutDrawerProps {
  exercise: ExerciseItem | null;
  muscleGroup: string;
  defaultWeightKg?: number;
  onClose: () => void;
  onCompleteStrength: (payload: {
    exercise: ExerciseItem;
    muscleGroup: string;
    sets: Array<{ setNumber: number; weightKg: number; reps: number }>;
  }) => void;
  onCompleteCardio: (payload: {
    exercise: ExerciseItem;
    durationMinutes: number;
    elapsedSeconds: number;
  }) => void;
}

export function isCardioExercise(ex: ExerciseItem): boolean {
  const n = ex.name.toLowerCase();
  if (
    n.includes('lunge') ||
    n.includes('squat') ||
    n.includes('press') ||
    n.includes('deadlift') ||
    n.includes('curl')
  ) {
    return false;
  }
  const cardioKeywords = [
    'bike',
    'cycling',
    'walking',
    'treadmill',
    'running',
    'jog',
    'rowing machine',
    'air-bike',
    'swimming',
    'swim',
    'hiit',
    'boxing',
    'sprint',
    'jumping jack',
    'jump rope',
    'mountain climber',
    'recovery spin',
    'endurance ride',
  ];
  return cardioKeywords.some((kw) => n.includes(kw));
}

function parseSetCount(ex: ExerciseItem): number {
  if (Number.isFinite(ex.sets) && ex.sets > 0) {
    return Math.min(12, Math.max(1, Math.round(ex.sets)));
  }
  return 3;
}

function parseDefaultReps(repsStr: string): number {
  const match = repsStr.match(/(\d+)/);
  return match ? Math.max(1, Number(match[1])) : 10;
}

function parsePrescribedMinutes(repsStr: string): number {
  const match = repsStr.match(/(\d+)/);
  return match ? Math.max(1, Number(match[1])) : 20;
}

function parsePrescribedCardioSeconds(ex: ExerciseItem): number {
  const repsStr = ex.reps || '';
  const match = repsStr.match(/(\d+)/);
  const value = match ? Math.max(1, Number(match[1])) : 20;
  if (/(?:\bsec(?:ond)?s?\b|\d+\s*s\b)/i.test(repsStr)) {
    return Math.max(10, value * parseSetCount(ex));
  }
  return Math.max(60, value * 60);
}

function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const InteractiveWorkoutDrawer: React.FC<InteractiveWorkoutDrawerProps> = ({
  exercise,
  muscleGroup,
  defaultWeightKg = 10,
  onClose,
  onCompleteStrength,
  onCompleteCardio,
}) => {
  const isCardio = exercise ? isCardioExercise(exercise) : false;
  const cardioTargetSeconds = exercise ? parsePrescribedCardioSeconds(exercise) : 1200;

  // Cardio countdown timer state
  const [cardioRemainingSeconds, setCardioRemainingSeconds] = useState(cardioTargetSeconds);
  const [isCardioRunning, setIsCardioRunning] = useState(false);
  const [cardioCompleted, setCardioCompleted] = useState(false);

  // Strength set cards state
  const [sets, setSets] = useState<DrawerSetEntry[]>([]);

  // In-drawer Rest Timer state
  const [restSeconds, setRestSeconds] = useState<number | null>(null);
  const [isRestRunning, setIsRestRunning] = useState(false);
  const [restPreset, setRestPreset] = useState<number>(90);

  // Reset drawer state whenever a new exercise is opened
  useEffect(() => {
    if (!exercise) return;
    backgroundTimerManager.stopTimer(2001);
    backgroundTimerManager.stopTimer(2002);
    const targetSec = parsePrescribedCardioSeconds(exercise);
    setCardioRemainingSeconds(targetSec);
    setIsCardioRunning(false);
    setCardioCompleted(false);
    setRestSeconds(null);
    setIsRestRunning(false);

    const initialRest = exercise.restSec > 0 ? exercise.restSec : 90;
    setRestPreset(initialRest);

    const count = parseSetCount(exercise);
    const defaultReps = parseDefaultReps(exercise.reps);
    const n = exercise.name.toLowerCase();
    const isBodyweight =
      n.includes('plank') ||
      n.includes('push-up') ||
      n.includes('pushup') ||
      n.includes('bodyweight') ||
      n.includes('hollow') ||
      n.includes('deadbug') ||
      n.includes('superman') ||
      n.includes('stretch') ||
      n.includes('mobility');
    const weight = isBodyweight ? 0 : defaultWeightKg;
    const activeUid = useAuthStore.getState().user?.id;
    const storageKey = getDrawerProgressKey(activeUid, exercise.name);

    let restored: DrawerSetEntry[] | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as DrawerSetEntry[];
          if (Array.isArray(parsed) && parsed.length === count) {
            restored = parsed;
          }
        }
      } catch {
        // Ignore malformed storage
      }
    }

    setSets(
      restored ||
        Array.from({ length: count }, (_, idx) => ({
          setNumber: idx + 1,
          weightKg: weight,
          reps: defaultReps,
          done: false,
        }))
    );

    return () => {
      backgroundTimerManager.detachHandlers(2001);
      backgroundTimerManager.detachHandlers(2002);
    };
  }, [exercise, defaultWeightKg]);

  if (!exercise) return null;

  const completedSetsCount = sets.filter((s) => s.done).length;
  const allSetsDone = sets.length > 0 && completedSetsCount === sets.length;

  const startRestCountdown = (seconds: number) => {
    const safeSec = Math.max(1, Math.round(seconds));
    setRestPreset(safeSec);
    setRestSeconds(safeSec);
    setIsRestRunning(true);
    backgroundTimerManager.startCountdown({
      id: 2001,
      title: `🏋️ Rest: ${exercise.name}`,
      category: 'WORKOUT',
      totalSeconds: safeSec,
      onTick: (secondsLeft) => {
        setRestSeconds(secondsLeft);
      },
      onComplete: () => {
        setRestSeconds(0);
        setIsRestRunning(false);
      },
    });
  };

  const cardioElapsedSeconds = Math.max(0, cardioTargetSeconds - cardioRemainingSeconds);
  const cardioProgressPct =
    cardioTargetSeconds > 0
      ? Math.min(100, Math.round((cardioElapsedSeconds / cardioTargetSeconds) * 100))
      : 0;

  const handleToggleCardioTimer = () => {
    if (cardioCompleted) return;
    if (isCardioRunning) {
      setIsCardioRunning(false);
      backgroundTimerManager.pauseTimer(2002);
    } else {
      const startFrom = Math.max(1, cardioRemainingSeconds);
      setIsCardioRunning(true);
      backgroundTimerManager.startCountdown({
        id: 2002,
        title: `🔥 ${exercise.name}`,
        category: 'WORKOUT',
        totalSeconds: startFrom,
        onTick: (secondsLeft) => {
          setCardioRemainingSeconds(secondsLeft);
        },
        onComplete: () => {
          setCardioRemainingSeconds(0);
          setIsCardioRunning(false);
          setCardioCompleted(true);
        },
      });
    }
  };

  const handleResetCardioTimer = () => {
    setIsCardioRunning(false);
    setCardioRemainingSeconds(cardioTargetSeconds);
    setCardioCompleted(false);
    backgroundTimerManager.stopTimer(2002);
  };

  const persistSetsDraft = (nextSets: DrawerSetEntry[]) => {
    if (!exercise || typeof window === 'undefined') return;
    try {
      const uid = useAuthStore.getState().user?.id;
      window.localStorage.setItem(
        getDrawerProgressKey(uid, exercise.name),
        JSON.stringify(nextSets)
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUpdateSetField = (
    setNumber: number,
    field: 'weightKg' | 'reps',
    value: number
  ) => {
    setSets((prev) => {
      const next = prev.map((s) =>
        s.setNumber === setNumber
          ? { ...s, [field]: Number.isFinite(value) ? Math.max(0, value) : 0 }
          : s
      );
      persistSetsDraft(next);
      return next;
    });
  };

  const handleLogSet = (setNumber: number) => {
    setSets((prev) => {
      const next = prev.map((s) => (s.setNumber === setNumber ? { ...s, done: true } : s));
      persistSetsDraft(next);
      return next;
    });
    const defaultDuration = exercise.restSec > 0 ? exercise.restSec : restPreset || 90;
    startRestCountdown(defaultDuration);
  };

  const handleCompleteCardioClick = () => {
    if (!cardioCompleted) return;
    setIsCardioRunning(false);
    backgroundTimerManager.stopTimer(2002);
    const durationMinutes =
      cardioTargetSeconds > 0
        ? Math.max(1, Math.round(cardioTargetSeconds / 60))
        : parsePrescribedMinutes(exercise.reps);
    onCompleteCardio({
      exercise,
      durationMinutes,
      elapsedSeconds: cardioTargetSeconds,
    });
  };

  const handleCompleteStrengthClick = () => {
    if (!allSetsDone) return;
    setIsRestRunning(false);
    backgroundTimerManager.stopTimer(2001);
    if (typeof window !== 'undefined') {
      try {
        const uid = useAuthStore.getState().user?.id;
        window.localStorage.removeItem(getDrawerProgressKey(uid, exercise.name));
      } catch {
        // Ignore storage errors
      }
    }
    onCompleteStrength({
      exercise,
      muscleGroup,
      sets: sets.map((s) => ({
        setNumber: s.setNumber,
        weightKg: s.weightKg,
        reps: Math.max(1, s.reps),
      })),
    });
  };

  const footerContent = isCardio ? (
    <div className="flex items-center justify-between gap-3">
      <div
        className={`text-xs font-semibold ${
          cardioCompleted ? 'text-emerald-600 font-bold' : 'text-[#6f7c91]'
        }`}
        data-testid="cardio-footer-status"
      >
        {cardioCompleted
          ? 'Target duration completed!'
          : cardioElapsedSeconds > 0
            ? `Remaining: ${formatMMSS(cardioRemainingSeconds)}`
            : `Target: ${exercise.reps}`}
      </div>
      {cardioCompleted ? (
        <button
          type="button"
          data-testid="complete-cardio-btn"
          onClick={handleCompleteCardioClick}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer transition-all"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Complete &amp; Log Cardio</span>
        </button>
      ) : (
        <span
          data-testid="cardio-complete-locked-hint"
          className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-bold"
        >
          Complete timer to unlock
        </span>
      )}
    </div>
  ) : (
    <div className="flex items-center justify-between gap-3">
      <div className="text-xs font-bold text-[#6f7c91]" data-testid="sets-progress-text">
        {completedSetsCount} / {sets.length} sets logged
      </div>
      <button
        type="button"
        data-testid="complete-workout-btn"
        disabled={!allSetsDone}
        onClick={handleCompleteStrengthClick}
        className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all ${
          allSetsDone
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer'
            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
        }`}
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>Complete Workout</span>
      </button>
    </div>
  );

  return (
    <BottomSheetDrawer
      isOpen={Boolean(exercise)}
      onClose={onClose}
      modalId="interactive-workout-drawer"
      dataTestId="interactive-workout-drawer"
      title={exercise.name}
      subtitle={`${exercise.sets} × ${exercise.reps}${exercise.rpe ? ` · ${exercise.rpe}` : ''}`}
      icon={isCardio ? <Zap className="w-5 h-5" /> : <Dumbbell className="w-5 h-5" />}
      badge={
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
            isCardio
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rose-100 text-[#d45b73]'
          }`}
        >
          {isCardio ? 'Cardio' : muscleGroup}
        </span>
      }
      footer={footerContent}
      maxWidth="max-w-xl"
    >
      {/* Exercise Visual & Form Cues */}
      {(() => {
        const guide =
          exercise.description && exercise.howTo && exercise.howTo.length > 0
            ? { description: exercise.description, howTo: exercise.howTo }
            : getExerciseGuide(exercise.name, exercise.notes);
        return (
          <div className="p-4 rounded-2xl bg-[#faf8f5] border border-[#e8e0d1] space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <ExerciseDemoVisual
                exerciseName={exercise.name}
                size="lg"
                cues={exercise.notes ? [exercise.notes] : undefined}
              />
              <div className="space-y-1.5 text-center sm:text-left min-w-0">
                <div className="text-xs font-extrabold text-[#243047]">
                  Prescribed: {exercise.sets} × {exercise.reps}
                </div>
                {exercise.restSec > 0 && (
                  <div className="text-[11px] font-semibold text-[#6f7c91]">
                    Recommended rest: {exercise.restSec}s · {exercise.rpe}
                  </div>
                )}
                <p className="text-xs text-slate-700 leading-relaxed">{guide.description}</p>
                {exercise.notes && (
                  <p className="text-[11px] text-slate-500 italic">{exercise.notes}</p>
                )}
              </div>
            </div>
            <div className="pt-2 border-t border-[#e8e0d1]/70 space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#243047]">
                How to do it
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                {guide.howTo.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
              {((guide.commonMistakes && guide.commonMistakes.length > 0) ||
                guide.easierAlternatives?.length ||
                guide.lowImpactAlternative) && (
                <details className="pt-1.5 text-[11px] text-slate-600">
                  <summary className="cursor-pointer font-bold text-[#243047] select-none">
                    Common mistakes &amp; alternatives
                  </summary>
                  <div className="mt-1.5 space-y-1 pl-2 border-l-2 border-amber-300">
                    {guide.commonMistakes && guide.commonMistakes.length > 0 && (
                      <div>
                        <span className="font-bold text-slate-700">Avoid: </span>
                        {guide.commonMistakes.join(' · ')}
                      </div>
                    )}
                    {guide.lowImpactAlternative && (
                      <div>
                        <span className="font-bold text-emerald-700">Low-impact option: </span>
                        {guide.lowImpactAlternative.replace(/_/g, ' ')}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 italic">
                      Stop immediately if sharp pain, dizziness, or unusual symptoms occur.
                    </div>
                  </div>
                </details>
              )}
            </div>
          </div>
        );
      })()}

      {/* BRANCH 1: CARDIO TIMER */}
      {isCardio ? (
        <div
          data-testid="cardio-timer-panel"
          className="p-5 rounded-2xl bg-[#17365d] bg-gradient-to-br from-[#17365d] to-[#244a7a] text-white space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
              <Timer className="w-4 h-4" />
              {cardioCompleted ? 'Cardio Complete' : 'Cardio Countdown Timer'}
            </span>
            <span className="text-[11px] font-semibold text-sky-100">
              Target: {formatMMSS(cardioTargetSeconds)} ({exercise.reps})
            </span>
          </div>

          <div
            data-testid="cardio-timer-display"
            className="text-4xl sm:text-5xl font-mono font-black text-center tracking-tight py-2"
          >
            {formatMMSS(cardioRemainingSeconds)}
          </div>

          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${cardioProgressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-3">
            {!cardioCompleted && (
              <button
                type="button"
                data-testid="cardio-timer-toggle"
                onClick={handleToggleCardioTimer}
                className="px-5 py-2.5 rounded-xl bg-white text-[#17365d] hover:bg-sky-50 text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
              >
                {isCardioRunning ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{cardioElapsedSeconds > 0 ? 'Resume' : 'Start'}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              data-testid="cardio-timer-reset"
              onClick={handleResetCardioTimer}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      ) : (
        /* BRANCH 2: STRENGTH SET CARDS + IN-DRAWER REST TIMER */
        <div className="space-y-4">
          {/* In-Drawer Rest Timer */}
          <div
            data-testid="drawer-rest-timer"
            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-[#d45b73]" />
                <span className="text-xs font-extrabold text-[#243047]">Rest Timer</span>
                <span
                  data-testid="drawer-rest-timer-display"
                  className={`px-2.5 py-0.5 rounded-full font-mono text-xs font-black ${
                    isRestRunning
                      ? 'bg-[#d45b73] text-white'
                      : restSeconds === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {restSeconds !== null ? formatMMSS(restSeconds) : formatMMSS(restPreset)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {[60, 90, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    data-testid={`rest-preset-${sec}`}
                    onClick={() => startRestCountdown(sec)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      restPreset === sec && isRestRunning
                        ? 'bg-[#17365d] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="rest-add-15"
                  onClick={() => {
                    const nextSec = (restSeconds !== null ? restSeconds : restPreset) + 15;
                    startRestCountdown(nextSec);
                  }}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>15s</span>
                </button>
                <button
                  type="button"
                  data-testid="rest-skip-btn"
                  onClick={() => {
                    setIsRestRunning(false);
                    setRestSeconds(null);
                    backgroundTimerManager.stopTimer(2001);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <FastForward className="w-3 h-3" />
                  <span>Skip</span>
                </button>
              </div>
            </div>
          </div>

          {/* Individual Set Cards */}
          <div className="space-y-2.5" data-testid="drawer-set-cards">
            {sets.map((setItem) => (
              <div
                key={setItem.setNumber}
                data-testid={`drawer-set-card-${setItem.setNumber}`}
                className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  setItem.done
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-white border-[#e4e9f1]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold ${
                      setItem.done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-[#243047]'
                    }`}
                  >
                    {setItem.done ? <Check className="w-3.5 h-3.5" /> : setItem.setNumber}
                  </span>
                  <span className="text-xs font-extrabold text-[#243047]">
                    Set {setItem.setNumber}
                  </span>
                  {setItem.done && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                      Logged
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#6f7c91]">
                    <span>kg</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      aria-label={`Set ${setItem.setNumber} weight kg`}
                      data-testid={`set-${setItem.setNumber}-weight`}
                      value={setItem.weightKg}
                      onChange={(e) =>
                        handleUpdateSetField(
                          setItem.setNumber,
                          'weightKg',
                          Number(e.target.value)
                        )
                      }
                      className="w-16 px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#243047] text-center focus:outline-none focus:ring-2 focus:ring-[#d45b73]/30"
                    />
                  </label>

                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#6f7c91]">
                    <span>reps</span>
                    <input
                      type="number"
                      min={1}
                      aria-label={`Set ${setItem.setNumber} reps`}
                      data-testid={`set-${setItem.setNumber}-reps`}
                      value={setItem.reps}
                      onChange={(e) =>
                        handleUpdateSetField(
                          setItem.setNumber,
                          'reps',
                          Number(e.target.value)
                        )
                      }
                      className="w-16 px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#243047] text-center focus:outline-none focus:ring-2 focus:ring-[#d45b73]/30"
                    />
                  </label>

                  <button
                    type="button"
                    data-testid={`log-set-${setItem.setNumber}-btn`}
                    onClick={() => handleLogSet(setItem.setNumber)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all shrink-0 ${
                      setItem.done
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-[#d45b73] hover:bg-[#b8485e] text-white shadow-xs'
                    }`}
                  >
                    {setItem.done ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Done</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Log Set</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </BottomSheetDrawer>
  );
};
