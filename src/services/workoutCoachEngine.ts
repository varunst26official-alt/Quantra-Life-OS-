import {
  EXERCISE_LIBRARY,
  ExerciseDifficulty,
  EquipmentRequirement,
  StructuredExerciseGuide,
  getExerciseGuideById,
  resolveExerciseGuide,
} from './exerciseGuides';
import type { ExerciseItem, WorkoutRoutineDay } from './adaptiveLifeEngine';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced' | 'unsure';

export interface CoachProfile {
  experienceLevel: ExperienceLevel;
  daysAvailable: number; // 2..7
  sessionDurationMin: number; // 20, 30, 45, 60
  excludedExercises: string[];
  hasPainOrRestriction: boolean;
  currentBlockWeek: 1 | 2 | 3 | 4;
}

export interface WorkoutFeedback {
  completedStatus: 'completed' | 'partial' | 'skipped';
  effort: 'easy' | 'about_right' | 'hard' | 'too_hard';
  painFlag: boolean;
  soreness?: 'low' | 'normal' | 'high';
  timestamp?: string;
  workoutName?: string;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  exerciseId?: string;
  sessionId?: string;
}

export interface PlanValidationResult {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export const DEFAULT_COACH_PROFILE: CoachProfile = {
  experienceLevel: 'beginner',
  daysAvailable: 5,
  sessionDurationMin: 45,
  excludedExercises: [],
  hasPainOrRestriction: false,
  currentBlockWeek: 1,
};

export function normalizeCoachProfile(partial?: Partial<CoachProfile>): CoachProfile {
  const exp = partial?.experienceLevel;
  const normalizedExp: ExperienceLevel =
    exp === 'beginner' || exp === 'intermediate' || exp === 'advanced' || exp === 'unsure'
      ? exp
      : 'beginner';
  const rawDays = Number(partial?.daysAvailable);
  const daysAvailable = Number.isFinite(rawDays)
    ? Math.max(2, Math.min(7, Math.round(rawDays)))
    : 5;
  const rawDur = Number(partial?.sessionDurationMin);
  const sessionDurationMin = Number.isFinite(rawDur)
    ? Math.max(20, Math.min(90, Math.round(rawDur)))
    : 45;
  const rawWeek = Number(partial?.currentBlockWeek);
  const currentBlockWeek: 1 | 2 | 3 | 4 =
    rawWeek === 2 || rawWeek === 3 || rawWeek === 4 ? rawWeek : 1;

  return {
    experienceLevel: normalizedExp,
    daysAvailable,
    sessionDurationMin,
    excludedExercises: Array.isArray(partial?.excludedExercises)
      ? partial.excludedExercises.map((s) => String(s).trim()).filter(Boolean)
      : [],
    hasPainOrRestriction: Boolean(partial?.hasPainOrRestriction),
    currentBlockWeek,
  };
}

function getEffectiveDifficultyCap(level: ExperienceLevel): ExerciseDifficulty[] {
  if (level === 'advanced') return ['beginner', 'intermediate', 'advanced'];
  if (level === 'intermediate') return ['beginner', 'intermediate'];
  // 'beginner' or 'unsure' -> conservative beginner-compatible programming
  return ['beginner'];
}

function isExerciseExcluded(
  exName: string,
  guide: StructuredExerciseGuide | undefined,
  excluded: string[]
): boolean {
  if (!excluded.length) return false;
  const lowerName = exName.toLowerCase();
  const canonical = guide?.canonicalName.toLowerCase() ?? '';
  const id = guide?.id.toLowerCase() ?? '';
  return excluded.some((term) => {
    const t = term.toLowerCase();
    return lowerName.includes(t) || canonical.includes(t) || id === t;
  });
}

function hasRequiredEquipment(
  guide: StructuredExerciseGuide | undefined,
  availableEquipment: EquipmentRequirement[]
): boolean {
  if (!guide) return true;
  if (!guide.equipmentRequired.length) return true;
  return guide.equipmentRequired.every((req) => availableEquipment.includes(req));
}

function findBestSubstitute(
  originalGuide: StructuredExerciseGuide | undefined,
  availableEquipment: EquipmentRequirement[],
  allowedDifficulties: ExerciseDifficulty[],
  excluded: string[],
  usedIds: Set<string>
): StructuredExerciseGuide | undefined {
  const candidates: StructuredExerciseGuide[] = [];

  if (originalGuide) {
    for (const altId of [
      ...(originalGuide.lowImpactAlternative ? [originalGuide.lowImpactAlternative] : []),
      ...originalGuide.easierAlternatives,
      ...originalGuide.harderAlternatives,
    ]) {
      const g = getExerciseGuideById(altId);
      if (g) candidates.push(g);
    }
    // Same movement pattern fallback
    for (const g of EXERCISE_LIBRARY) {
      if (g.movementPattern === originalGuide.movementPattern && g.id !== originalGuide.id) {
        candidates.push(g);
      }
    }
  }

  // Safe bodyweight/mobility fallback
  for (const g of EXERCISE_LIBRARY) {
    if (g.equipmentRequired.length === 0 || availableEquipment.some((eq) => g.equipmentRequired.includes(eq))) {
      candidates.push(g);
    }
  }

  for (const cand of candidates) {
    if (usedIds.has(cand.id)) continue;
    if (!cand.reviewed) continue;
    if (!allowedDifficulties.includes(cand.difficulty)) continue;
    if (!hasRequiredEquipment(cand, availableEquipment)) continue;
    if (isExerciseExcluded(cand.canonicalName, cand, excluded)) continue;
    return cand;
  }
  return undefined;
}

/**
 * Deterministic session duration estimator:
 * Warm-up (5m) + Working sets + Rest periods + Transitions (45s/exercise) + Cooldown (3m)
 * Rounded to nearest 5 minutes.
 */
export function estimateSessionDuration(exercises: ExerciseItem[], isRestDay = false): number {
  if (isRestDay || !exercises.length) return 0;

  let totalSec = 5 * 60; // warm-up
  exercises.forEach((ex, idx) => {
    const sets = Math.max(1, Number(ex.sets) || 1);
    const restSec = Math.max(0, Number(ex.restSec) || 0);
    const repsLower = String(ex.reps || '').toLowerCase();

    let singleSetSec = 40;
    const minMatch = repsLower.match(/(\d+)\s*min/);
    const secMatch = repsLower.match(/(\d+)\s*sec/);
    if (minMatch) {
      singleSetSec = Number(minMatch[1]) * 60;
    } else if (secMatch) {
      singleSetSec = Number(secMatch[1]);
    }

    totalSec += sets * singleSetSec + Math.max(0, sets - 1) * restSec;
    if (idx > 0) totalSec += 45; // setup & equipment transition
  });

  totalSec += 3 * 60; // cooldown
  const rawMinutes = totalSec / 60;
  return Math.max(10, Math.round(rawMinutes / 5) * 5);
}

export function getBlockPhaseLabel(
  week: 1 | 2 | 3 | 4,
  feedback?: WorkoutFeedback | null
): { title: string; summary: string } {
  if (feedback?.painFlag) {
    return {
      title: `Week ${week} · Safety Modification`,
      summary:
        'Volume and intensity are reduced conservatively due to reported discomfort. Stop any movement that causes sharp pain and consult a qualified healthcare professional if symptoms persist.',
    };
  }
  if (feedback?.effort === 'too_hard' || feedback?.soreness === 'high') {
    return {
      title: `Week ${week} · Recovery Adjustment`,
      summary:
        'Workload was held or reduced by ~20% based on your recent high effort/soreness feedback so you can recover cleanly.',
    };
  }
  if (feedback?.completedStatus === 'skipped') {
    return {
      title: `Week ${week} · Rescheduled (No Stacking)`,
      summary:
        'Missed sessions are never stacked onto later days—continuing cleanly with your next planned stimulus.',
    };
  }
  if (week === 1) {
    return {
      title: 'Week 1 · Baseline',
      summary: 'Conservative starting volume focused on repeatable technique and controlled effort.',
    };
  }
  if (week === 2) {
    return {
      title: 'Week 2 · Build',
      summary: 'Progressive build phase (+1 working set on primary lifts when recovery is solid).',
    };
  }
  if (week === 3) {
    return {
      title: 'Week 3 · Peak Build',
      summary: 'Sustained progressive overload with controlled RPE 7.5–8.5.',
    };
  }
  return {
    title: 'Week 4 · Consolidate / Deload',
    summary: 'Consolidation week reducing accessory volume to lock in gains and dissipate fatigue.',
  };
}

export function applyCoachConstraintsAndAdaptation(
  baseRoutines: WorkoutRoutineDay[],
  options: {
    profile?: Partial<CoachProfile>;
    availableEquipment: EquipmentRequirement[];
    lastFeedback?: WorkoutFeedback | null;
  }
): WorkoutRoutineDay[] {
  const profile = normalizeCoachProfile(options.profile);
  const allowedDiffs = getEffectiveDifficultyCap(profile.experienceLevel);
  const equip = options.availableEquipment;
  const feedback = options.lastFeedback ?? null;
  const phaseInfo = getBlockPhaseLabel(profile.currentBlockWeek, feedback);

  const shouldReduceVolume =
    profile.hasPainOrRestriction ||
    profile.currentBlockWeek === 4 ||
    feedback?.painFlag === true ||
    feedback?.effort === 'too_hard' ||
    feedback?.soreness === 'high';

  const shouldProgressOneVar =
    !shouldReduceVolume &&
    (profile.currentBlockWeek === 2 || profile.currentBlockWeek === 3) &&
    feedback?.effort !== 'hard' &&
    feedback?.completedStatus !== 'skipped';

  // Determine which day indices are active training vs rest/optional recovery.
  // Always guarantee at least 1 genuine full rest day (Sunday, index 6) unless user explicitly sets 7,
  // and even on 7 days keep Sunday as Optional Light Recovery / Full Rest choice.
  const activeCount = Math.min(profile.daysAvailable, 6);
  const activeDaySlots = new Set<number>();
  if (activeCount === 2) {
    activeDaySlots.add(0); // Mon
    activeDaySlots.add(3); // Thu
  } else if (activeCount === 3) {
    activeDaySlots.add(0); // Mon
    activeDaySlots.add(2); // Wed
    activeDaySlots.add(4); // Fri
  } else if (activeCount === 4) {
    activeDaySlots.add(0);
    activeDaySlots.add(1);
    activeDaySlots.add(3);
    activeDaySlots.add(4);
  } else if (activeCount === 5) {
    activeDaySlots.add(0);
    activeDaySlots.add(1);
    activeDaySlots.add(2);
    activeDaySlots.add(4);
    activeDaySlots.add(5);
  } else {
    for (let i = 0; i < 6; i++) activeDaySlots.add(i);
  }

  return baseRoutines.map((day, dayIdx) => {
    const isSunday = dayIdx === 6;
    const isScheduledTrainingDay = activeDaySlots.has(dayIdx);

    if (!isScheduledTrainingDay) {
      const isOptionalRecovery = isSunday && profile.daysAvailable === 7;
      const dayLabel = day.dayName.split('—')[0].trim();
      if (!isOptionalRecovery) {
        return {
          ...day,
          dayName: `${dayLabel} — Full Rest Day`,
          focusTitle: 'Complete Rest & Muscle Recovery',
          durationMin: 0,
          targetIntensity: 'Rest (No mandatory workout)',
          isRestDay: true,
          isOptionalRecovery: false,
          coachReason:
            'Scheduled full rest day so muscle tissue and your nervous system recover before the next training block.',
          blockPhaseLabel: phaseInfo.title,
          exercises: [],
        };
      }
      return {
        ...day,
        dayName: `${dayLabel} — Optional Light Recovery`,
        focusTitle: 'Optional Light Mobility / Easy Walk',
        durationMin: 15,
        targetIntensity: 'RPE 4–5 (Optional · Rest is equally valid)',
        isRestDay: false,
        isOptionalRecovery: true,
        coachReason:
          'Optional low-intensity movement. Taking full rest is always a valid choice if you feel fatigued.',
        blockPhaseLabel: phaseInfo.title,
        exercises: day.exercises.slice(0, 1).map((ex) => {
          const g = getExerciseGuideById('mobility_flow');
          return {
            ...ex,
            id: g?.id ?? 'mobility_flow',
            name: g?.canonicalName ?? ex.name,
            sets: 1,
            reps: '10–15 mins gentle',
            restSec: 0,
            rpe: 'RPE 4–5',
            description: g?.description ?? ex.description,
            howTo: g?.howTo ?? ex.howTo,
          };
        }),
      };
    }

    // Filter, substitute, and adapt exercises for this training day
    const usedIds = new Set<string>();
    const adaptedExercises: ExerciseItem[] = [];

    for (const ex of day.exercises) {
      const resolved = resolveExerciseGuide(ex.name);
      const needsSub =
        !resolved ||
        !resolved.reviewed ||
        !allowedDiffs.includes(resolved.difficulty) ||
        !hasRequiredEquipment(resolved, equip) ||
        isExerciseExcluded(ex.name, resolved, profile.excludedExercises);

      let chosenGuide = resolved;
      let finalName = ex.name;

      if (needsSub) {
        const sub = findBestSubstitute(
          resolved,
          equip,
          allowedDiffs,
          profile.excludedExercises,
          usedIds
        );
        if (!sub) continue; // skip if no safe substitute exists
        chosenGuide = sub;
        finalName = sub.canonicalName;
      }

      if (chosenGuide) {
        if (usedIds.has(chosenGuide.id)) continue; // prevent duplicate exercise IDs in one session
        usedIds.add(chosenGuide.id);
      }

      let sets = Math.max(1, Number(ex.sets) || 1);
      if (shouldReduceVolume && sets > 1) {
        sets = Math.max(1, sets - 1);
      } else if (shouldProgressOneVar && adaptedExercises.length < 2 && sets < 5 && chosenGuide?.category === 'strength') {
        sets = sets + 1;
      }

      // Beginner intensity cap (no RPE 9-10 defaults)
      let rpe = ex.rpe;
      if (profile.experienceLevel === 'beginner' || profile.experienceLevel === 'unsure') {
        if (/9|10/.test(rpe)) rpe = 'RPE 7';
      }

      adaptedExercises.push({
        ...ex,
        id: chosenGuide?.id,
        name: finalName,
        sets,
        rpe,
        description: chosenGuide?.description ?? ex.description,
        howTo: chosenGuide?.howTo ?? ex.howTo,
        commonMistakes: chosenGuide?.commonMistakes,
        coachingCues: chosenGuide?.coachingCues,
        easierAlternativeName: chosenGuide?.easierAlternatives?.[0]
          ? getExerciseGuideById(chosenGuide.easierAlternatives[0])?.canonicalName
          : undefined,
        lowImpactAlternativeName: chosenGuide?.lowImpactAlternative
          ? getExerciseGuideById(chosenGuide.lowImpactAlternative)?.canonicalName
          : undefined,
        equipmentRequired: chosenGuide?.equipmentRequired,
        difficulty: chosenGuide?.difficulty,
      });
    }

    // Trim exercises/sets if estimated duration exceeds user's selected sessionDurationMin + 10
    let estDuration = estimateSessionDuration(adaptedExercises, false);
    while (estDuration > profile.sessionDurationMin + 10 && adaptedExercises.length > 2) {
      adaptedExercises.pop();
      estDuration = estimateSessionDuration(adaptedExercises, false);
    }

    return {
      ...day,
      durationMin: estDuration,
      isRestDay: false,
      isOptionalRecovery: false,
      blockPhaseLabel: phaseInfo.title,
      coachReason: `${phaseInfo.summary} Estimated ~${estDuration} min including warm-up, rest, transitions, and cooldown.`,
      exercises: adaptedExercises,
    };
  });
}

export function validateWorkoutPlan(
  routines: WorkoutRoutineDay[],
  profile: CoachProfile,
  availableEquipment: EquipmentRequirement[]
): PlanValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const allowedDiffs = getEffectiveDifficultyCap(profile.experienceLevel);

  let trainingDays = 0;
  let restOrRecoveryDays = 0;

  routines.forEach((day, idx) => {
    const sessionId = `day_${idx}_${day.dayName}`;
    if (day.isRestDay || day.isOptionalRecovery) {
      restOrRecoveryDays++;
    } else {
      trainingDays++;
    }

    const seenIds = new Set<string>();
    for (const ex of day.exercises) {
      const guide = (ex.id ? getExerciseGuideById(ex.id) : undefined) ?? resolveExerciseGuide(ex.name);
      if (!guide) {
        errors.push({
          code: 'MISSING_GUIDE',
          severity: 'error',
          message: `Exercise "${ex.name}" has no matching validated guide.`,
          sessionId,
        });
        continue;
      }

      if (seenIds.has(guide.id)) {
        errors.push({
          code: 'DUPLICATE_EXERCISE',
          severity: 'error',
          message: `Duplicate exercise "${guide.canonicalName}" in ${day.dayName}.`,
          exerciseId: guide.id,
          sessionId,
        });
      }
      seenIds.add(guide.id);

      if (!hasRequiredEquipment(guide, availableEquipment)) {
        errors.push({
          code: 'MISSING_EQUIPMENT',
          severity: 'error',
          message: `"${guide.canonicalName}" requires unavailable equipment (${guide.equipmentRequired.join(', ')}).`,
          exerciseId: guide.id,
          sessionId,
        });
      }

      if (isExerciseExcluded(ex.name, guide, profile.excludedExercises)) {
        errors.push({
          code: 'EXCLUDED_EXERCISE',
          severity: 'error',
          message: `Excluded exercise "${ex.name}" appeared in ${day.dayName}.`,
          exerciseId: guide.id,
          sessionId,
        });
      }

      if (!allowedDiffs.includes(guide.difficulty)) {
        errors.push({
          code: 'DIFFICULTY_EXCEEDED',
          severity: 'error',
          message: `"${guide.canonicalName}" (${guide.difficulty}) exceeds user level (${profile.experienceLevel}).`,
          exerciseId: guide.id,
          sessionId,
        });
      }

      if (ex.sets < 1 || !ex.reps || ex.restSec < 0) {
        errors.push({
          code: 'INVALID_PRESCRIPTION',
          severity: 'error',
          message: `Invalid sets/reps/rest on "${ex.name}".`,
          exerciseId: guide.id,
          sessionId,
        });
      }
    }

    if (!day.isRestDay && !day.isOptionalRecovery && day.durationMin > profile.sessionDurationMin + 15) {
      warnings.push({
        code: 'DURATION_OVER_TARGET',
        severity: 'warning',
        message: `${day.dayName} (~${day.durationMin}m) exceeds target ${profile.sessionDurationMin}m.`,
        sessionId,
      });
    }
  });

  if (restOrRecoveryDays === 0 && trainingDays === 7) {
    errors.push({
      code: 'NO_RECOVERY_DAY',
      severity: 'error',
      message: 'Weekly schedule must include at least one rest or optional light recovery day.',
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}
