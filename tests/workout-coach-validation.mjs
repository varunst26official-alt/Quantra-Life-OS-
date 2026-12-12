import assert from 'node:assert/strict';
import {
  EXERCISE_LIBRARY,
  getExerciseGuide,
  getExerciseGuideById,
  resolveExerciseGuide,
} from '../node_modules/.tmp-coach-bundle.mjs';
import {
  WORKOUT_STYLE_OPTIONS,
  computeAdaptiveBlueprint,
} from '../node_modules/.tmp-engine-bundle.mjs';
import {
  estimateSessionDuration,
} from '../node_modules/.tmp-coach-engine.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. Exercise library integrity
test('Unique IDs and canonical names in EXERCISE_LIBRARY', () => {
  const ids = new Set();
  const names = new Set();
  const descriptions = new Set();
  for (const g of EXERCISE_LIBRARY) {
    assert.ok(!ids.has(g.id), `Duplicate ID: ${g.id}`);
    ids.add(g.id);
    assert.ok(!names.has(g.canonicalName.toLowerCase()), `Duplicate canonicalName: ${g.canonicalName}`);
    names.add(g.canonicalName.toLowerCase());
    assert.ok(!descriptions.has(g.description), `Duplicated description on ${g.id}`);
    descriptions.add(g.description);
    assert.ok(g.instructions.setup.length > 0, `Missing setup on ${g.id}`);
    assert.ok(g.instructions.execution.length > 0, `Missing execution on ${g.id}`);
    assert.equal(g.reviewed, true, `Unreviewed guide in library: ${g.id}`);
    for (const alt of [...g.easierAlternatives, ...g.harderAlternatives]) {
      assert.ok(getExerciseGuideById(alt), `Invalid alternative ID "${alt}" in ${g.id}`);
    }
    if (g.lowImpactAlternative) {
      assert.ok(
        getExerciseGuideById(g.lowImpactAlternative),
        `Invalid lowImpactAlternative "${g.lowImpactAlternative}" in ${g.id}`
      );
    }
  }
});

// 2. Section 2.1 regression checks
test('Section 2.1: Seated Hamstring Leg Curl is hamstring machine, not bicep curl', () => {
  const g = getExerciseGuide('Seated Hamstring Leg Curls');
  assert.equal(g.id, 'seated_hamstring_leg_curl');
  assert.ok(g.description.toLowerCase().includes('hamstring'));
  assert.ok(!g.howTo.join(' ').toLowerCase().includes('bicep'));
});

test('Section 2.1: Incline Dumbbell Bicep Curl is bicep curl, not chest press', () => {
  const g = getExerciseGuide('Incline Dumbbell Bicep Curl');
  assert.equal(g.id, 'incline_dumbbell_bicep_curl');
  assert.ok(g.description.toLowerCase().includes('bicep'));
  assert.ok(!g.howTo.join(' ').toLowerCase().includes('upper chest'));
});

test('Section 2.1: Rowing Machine and Air Bike have distinct guides from Stationary Bike', () => {
  const row = getExerciseGuide('Rowing Machine (Ergometer)');
  const air = getExerciseGuide('Air-Bike / Assault Bike');
  const bike = getExerciseGuide('Stationary / Fitness Bike');
  assert.equal(row.id, 'rowing_machine');
  assert.equal(air.id, 'air_bike');
  assert.equal(bike.id, 'stationary_fitness_bike');
  assert.notEqual(row.description, bike.description);
  assert.notEqual(air.description, bike.description);
});

test('Section 2.1: Standing Calf Raises has calf-specific instructions', () => {
  const g = getExerciseGuide('Standing Calf Raises');
  assert.equal(g.id, 'standing_calf_raises');
  assert.ok(g.description.toLowerCase().includes('calf'));
});

test('Section 2.1: Pike Push-Ups and standard Push-Ups have distinct guides', () => {
  const pike = getExerciseGuide('Pike Push-Ups (Shoulder Focus)');
  const push = getExerciseGuide('Push-Ups (Knee or Full)');
  assert.equal(pike.id, 'pike_push_ups');
  assert.equal(push.id, 'push_ups');
  assert.notEqual(pike.description, push.description);
});

test('Section 2.1: Dead Bug and Plank have distinct guides', () => {
  const deadbug = getExerciseGuide('Dead Bug');
  const plank = getExerciseGuide('Core Plank & Isometric Hold');
  assert.equal(deadbug.id, 'dead_bug');
  assert.equal(plank.id, 'core_plank');
  assert.notEqual(deadbug.description, plank.description);
});

test('Section 2.1: Dumbbell Thrusters describes squat + overhead press', () => {
  const g = getExerciseGuide('Dumbbell Thrusters');
  assert.equal(g.id, 'dumbbell_thrusters');
  const full = `${g.description} ${g.howTo.join(' ')}`.toLowerCase();
  assert.ok(full.includes('squat') && full.includes('overhead'));
});

// 3. Plan Matrix Validation across all 4 styles, levels, days (2..7), durations (20..60)
test('Plan Matrix: 4 styles x 3 levels x days(2..7) x durations(20..60) all pass validation', () => {
  const levels = ['beginner', 'intermediate', 'advanced'];
  const daysList = [2, 3, 4, 5, 6, 7];
  const durations = [20, 30, 45, 60];

  for (const style of WORKOUT_STYLE_OPTIONS) {
    for (const experienceLevel of levels) {
      for (const daysAvailable of daysList) {
        for (const sessionDurationMin of durations) {
          const bp = computeAdaptiveBlueprint({
            weightKg: 70,
            heightCm: 170,
            age: 30,
            gender: 'MALE',
            fitnessGoal: 'FAT_LOSS',
            intensityLevel: 'MODERATE_FITNESS',
            workoutStyle: style.id,
            homeEquipment: ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT', 'BARBELL_MACHINES'],
            coachProfile: {
              experienceLevel,
              daysAvailable,
              sessionDurationMin,
              excludedExercises: ['burpee'],
              hasPainOrRestriction: false,
              currentBlockWeek: 1,
            },
          });
          assert.equal(
            bp.planValidation?.isValid,
            true,
            `Validation failed for ${style.id}/${experienceLevel}/${daysAvailable}d/${sessionDurationMin}m: ${JSON.stringify(bp.planValidation?.errors)}`
          );
          const restOrRec = bp.routines.filter((r) => r.isRestDay || r.isOptionalRecovery).length;
          assert.ok(restOrRec >= 1, `Expected >= 1 rest/recovery day for ${style.id}/${daysAvailable}d`);
        }
      }
    }
  }
});

// 4. Exclusions, equipment constraints, and feedback adaptation
test('Excluded exercises never appear and pain/too_hard reduces sets', () => {
  const base = computeAdaptiveBlueprint({
    workoutStyle: 'HOME_GYM',
    homeEquipment: ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT'],
    coachProfile: {
      experienceLevel: 'intermediate',
      daysAvailable: 4,
      sessionDurationMin: 45,
      excludedExercises: ['goblet squat'],
      currentBlockWeek: 2,
    },
  });

  for (const day of base.routines) {
    for (const ex of day.exercises) {
      assert.ok(!ex.name.toLowerCase().includes('goblet squat'), 'Excluded exercise appeared');
    }
  }

  const adapted = computeAdaptiveBlueprint({
    workoutStyle: 'HOME_GYM',
    homeEquipment: ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT'],
    coachProfile: {
      experienceLevel: 'intermediate',
      daysAvailable: 4,
      sessionDurationMin: 45,
      excludedExercises: ['goblet squat'],
      currentBlockWeek: 2,
    },
    lastWorkoutFeedback: {
      completedStatus: 'partial',
      effort: 'too_hard',
      painFlag: true,
    },
  });

  const baseFirstSets = base.routines[0].exercises[0].sets;
  const adaptedFirstSets = adapted.routines[0].exercises[0].sets;
  assert.ok(adaptedFirstSets <= baseFirstSets, 'Pain/too_hard must hold or reduce sets');
  assert.ok(adapted.routines[0].coachReason?.toLowerCase().includes('discomfort') || adapted.routines[0].coachReason?.toLowerCase().includes('safety'));
});

test('Deterministic duration estimator handles rest days and active workouts', () => {
  assert.equal(estimateSessionDuration([], true), 0);
  const mins = estimateSessionDuration([
    { name: 'Flat Dumbbell Press', sets: 3, reps: '10', restSec: 60, rpe: 'RPE 7', notes: '' },
    { name: 'Goblet Squat', sets: 3, reps: '12', restSec: 60, rpe: 'RPE 7', notes: '' },
  ]);
  assert.ok(mins >= 10 && mins % 5 === 0);
});

console.log(`\nAll ${passed} coach validation & matrix tests passed!`);
