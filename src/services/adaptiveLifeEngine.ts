/**
 * LifeOS Adaptive Intelligence Engine
 * Grounded in peer-reviewed sports science, clinical nutrition (Mifflin-St Jeor, TDEE,
 * macronutrient partitioning), and quantitative financial allocation algorithms.
 */

import { getExerciseGuide, EquipmentRequirement, ExerciseDifficulty } from './exerciseGuides';
import {
  applyCoachConstraintsAndAdaptation,
  normalizeCoachProfile,
  validateWorkoutPlan,
  CoachProfile,
  WorkoutFeedback,
  PlanValidationResult,
} from './workoutCoachEngine';

export type WorkoutStyle =
  | 'HOME_GYM'
  | 'COMMERCIAL_GYM'
  | 'BODYWEIGHT_FLOOR'
  | 'CARDIO_CONDITIONING';

export type HomeEquipmentId =
  | 'DUMBBELLS'
  | 'ADJUSTABLE_BENCH'
  | 'FITNESS_BIKE'
  | 'FLOOR_MAT'
  | 'BARBELL_MACHINES';

export const WORKOUT_STYLE_OPTIONS: Array<{
  id: WorkoutStyle;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'HOME_GYM',
    label: 'Home Gym: Dumbbells + Adjustable Bench + Fitness Bike + Floor',
    shortLabel: 'Home Gym (DB + Bench + Bike)',
    description: '7-day progressive plan using 3 pairs of dumbbells, multi-angle bench, floor work & stationary bike',
  },
  {
    id: 'COMMERCIAL_GYM',
    label: 'Commercial Full Gym',
    shortLabel: 'Commercial Full Gym',
    description: 'Full barbell, cable, machine, and free-weight hypertrophy & strength split',
  },
  {
    id: 'BODYWEIGHT_FLOOR',
    label: 'Bodyweight / Floor Only',
    shortLabel: 'Bodyweight / Floor',
    description: 'Zero-equipment calisthenics, floor squats, push-ups, lunges, and core circuits',
  },
  {
    id: 'CARDIO_CONDITIONING',
    label: 'Cardio & Fat-Burn Focus',
    shortLabel: 'Cardio & Fat-Burn',
    description: 'Zone-2 endurance, HIIT intervals, stationary bike, and metabolic conditioning',
  },
];

export const HOME_EQUIPMENT_OPTIONS: Array<{
  id: HomeEquipmentId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'DUMBBELLS', label: 'Dumbbells (Multiple Pairs)', shortLabel: '3-Pair Dumbbells' },
  { id: 'ADJUSTABLE_BENCH', label: 'Multi-Angle Adjustable Bench', shortLabel: 'Adjustable Bench' },
  { id: 'FITNESS_BIKE', label: 'Fitness / Stationary Bike', shortLabel: 'Fitness Bike' },
  { id: 'FLOOR_MAT', label: 'Small Floor / Mat (Squats, Jumping Jacks, Core)', shortLabel: 'Floor / Mat' },
  { id: 'BARBELL_MACHINES', label: 'Barbell / Machines', shortLabel: 'Barbell / Machines' },
];

export interface UserAdaptiveInputs {
  age?: number | '';
  gender?: 'MALE' | 'FEMALE' | '';
  heightCm?: number | '';
  weightKg?: number | '';
  fitnessGoal?: 'FAT_LOSS' | 'MUSCLE_HYPERTROPHY' | 'ATHLETIC_CONDITIONING' | 'HEALTHY_LONGEVITY' | '';
  intensityLevel?: 'BEGINNER_LIGHT' | 'MODERATE_FITNESS' | 'HIGH_INTENSITY' | 'MAX_BEAST' | '';
  dietaryPreference?: 'BALANCED_NON_VEG' | 'VEGETARIAN' | 'VEGAN' | 'EGGETARIAN' | 'KETO' | '';
  workHoursPerDay?: number | ''; // 4 to 12
  riskProfile?: 'CONSERVATIVE' | 'BALANCED' | 'AGGRESSIVE' | '';
  monthlyInflowUSD?: number;
  workoutStyle?: WorkoutStyle | '';
  homeEquipment?: HomeEquipmentId[];
  coachProfile?: Partial<CoachProfile>;
  lastWorkoutFeedback?: WorkoutFeedback | null;
}

export interface ExerciseItem {
  id?: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  rpe: string;
  notes: string;
  description?: string;
  howTo?: string[];
  commonMistakes?: string[];
  coachingCues?: string[];
  easierAlternativeName?: string;
  lowImpactAlternativeName?: string;
  equipmentRequired?: EquipmentRequirement[];
  difficulty?: ExerciseDifficulty;
}

export interface WorkoutRoutineDay {
  dayName: string;
  focusTitle: string;
  durationMin: number;
  targetIntensity: string;
  isRestDay?: boolean;
  isOptionalRecovery?: boolean;
  coachReason?: string;
  blockPhaseLabel?: string;
  exercises: ExerciseItem[];
}

export interface MealItem {
  mealType: string;
  time: string;
  title: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  ingredients: string;
}

export interface AdaptiveLifeBlueprint {
  // Biometrics
  bmi: number;
  bmiCategory: string;
  bmr: number; // Basal Metabolic Rate
  tdee: number; // Total Daily Energy Expenditure
  targetCalories: number;
  calorieDelta: number; // positive for surplus, negative for deficit
  macros: {
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    proteinCalPercent: number;
    carbsCalPercent: number;
    fatCalPercent: number;
  };
  dailyWaterTargetLiters: number;

  // Fitness Workouts
  workoutSplitName: string;
  recommendedSessionsPerWeek: number;
  routines: WorkoutRoutineDay[];
  planValidation?: PlanValidationResult;
  coachProfile?: CoachProfile;

  // Nutrition Meal Plan
  dailyMealPlan: MealItem[];

  // Financial Asset Allocation
  financialAllocation: {
    equityPercent: number;
    debtFixedIncomePercent: number;
    goldHedgingPercent: number;
    liquidCashPercent: number;
    recommendedEmergencyMonths: number;
    rationale: string;
  };

  // Productivity Schedule
  productivityAgenda: Array<{
    time: string;
    title: string;
    category: 'WELLNESS' | 'FINANCE' | 'PRODUCTIVITY' | 'LEARNING' | 'LIFEADMIN';
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    badge: string;
    icon: string;
    notes: string;
  }>;

  // Explainability & Scientific Foundations
  scientificPrinciples: string[];
}

export function computeAdaptiveBlueprint(inputs: UserAdaptiveInputs): AdaptiveLifeBlueprint {
  const age = Number(inputs.age) || 28;
  const gender = inputs.gender || 'MALE';
  const heightCm = Number(inputs.heightCm) || 170;
  const weightKg = Number(inputs.weightKg) || 70;
  const fitnessGoal = inputs.fitnessGoal || 'FAT_LOSS';
  const intensityLevel = inputs.intensityLevel || 'MODERATE_FITNESS';
  const dietaryPreference = inputs.dietaryPreference || 'BALANCED_NON_VEG';
  const workHoursPerDay = Number(inputs.workHoursPerDay) || 8;
  const riskProfile = inputs.riskProfile || 'BALANCED';

  // 1. Adult BMI Calculation
  const heightM = heightCm / 100;
  const bmi = Math.round((weightKg / (heightM * heightM)) * 10) / 10;

  let bmiCategory = 'Normal / Healthy Weight';
  if (bmi < 18.5) bmiCategory = 'Underweight';
  else if (bmi >= 25.0 && bmi < 30.0) bmiCategory = 'Overweight';
  else if (bmi >= 30.0) bmiCategory = 'Obesity Range';

  // 2. Mifflin-St Jeor BMR Equation (Gold standard in clinical nutrition)
  // Men: 10 * W + 6.25 * H - 5 * A + 5
  // Women: 10 * W + 6.25 * H - 5 * A - 161
  let bmr = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (gender === 'MALE') {
    bmr += 5;
  } else {
    bmr -= 161;
  }
  bmr = Math.round(bmr);

  // 3. Physical Activity Level (PAL) Multiplier
  let pal = 1.375; // Light
  if (intensityLevel === 'BEGINNER_LIGHT') pal = 1.25;
  else if (intensityLevel === 'MODERATE_FITNESS') pal = 1.55;
  else if (intensityLevel === 'HIGH_INTENSITY') pal = 1.725;
  else if (intensityLevel === 'MAX_BEAST') pal = 1.9;

  const tdee = Math.round(bmr * pal);

  // 4. Caloric Budget & Goal Adjustment
  let targetCalories = tdee;
  let calorieDelta = 0;

  if (fitnessGoal === 'FAT_LOSS' || (bmi >= 25 && fitnessGoal !== 'MUSCLE_HYPERTROPHY')) {
    // 20% healthy deficit for sustainable fat loss without muscle catabolism
    calorieDelta = -Math.round(tdee * 0.2);
    targetCalories = tdee + calorieDelta;
    // Safety minimum floor (BRD §8.4 rule)
    const floor = gender === 'MALE' ? 1500 : 1250;
    targetCalories = Math.max(floor, targetCalories);
  } else if (fitnessGoal === 'MUSCLE_HYPERTROPHY' || bmi < 18.5) {
    // 10% controlled lean surplus
    calorieDelta = Math.round(tdee * 0.1);
    targetCalories = tdee + calorieDelta;
  } else {
    // Maintenance & athletic conditioning
    calorieDelta = 0;
    targetCalories = tdee;
  }

  // 5. Evidence-Based Macronutrient Partitioning
  // Protein: 1.8 to 2.2 g/kg (4 kcal/g)
  let proteinPerKg = 2.0;
  if (fitnessGoal === 'HEALTHY_LONGEVITY') proteinPerKg = 1.6;
  if (fitnessGoal === 'MUSCLE_HYPERTROPHY' || fitnessGoal === 'FAT_LOSS') proteinPerKg = 2.2;

  const proteinGrams = Math.round(weightKg * proteinPerKg);
  const proteinCals = proteinGrams * 4;

  // Fat: 25% of total calories (9 kcal/g) for endocrine and hormone optimization
  const fatCals = Math.round(targetCalories * 0.25);
  const fatGrams = Math.round(fatCals / 9);

  // Carbs: Remaining calories (4 kcal/g) for glycogen replenishment and cognitive output
  const carbsCals = Math.max(0, targetCalories - proteinCals - fatCals);
  const carbsGrams = Math.round(carbsCals / 4);

  const proteinCalPercent = Math.round((proteinCals / targetCalories) * 100);
  const fatCalPercent = Math.round((fatCals / targetCalories) * 100);
  const carbsCalPercent = Math.round((carbsCals / targetCalories) * 100);

  const macros = {
    proteinGrams,
    carbsGrams,
    fatGrams,
    proteinCalPercent,
    carbsCalPercent,
    fatCalPercent,
  };

  // 6. Scientific Water Hydration Target
  // 35 ml per kg bodyweight + workout factor
  let waterLiters = (weightKg * 35) / 1000;
  if (intensityLevel === 'MODERATE_FITNESS') waterLiters += 0.5;
  if (intensityLevel === 'HIGH_INTENSITY') waterLiters += 0.8;
  if (intensityLevel === 'MAX_BEAST') waterLiters += 1.2;
  const dailyWaterTargetLiters = Math.round(waterLiters * 10) / 10;

  // 7. Dynamic Workout Routines adapted to Style, Equipment, BMI, Goal, & Intensity
  const workoutStyle: WorkoutStyle = (inputs.workoutStyle as WorkoutStyle) || 'COMMERCIAL_GYM';
  const homeEquipment: HomeEquipmentId[] =
    inputs.homeEquipment && inputs.homeEquipment.length > 0
      ? inputs.homeEquipment
      : workoutStyle === 'HOME_GYM'
      ? ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT']
      : ['BARBELL_MACHINES', 'DUMBBELLS'];

  let workoutSplitName = 'Full-Body Resistance & Metabolic Conditioning (3 Days/Week)';
  let recommendedSessionsPerWeek = 3;
  let routines: WorkoutRoutineDay[] = [];

  if (workoutStyle === 'HOME_GYM') {
    const homePlan = buildHomeGymWeeklyPlan(homeEquipment, fitnessGoal, intensityLevel);
    workoutSplitName = homePlan.splitName;
    recommendedSessionsPerWeek = 7;
    routines = homePlan.routines;
  } else if (workoutStyle === 'BODYWEIGHT_FLOOR') {
    const floorPlan = buildBodyweightFloorPlan(fitnessGoal, intensityLevel);
    workoutSplitName = floorPlan.splitName;
    recommendedSessionsPerWeek = 7;
    routines = floorPlan.routines;
  } else if (workoutStyle === 'CARDIO_CONDITIONING') {
    const cardioPlan = buildCardioConditioningPlan(homeEquipment, fitnessGoal, intensityLevel);
    workoutSplitName = cardioPlan.splitName;
    recommendedSessionsPerWeek = 7;
    routines = cardioPlan.routines;
  } else if (bmi >= 25 || fitnessGoal === 'FAT_LOSS') {
    // Low-joint-stress, high-calorie expenditure 7-day split
    workoutSplitName = '7-Day Joint-Friendly Fat Loss & Resistance Split';
    recommendedSessionsPerWeek = 7;
    routines = [
      {
        dayName: 'Monday — Full-Body Compound & Stability',
        focusTitle: 'Full-Body Compound Movement & Joint Stability',
        durationMin: intensityLevel === 'BEGINNER_LIGHT' ? 35 : 45,
        targetIntensity: 'RPE 7 (Moderate Controlled)',
        exercises: [
          { name: 'Goblet Squats (Dumbbell or Kettlebell)', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 7', notes: 'Keep chest upright, engage core' },
          { name: 'Incline Dumbbell Bench Press', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 7', notes: 'Low shoulder strain angle at 30°' },
          { name: 'Cable Seated Lat Rows', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 7', notes: 'Squeeze shoulder blades for 1 second' },
          { name: 'Dumbbell Romanian Deadlift (Hip Hinge)', sets: 3, reps: '10-12 reps', restSec: 75, rpe: 'RPE 7', notes: 'Soft knees, feel hamstring stretch' },
          { name: 'Core Plank & Isometric Hold', sets: 3, reps: '30-45 sec', restSec: 45, rpe: 'RPE 8', notes: 'Brace abdominal wall tightly' },
        ],
      },
      {
        dayName: 'Tuesday — Zone-2 Cardio & Hip Flush',
        focusTitle: 'Zone-2 Steady-State Cardio & Aerobic Base',
        durationMin: 35,
        targetIntensity: 'Heart Rate Zone 2 (Conversational Pace)',
        exercises: [
          { name: 'Incline Treadmill Walk (Speed 4.8 km/h, Incline 8%)', sets: 1, reps: '25 mins continuous', restSec: 0, rpe: 'RPE 6', notes: 'Maximizes fat oxidation without cortisol spike' },
          { name: 'Stationary Recumbent Bike Cooldown', sets: 1, reps: '10 mins smooth', restSec: 0, rpe: 'RPE 5', notes: 'Flushes lactic acid and mobilizes hips' },
        ],
      },
      {
        dayName: 'Wednesday — Upper Body Tone & Core Density',
        focusTitle: 'Upper Body Tone & Core Density',
        durationMin: 40,
        targetIntensity: 'RPE 7-8',
        exercises: [
          { name: 'Seated Cable Lat Pulldowns', sets: 3, reps: '12 reps', restSec: 60, rpe: 'RPE 7', notes: 'Pull to upper clavicle' },
          { name: 'Standing Dumbbell Overhead Press', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 7', notes: 'Squeeze glutes to protect lower spine' },
          { name: 'Incline Dumbbell Bicep Curls', sets: 3, reps: '12-15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Full stretch at bottom' },
          { name: 'Tricep Rope Overhead Extensions', sets: 3, reps: '12-15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Flairs elbows out slightly at lockout' },
          { name: 'Bird-Dog & Deadbug Core Circuit', sets: 3, reps: '10 reps/side', restSec: 45, rpe: 'RPE 6', notes: 'Protects lumbar discs' },
        ],
      },
      {
        dayName: 'Thursday — Active Recovery & Posture Mobility',
        focusTitle: 'Low-Impact Blood Flow & Thoracic Mobility',
        durationMin: 25,
        targetIntensity: 'Zone 1–2 (RPE 4.5–5)',
        exercises: [
          { name: 'Stationary Recumbent Bike Easy Spin', sets: 1, reps: '15 mins light', restSec: 0, rpe: 'RPE 4.5', notes: 'Easy cadence to aid recovery between strength days' },
          { name: 'Thoracic & Hip Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Cat-cow, hip openers, and nasal breathing' },
        ],
      },
      {
        dayName: 'Friday — Lower Body Sculpt & Calorie Ignition',
        focusTitle: 'Lower Body Sculpt & Calorie Ignition',
        durationMin: 40,
        targetIntensity: 'RPE 7.5',
        exercises: [
          { name: 'Leg Press (Moderate Stance)', sets: 3, reps: '12-15 reps', restSec: 75, rpe: 'RPE 7', notes: 'Safe back support, 90° knee bend' },
          { name: 'Glute Bridges / Hip Thrusts', sets: 3, reps: '15 reps', restSec: 60, rpe: 'RPE 8', notes: '2 second squeeze at peak extension' },
          { name: 'Seated Hamstring Leg Curls', sets: 3, reps: '12 reps', restSec: 60, rpe: 'RPE 7', notes: 'Controlled 3-second eccentric release' },
          { name: 'Farmer Walk Carries', sets: 3, reps: '40 meters', restSec: 60, rpe: 'RPE 8', notes: 'Grip strength and postural endurance' },
        ],
      },
      {
        dayName: 'Saturday — Metabolic Conditioning & Posture',
        focusTitle: 'HIIT / Sled Burn + Rear Delt & Core',
        durationMin: 35,
        targetIntensity: 'RPE 8 (Metabolic Finish)',
        exercises: [
          { name: 'Rowing Machine or Air-Bike Intervals', sets: 6, reps: '30s hard / 60s easy', restSec: 60, rpe: 'RPE 8.5', notes: 'Joint-friendly high calorie output' },
          { name: 'Face Pulls with External Rotation', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 7', notes: 'Postural shoulder health' },
          { name: 'Core Plank & Isometric Hold', sets: 3, reps: '40 sec', restSec: 45, rpe: 'RPE 7.5', notes: 'Braced midline endurance' },
        ],
      },
      {
        dayName: 'Sunday — Restorative Walk & Mobility',
        focusTitle: 'Parasympathetic Recovery & Joint Reset',
        durationMin: 25,
        targetIntensity: 'Zone 1 (RPE 4)',
        exercises: [
          { name: 'Brisk Walking / Light Treadmill Flush', sets: 1, reps: '15 mins easy', restSec: 0, rpe: 'RPE 4', notes: 'Gentle step accumulation and recovery' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Deep breathing and full-body stretch' },
        ],
      },
    ];
  } else if (fitnessGoal === 'MUSCLE_HYPERTROPHY' || bmi < 18.5) {
    // 7-Day Push / Pull / Legs + Upper/Lower + Active Recovery Hypertrophy Split
    workoutSplitName = '7-Day Push / Pull / Legs + Upper/Lower Hypertrophy Split';
    recommendedSessionsPerWeek = 7;
    routines = [
      {
        dayName: 'Monday — Push (Chest, Shoulders, Triceps)',
        focusTitle: 'Horizontal Pressing & Anterior Deltoid Volume',
        durationMin: 50,
        targetIntensity: 'RPE 8-9 (1-2 Reps in Reserve)',
        exercises: [
          { name: 'Barbell Flat Bench Press', sets: 4, reps: '8-10 reps', restSec: 90, rpe: 'RPE 8.5', notes: 'Primary horizontal press, progressive load' },
          { name: 'Incline Dumbbell Chest Press (30° Angle)', sets: 3, reps: '10-12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Targets clavicular upper pectoral fibers' },
          { name: 'Seated Dumbbell Shoulder Press', sets: 3, reps: '8-10 reps', restSec: 75, rpe: 'RPE 8', notes: 'Full vertical lockout overhead' },
          { name: 'Cable Lateral Raises', sets: 4, reps: '12-15 reps', restSec: 60, rpe: 'RPE 9', notes: 'Constant tension on medial delt' },
          { name: 'Tricep Rope Pushdowns', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 9', notes: 'Elbows pinned to sides' },
        ],
      },
      {
        dayName: 'Tuesday — Pull (Back, Rear Delts, Biceps)',
        focusTitle: 'Vertical/Horizontal Pulling & Posterior Thickness',
        durationMin: 50,
        targetIntensity: 'RPE 8-9',
        exercises: [
          { name: 'Barbell Bent-Over Row (Overhand Grip)', sets: 4, reps: '8-10 reps', restSec: 90, rpe: 'RPE 8.5', notes: 'Torso at 45°, pull to sternum' },
          { name: 'Wide-Grip Lat Pulldowns / Pull-ups', sets: 3, reps: '8-12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Full lat stretch at peak elevation' },
          { name: 'Chest-Supported Incline Row', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Eliminates lower back momentum' },
          { name: 'Face Pulls with External Rotation', sets: 3, reps: '15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Crucial for rotator cuff and rear delts' },
          { name: 'Incline Dumbbell Bicep Curls', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 9', notes: 'Peak supination at top' },
        ],
      },
      {
        dayName: 'Wednesday — Legs (Quads, Glutes & Hamstrings)',
        focusTitle: 'Quad Sweep, Glute Drive & Hamstring Power',
        durationMin: 55,
        targetIntensity: 'RPE 8.5',
        exercises: [
          { name: 'Barbell Back Squats', sets: 4, reps: '8-10 reps', restSec: 120, rpe: 'RPE 8.5', notes: 'Depth below parallel, chest proud' },
          { name: 'Romanian Deadlifts (Barbell or DB)', sets: 3, reps: '10-12 reps', restSec: 90, rpe: 'RPE 8', notes: 'Push hips backward, load hamstrings' },
          { name: 'Bulgarian Split Squats', sets: 3, reps: '10 reps/leg', restSec: 60, rpe: 'RPE 8.5', notes: 'Unilateral leg balance' },
          { name: 'Seated Leg Extensions', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 9', notes: 'Quadriceps pump finisher' },
          { name: 'Standing Calf Raises', sets: 4, reps: '15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Hold 2 seconds at full stretch' },
        ],
      },
      {
        dayName: 'Thursday — Zone-2 Flush, Core & Mobility',
        focusTitle: 'Active Recovery & Core Stability',
        durationMin: 30,
        targetIntensity: 'Zone 2 (RPE 5)',
        exercises: [
          { name: 'Stationary Recumbent Bike or Incline Walk', sets: 1, reps: '20 mins light', restSec: 0, rpe: 'RPE 5', notes: 'Promotes blood flow without systemic fatigue' },
          { name: 'Hanging Leg / Knee Raises', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Decompresses spine and strengthens abs' },
          { name: 'Thoracic & Hip Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Restores shoulder and hip range of motion' },
        ],
      },
      {
        dayName: 'Friday — Upper Hypertrophy Detailing',
        focusTitle: 'Chest Flys, Deltoid Capping & Arm Specialization',
        durationMin: 45,
        targetIntensity: 'RPE 8',
        exercises: [
          { name: 'Incline Dumbbell Hex Press', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Continuous pectoral tension' },
          { name: 'Cable Chest Flys', sets: 3, reps: '15 reps', restSec: 60, rpe: 'RPE 9', notes: 'Deep stretch across pectorals' },
          { name: 'Cable Lateral Raises', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 8.5', notes: 'Side delt cap volume' },
          { name: 'Dumbbell Hammer Curls', sets: 3, reps: '12 reps', restSec: 60, rpe: 'RPE 8.5', notes: 'Builds brachialis for arm thickness' },
          { name: 'EZ-Bar Skull Crushers', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8.5', notes: 'Long head of triceps' },
        ],
      },
      {
        dayName: 'Saturday — Lower Posterior & Calves Focus',
        focusTitle: 'Hamstrings, Glutes & Unilateral Stability',
        durationMin: 45,
        targetIntensity: 'RPE 8',
        exercises: [
          { name: 'Leg Press (Moderate Stance)', sets: 3, reps: '12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Controlled quad & glute drive' },
          { name: 'Seated Hamstring Leg Curls', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 8.5', notes: '3s eccentric stretch' },
          { name: 'Glute Bridges / Hip Thrusts', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 8', notes: '2s pause at peak contraction' },
          { name: 'Standing Calf Raises', sets: 4, reps: '15-20 reps', restSec: 45, rpe: 'RPE 8', notes: 'Full ankle range of motion' },
        ],
      },
      {
        dayName: 'Sunday — Active Recovery & Decompression',
        focusTitle: 'Joint Recovery & Parasympathetic Reset',
        durationMin: 20,
        targetIntensity: 'Zone 1 (RPE 4)',
        exercises: [
          { name: 'Dead Hang from Pull-up Bar', sets: 3, reps: '45 seconds', restSec: 45, rpe: 'RPE 6', notes: 'Spinal decompression and grip health' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '15 mins', restSec: 0, rpe: 'RPE 4', notes: 'Deep nasal breathing and stretching' },
        ],
      },
    ];
  } else {
    // 7-Day Athletic conditioning & Longevity (Balanced strength, mobility & VO2 max)
    workoutSplitName = '7-Day Athletic Performance & Longevity Protocol';
    recommendedSessionsPerWeek = 7;
    routines = [
      {
        dayName: 'Monday — Strength & Kinetic Power',
        focusTitle: 'Multi-Joint Compound Power',
        durationMin: 45,
        targetIntensity: 'RPE 8',
        exercises: [
          { name: 'Trap-Bar Deadlift (High Handles)', sets: 4, reps: '6-8 reps', restSec: 90, rpe: 'RPE 8', notes: 'Maximum force generation with minimal spinal shear' },
          { name: 'Standing Barbell Overhead Military Press', sets: 3, reps: '8-10 reps', restSec: 75, rpe: 'RPE 8', notes: 'Shoulder stability and core bracing' },
          { name: 'Neutral-Grip Weighted / Bodyweight Pull-ups', sets: 3, reps: '8-10 reps', restSec: 75, rpe: 'RPE 8', notes: 'Unmatched lat and grip power' },
          { name: 'Kettlebell Swings (Hip Explosiveness)', sets: 3, reps: '15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Posterior chain speed' },
        ],
      },
      {
        dayName: 'Tuesday — Aerobic Engine & Zone 2 VO2 Max',
        focusTitle: 'Mitochondrial Density & Cardiovascular Longevity',
        durationMin: 40,
        targetIntensity: 'Zone 2 (130-145 BPM)',
        exercises: [
          { name: 'Rowing Machine or Air-Bike Steady Pace', sets: 1, reps: '30 mins continuous', restSec: 0, rpe: 'RPE 6', notes: 'Maintains steady aerobic output' },
          { name: 'Thoracic & Hip Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Restores joint range of motion' },
        ],
      },
      {
        dayName: 'Wednesday — Hypertrophy & Structural Balance',
        focusTitle: 'Functional Upper & Lower Stability',
        durationMin: 45,
        targetIntensity: 'RPE 7.5',
        exercises: [
          { name: 'Front Squats (or Safety Bar Squat)', sets: 3, reps: '8-10 reps', restSec: 90, rpe: 'RPE 8', notes: 'Upright quad strength' },
          { name: 'One-Arm Dumbbell Rows', sets: 3, reps: '10-12 reps/side', restSec: 60, rpe: 'RPE 8', notes: 'Anti-rotational core stability' },
          { name: 'Dumbbell Walking Lunges', sets: 3, reps: '12 steps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Hip flexor mobility' },
          { name: 'Face Pulls & External Rotations', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 7', notes: 'Counteracts desk posture' },
        ],
      },
      {
        dayName: 'Thursday — Core, Grip & Recovery Flow',
        focusTitle: 'Spinal Resilience & Active Flush',
        durationMin: 30,
        targetIntensity: 'RPE 5–6',
        exercises: [
          { name: 'Farmer Walk Carries', sets: 3, reps: '40 meters', restSec: 60, rpe: 'RPE 7.5', notes: 'Loaded posture and grip endurance' },
          { name: 'Core Plank & Isometric Hold', sets: 3, reps: '45 sec', restSec: 45, rpe: 'RPE 7.5', notes: 'Anti-extension core bracing' },
          { name: 'Thoracic & Hip Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Active joint decompression' },
        ],
      },
      {
        dayName: 'Friday — High-Intensity Interval Sprints',
        focusTitle: 'Anaerobic Threshold & VO2 Max Spikes',
        durationMin: 30,
        targetIntensity: 'High Intensity Intervals (90% Max HR)',
        exercises: [
          { name: 'Sled Pushes or Assault Bike Sprints', sets: 8, reps: '30s sprint / 60s recovery', restSec: 60, rpe: 'RPE 9.5', notes: 'Powerful anaerobic capacity' },
          { name: 'Dead Hang from Pull-up Bar', sets: 3, reps: '60 seconds', restSec: 45, rpe: 'RPE 7', notes: 'Decompresses vertebrae and strengthens grip' },
        ],
      },
      {
        dayName: 'Saturday — Unilateral Power & Posterior Chain',
        focusTitle: 'Athletic Balance, Glutes & Upper Pull',
        durationMin: 40,
        targetIntensity: 'RPE 7.5–8',
        exercises: [
          { name: 'Bulgarian Split Squats', sets: 3, reps: '10 reps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Single-leg stability and power' },
          { name: 'Romanian Deadlifts (Barbell or DB)', sets: 3, reps: '10 reps', restSec: 75, rpe: 'RPE 8', notes: 'Hamstring and glute resilience' },
          { name: 'Incline Dumbbell Chest Press (30° Angle)', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Balanced upper-body pressing' },
        ],
      },
      {
        dayName: 'Sunday — Active Recovery & Parasympathetic Reset',
        focusTitle: 'Easy Zone-1 Flush & Full Mobility',
        durationMin: 25,
        targetIntensity: 'Zone 1 (RPE 4)',
        exercises: [
          { name: 'Stationary Recumbent Bike Cooldown', sets: 1, reps: '15 mins easy', restSec: 0, rpe: 'RPE 4', notes: 'Low-resistance circulation flush' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Deep nasal breathing and recovery' },
        ],
      },
    ];
  }

  // Enrich every exercise card with accurate description & step-by-step How-To instructions
  routines = routines.map((day) => ({
    ...day,
    exercises: day.exercises.map((ex) => {
      const guide = getExerciseGuide(ex.name, ex.notes);
      return {
        ...ex,
        id: ex.id || guide.id,
        description: ex.description || guide.description,
        howTo: ex.howTo && ex.howTo.length > 0 ? ex.howTo : guide.howTo,
      };
    }),
  }));

  // Apply deterministic coach constraints, recovery scheduling, duration estimation & progression/adaptation
  const effectiveEquipment: EquipmentRequirement[] =
    workoutStyle === 'BODYWEIGHT_FLOOR'
      ? ['FLOOR_MAT']
      : (homeEquipment as EquipmentRequirement[]);

  const resolvedCoachProfile = normalizeCoachProfile({
    experienceLevel:
      inputs.coachProfile?.experienceLevel ??
      (intensityLevel === 'BEGINNER_LIGHT'
        ? 'beginner'
        : intensityLevel === 'MAX_BEAST'
        ? 'advanced'
        : 'intermediate'),
    daysAvailable: inputs.coachProfile?.daysAvailable ?? 6,
    sessionDurationMin: inputs.coachProfile?.sessionDurationMin ?? 60,
    excludedExercises: inputs.coachProfile?.excludedExercises ?? [],
    hasPainOrRestriction: inputs.coachProfile?.hasPainOrRestriction ?? false,
    currentBlockWeek: inputs.coachProfile?.currentBlockWeek ?? 1,
  });

  routines = applyCoachConstraintsAndAdaptation(routines, {
    profile: resolvedCoachProfile,
    availableEquipment: effectiveEquipment,
    lastFeedback: inputs.lastWorkoutFeedback,
  });

  recommendedSessionsPerWeek = routines.filter((d) => !d.isRestDay && !d.isOptionalRecovery).length;
  const planValidation = validateWorkoutPlan(routines, resolvedCoachProfile, effectiveEquipment);

  // 8. Dynamic Meal Plan Tailored to Calories, Macros, and Dietary Preference
  const dailyMealPlan: MealItem[] = generateDynamicMealPlan(targetCalories, macros, dietaryPreference);

  // 9. Adaptive Financial Asset Allocation Model
  // Based on age, risk tolerance, and economic resilience guidelines
  let equityPercent = Math.max(30, Math.min(80, 110 - age));
  let debtPercent = 20;
  let goldPercent = 10;
  let cashPercent = 10;
  let emergencyMonths = 6;

  if (riskProfile === 'AGGRESSIVE') {
    equityPercent = Math.min(85, equityPercent + 15);
    debtPercent = 10;
    goldPercent = 5;
    cashPercent = 5;
    emergencyMonths = 6;
  } else if (riskProfile === 'CONSERVATIVE') {
    equityPercent = Math.max(30, equityPercent - 20);
    debtPercent = 45;
    goldPercent = 15;
    cashPercent = 10;
    emergencyMonths = 12;
  }

  const financialAllocation = {
    equityPercent,
    debtFixedIncomePercent: debtPercent,
    goldHedgingPercent: goldPercent,
    liquidCashPercent: cashPercent,
    recommendedEmergencyMonths: emergencyMonths,
    rationale: `Calibrated for ${age} yr old with ${riskProfile.toLowerCase()} profile. ${equityPercent}% growth equities outpace inflation, while ${debtPercent}% debt and ${goldPercent}% sovereign gold buffer volatility with a ${emergencyMonths}-month emergency vault.`,
  };

  // 10. Productivity Agenda Adapted to Work Hours & Energy Curves
  const productivityAgenda = generateAdaptiveAgenda(workHoursPerDay, intensityLevel);

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee,
    targetCalories,
    calorieDelta,
    macros: {
      proteinGrams,
      carbsGrams,
      fatGrams,
      proteinCalPercent,
      carbsCalPercent,
      fatCalPercent,
    },
    dailyWaterTargetLiters,
    workoutSplitName,
    recommendedSessionsPerWeek,
    routines,
    planValidation,
    coachProfile: resolvedCoachProfile,
    dailyMealPlan,
    financialAllocation,
    productivityAgenda,
    scientificPrinciples: [
      'Mifflin-St Jeor Clinical BMR Calculation for baseline energy floor.',
      `Macronutrient protein density set to ${proteinPerKg}g/kg body weight to preserve lean structural tissue.`,
      `Progressive Overload training split (${workoutStyle.replace(/_/g, ' ')}) structured for consistent weekly progression.`,
      `Optimal hydration formula calibrated at 35ml/kg plus workout compensation.`,
      `110 - Age asset allocation formula adapted to ${riskProfile.toLowerCase()} risk profile.`,
    ],
  };
}

function buildHomeGymWeeklyPlan(
  equipment: HomeEquipmentId[],
  fitnessGoal: UserAdaptiveInputs['fitnessGoal'],
  intensityLevel: UserAdaptiveInputs['intensityLevel']
): { splitName: string; routines: WorkoutRoutineDay[] } {
  const hasDB = equipment.includes('DUMBBELLS');
  const hasBench = equipment.includes('ADJUSTABLE_BENCH');
  const hasBike = equipment.includes('FITNESS_BIKE');
  const isBeginner = intensityLevel === 'BEGINNER_LIGHT';
  const setsCount = isBeginner ? 3 : 4;
  const finisherBike: ExerciseItem = hasBike
    ? {
        name: 'Stationary Fitness Bike (Zone-2 / Intervals Finisher)',
        sets: 1,
        reps: fitnessGoal === 'FAT_LOSS' ? '12 mins (30s brisk / 60s steady)' : '10 mins steady Zone-2',
        restSec: 0,
        rpe: 'RPE 7',
        notes: 'Smooth cadence 75–90 RPM to flush metabolites and boost calorie burn',
      }
    : {
        name: 'Jumping Jacks & High-Knee Floor Finisher',
        sets: 3,
        reps: '45s work / 20s rest',
        restSec: 20,
        rpe: 'RPE 7.5',
        notes: 'Light footwork on mat to elevate heart rate',
      };

  const bikeWarmup: ExerciseItem = hasBike
    ? {
        name: 'Fitness Bike Warm-Up Spin',
        sets: 1,
        reps: '5 mins easy cadence',
        restSec: 0,
        rpe: 'RPE 5',
        notes: 'Mobilizes knees/hips and raises core temperature before lifting',
      }
    : {
        name: 'Jumping Jacks (Floor Warm-Up)',
        sets: 2,
        reps: '30 reps',
        restSec: 30,
        rpe: 'RPE 5',
        notes: 'Dynamic shoulder & hip warm-up',
      };

  return {
    splitName: 'Home Gym 7-Day Protocol (3-Pair Dumbbells · Adjustable Bench · Bike · Floor)',
    routines: [
      {
        dayName: 'Monday — Upper Push, Bench & Core',
        focusTitle: 'Chest, Shoulders & Triceps (3-Pair DB Progression)',
        durationMin: isBeginner ? 35 : 45,
        targetIntensity: 'RPE 7.5–8.5 (Heavy / Medium / Light DB Pairs)',
        exercises: [
          bikeWarmup,
          hasDB && hasBench
            ? { name: 'Flat Dumbbell Press (Heavy Pair)', sets: setsCount, reps: '8-10 reps', restSec: 75, rpe: 'RPE 8', notes: 'Bench flat (0°); 3s controlled lowering, drive evenly' }
            : hasDB
            ? { name: 'Floor Dumbbell Chest Press (Heavy Pair)', sets: setsCount, reps: '10-12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Elbows touch floor softly at 45°' }
            : { name: 'Incline / Standard Push-Ups', sets: setsCount, reps: '10-15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Full chest-to-floor control' },
          hasDB && hasBench
            ? { name: 'Incline Dumbbell Press (30° Bench · Medium Pair)', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Set adjustable bench to 30° incline for upper chest' }
            : { name: 'Decline / Pike Floor Push-Ups', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Targets upper chest and anterior delts' },
          hasDB
            ? { name: hasBench ? 'Seated Dumbbell Shoulder Press (Bench 75° · Medium Pair)' : 'Standing Dumbbell Overhead Press', sets: 3, reps: '10-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Brace core; avoid arching lower back' }
            : { name: 'Pike Shoulder Push-Ups', sets: 3, reps: '8-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Vertical pressing pattern' },
          hasDB
            ? { name: 'Dumbbell Lateral Raises (Light Pair)', sets: 3, reps: '12-15 reps', restSec: 45, rpe: 'RPE 8.5', notes: 'Use lightest DB pair; lead with elbows' }
            : { name: 'Floor Plank Shoulder Taps', sets: 3, reps: '20 taps', restSec: 45, rpe: 'RPE 7.5', notes: 'Keep hips square to floor' },
          { name: 'Floor Plank & Deadbug Core Hold', sets: 3, reps: '40 sec', restSec: 40, rpe: 'RPE 8', notes: 'Tight ribcage-to-pelvis brace on mat' },
        ],
      },
      {
        dayName: 'Tuesday — Lower Body, Floor & Bike',
        focusTitle: 'Quads, Glutes, Hamstrings & Conditioning',
        durationMin: isBeginner ? 35 : 45,
        targetIntensity: 'RPE 8 (Controlled Eccentric)',
        exercises: [
          hasDB
            ? { name: 'Goblet Squats (Heavy Dumbbell)', sets: setsCount, reps: '12-15 reps', restSec: 75, rpe: 'RPE 8', notes: 'Hold heavy DB at chest; sit deep between hips' }
            : { name: 'Bodyweight Squats (Tempo 3-1-1)', sets: setsCount, reps: '15-20 reps', restSec: 60, rpe: 'RPE 8', notes: 'Full depth, knees tracking over toes' },
          hasDB && hasBench
            ? { name: 'Bulgarian Split Squats (Rear Foot on Bench · Medium Pair)', sets: 3, reps: '10 reps/leg', restSec: 60, rpe: 'RPE 8.5', notes: 'Use adjustable bench behind you; upright torso for quads/glutes' }
            : { name: 'Reverse Lunges (Floor · Light/Medium DB)', sets: 3, reps: '10 reps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Step back softly, drive through front heel' },
          hasDB
            ? { name: 'Dumbbell Romanian Deadlift (Heavy/Medium Pair)', sets: 3, reps: '10-12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Hinge hips back, keep DBs close to shins' }
            : { name: 'Single-Leg Glute Bridges (Floor)', sets: 3, reps: '12 reps/leg', restSec: 45, rpe: 'RPE 8', notes: 'Pause 2s at top' },
          { name: 'Bodyweight Squats + Reverse Lunges Superset', sets: 2, reps: '12 squats + 10 lunges', restSec: 60, rpe: 'RPE 8', notes: 'Compact floor space metabolic leg finisher' },
          finisherBike,
        ],
      },
      {
        dayName: 'Wednesday — Fitness Bike Cardio & Floor Core',
        focusTitle: 'Aerobic Engine, Fat Oxidation & Core Stability',
        durationMin: 35,
        targetIntensity: 'Zone 2 + Moderate Intervals',
        exercises: [
          hasBike
            ? { name: 'Stationary Fitness Bike (Zone-2 Endurance Ride)', sets: 1, reps: '20 mins continuous', restSec: 0, rpe: 'RPE 6.5', notes: 'Steady nasal-breathing pace (65–75% max HR)' }
            : { name: 'Brisk Floor Cardio Circuit (Jumping Jacks + March)', sets: 4, reps: '3 mins work / 1 min rest', restSec: 60, rpe: 'RPE 6.5', notes: 'Continuous aerobic pace' },
          { name: 'Jumping Jacks (Floor Cardio)', sets: 3, reps: '45 sec', restSec: 30, rpe: 'RPE 7', notes: 'Light bounce on balls of feet' },
          { name: 'Mountain Climbers (Floor Mat)', sets: 3, reps: '30 sec', restSec: 30, rpe: 'RPE 8', notes: 'Drive knees fast while keeping shoulders over wrists' },
          { name: 'Floor Side Plank & Hollow Hold', sets: 3, reps: '30 sec/side', restSec: 30, rpe: 'RPE 7.5', notes: 'Deep core & oblique endurance' },
        ],
      },
      {
        dayName: 'Thursday — Upper Pull, Back & Arms',
        focusTitle: 'Lats, Mid-Back, Rear Delts & Biceps (3-Pair DB)',
        durationMin: isBeginner ? 35 : 45,
        targetIntensity: 'RPE 8 (Full Scapular Squeeze)',
        exercises: [
          bikeWarmup,
          hasDB && hasBench
            ? { name: 'Chest-Supported Dumbbell Rows (Incline Bench 30° · Heavy/Med Pair)', sets: setsCount, reps: '10-12 reps', restSec: 75, rpe: 'RPE 8.5', notes: 'Lie chest-down on 30° bench; zero lower-back strain' }
            : { name: 'Bent-Over Dumbbell Rows (Medium/Heavy Pair)', sets: setsCount, reps: '10-12 reps', restSec: 75, rpe: 'RPE 8', notes: 'Flat back, pull elbows toward hips' },
          hasDB && hasBench
            ? { name: 'Single-Arm Dumbbell Row (Hand on Bench · Heavy Pair)', sets: 3, reps: '10 reps/arm', restSec: 60, rpe: 'RPE 8.5', notes: 'Brace one hand on flat bench; full lat stretch at bottom' }
            : { name: 'Floor Superman & Towel/DB Pulls', sets: 3, reps: '12 reps', restSec: 45, rpe: 'RPE 7.5', notes: 'Squeeze mid-back for 2 seconds' },
          hasDB
            ? { name: 'Bent-Over Rear Delt Dumbbell Flys (Light Pair)', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Use lightest DB pair; posture & shoulder health' }
            : { name: 'Floor Reverse Snow Angels', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 7', notes: 'Posterior shoulder activation' },
          hasDB
            ? { name: hasBench ? 'Incline / Seated Dumbbell Bicep Curls (Medium/Light Pair)' : 'Standing Dumbbell Hammer Curls', sets: 3, reps: '12 reps', restSec: 45, rpe: 'RPE 8.5', notes: 'Supinate wrists at top; no swinging' }
            : { name: 'Close-Grip Floor Push-Ups', sets: 3, reps: '10-12 reps', restSec: 45, rpe: 'RPE 8', notes: 'Arm & tricep finisher' },
        ],
      },
      {
        dayName: 'Friday — Full-Body Metabolic DB & Bike Circuit',
        focusTitle: 'High-Calorie Expenditure & Total-Body Conditioning',
        durationMin: 40,
        targetIntensity: 'RPE 8–9 (Circuit Density)',
        exercises: [
          hasDB
            ? { name: 'Dumbbell Squat-to-Press Thrusters (Light/Medium Pair)', sets: 3, reps: '12 reps', restSec: 60, rpe: 'RPE 8.5', notes: 'Fluid squat into overhead press' }
            : { name: 'Bodyweight Squat Jumps / Tempo Squats', sets: 3, reps: '15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Explosive drive up, soft landing' },
          hasDB && hasBench
            ? { name: 'Incline Dumbbell Press + Row Superset (Medium Pair)', sets: 3, reps: '10 + 10 reps', restSec: 60, rpe: 'RPE 8', notes: 'Minimal rest between push and pull' }
            : { name: 'Push-Ups + Mountain Climbers Superset', sets: 3, reps: '10 + 20 reps', restSec: 60, rpe: 'RPE 8', notes: 'Keep core braced throughout' },
          { name: 'Mountain Climbers + Jumping Jacks (Floor)', sets: 3, reps: '30s + 30s', restSec: 45, rpe: 'RPE 8.5', notes: 'Compact floor cardio burst' },
          hasBike
            ? { name: 'Fitness Bike HIIT Intervals (8 Rounds)', sets: 8, reps: '20s sprint / 40s easy', restSec: 40, rpe: 'RPE 9', notes: 'High resistance sprint, then smooth recovery spin' }
            : { name: 'Shadow Boxing Intervals', sets: 5, reps: '60s fast / 30s rest', restSec: 30, rpe: 'RPE 8.5', notes: 'Continuous upper-body & footwork cardio' },
        ],
      },
      {
        dayName: 'Saturday — Lower Power, Glutes & Steady Bike',
        focusTitle: 'Unilateral Leg Strength, Glutes & Zone-2 Flush',
        durationMin: 40,
        targetIntensity: 'RPE 7.5–8',
        exercises: [
          hasDB && hasBench
            ? { name: 'Bench Step-Ups (Medium Dumbbell Pair)', sets: 3, reps: '10 reps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Step onto sturdy flat bench; drive through heel without pushing off back toe' }
            : { name: 'Reverse Lunges (Floor · Medium DB Pair)', sets: 3, reps: '12 reps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Controlled knee descent' },
          hasDB
            ? { name: 'Sumo Goblet Squats (Heavy Dumbbell)', sets: 3, reps: '12-15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Wide stance, toes out 30° for inner thighs & glutes' }
            : { name: 'Wide-Stance Bodyweight Squats', sets: 3, reps: '18 reps', restSec: 60, rpe: 'RPE 7.5', notes: 'Pause 1s at bottom' },
          { name: 'Floor Glute Bridges (Dumbbell on Hips if available)', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 8', notes: 'Squeeze glutes 2s at peak extension' },
          { name: 'Standing Calf Raises (Holding Heavy DBs)', sets: 3, reps: '15-20 reps', restSec: 45, rpe: 'RPE 8', notes: 'Full stretch and 2s pause at top' },
          finisherBike,
        ],
      },
      {
        dayName: 'Sunday — Active Recovery, Bike Spin & Mobility',
        focusTitle: 'Joint Recovery, Parasympathetic Reset & Light Flush',
        durationMin: 25,
        targetIntensity: 'Zone 1–2 (RPE 4–5 Recovery)',
        exercises: [
          hasBike
            ? { name: 'Easy Fitness Bike Recovery Spin', sets: 1, reps: '15 mins light', restSec: 0, rpe: 'RPE 4.5', notes: 'Low resistance, conversational pace to promote blood flow' }
            : { name: 'Light Brisk Walk / Indoor March', sets: 1, reps: '15 mins', restSec: 0, rpe: 'RPE 4.5', notes: 'Gentle active recovery' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Cat-cow, world’s greatest stretch, and deep nasal breathing' },
        ],
      },
    ],
  };
}

function buildBodyweightFloorPlan(
  fitnessGoal: UserAdaptiveInputs['fitnessGoal'],
  intensityLevel: UserAdaptiveInputs['intensityLevel']
): { splitName: string; routines: WorkoutRoutineDay[] } {
  const isBeginner = intensityLevel === 'BEGINNER_LIGHT';
  const isHypertrophy = fitnessGoal === 'MUSCLE_HYPERTROPHY';
  const splitSuffix = isHypertrophy ? 'Strength & Hypertrophy Focus' : 'Fat-Burn & Mobility Focus';
  return {
    splitName: `7-Day Bodyweight & Floor Calisthenics (${splitSuffix})`,
    routines: [
      {
        dayName: 'Monday — Upper Body & Core Push',
        focusTitle: 'Push-Ups, Triceps & Anterior Core',
        durationMin: isBeginner ? 25 : 35,
        targetIntensity: 'RPE 7.5–8',
        exercises: [
          { name: 'Jumping Jacks (Floor Warm-Up)', sets: 2, reps: '40 reps', restSec: 30, rpe: 'RPE 5', notes: 'Warm up shoulders and wrists' },
          { name: 'Standard / Incline Push-Ups', sets: 4, reps: isHypertrophy ? '12-15 reps' : '10-15 reps', restSec: 60, rpe: 'RPE 8', notes: 'Body in straight line, elbows 45°' },
          { name: 'Pike Push-Ups', sets: 3, reps: '8-12 reps', restSec: 60, rpe: 'RPE 8', notes: 'Targets shoulders without weights' },
          { name: 'Floor Plank & Shoulder Taps', sets: 3, reps: '40 sec', restSec: 45, rpe: 'RPE 8', notes: 'Zero hip sway' },
        ],
      },
      {
        dayName: 'Tuesday — Lower Body Floor Strength',
        focusTitle: 'Squats, Lunges & Glute Posterior Chain',
        durationMin: 35,
        targetIntensity: 'RPE 8',
        exercises: [
          { name: 'Bodyweight Squats (3s Eccentric)', sets: 4, reps: '15-20 reps', restSec: 60, rpe: 'RPE 8', notes: 'Full depth, chest proud' },
          { name: 'Reverse Lunges', sets: 3, reps: '12 reps/leg', restSec: 60, rpe: 'RPE 8', notes: 'Controlled knee tap' },
          { name: 'Floor Glute Bridges', sets: 3, reps: '20 reps', restSec: 45, rpe: 'RPE 8', notes: '2s squeeze at top' },
          { name: 'Single-Leg Calf Raises', sets: 3, reps: '15 reps/leg', restSec: 30, rpe: 'RPE 8', notes: 'Slow controlled tempo' },
        ],
      },
      {
        dayName: 'Wednesday — Floor Cardio & Core',
        focusTitle: 'Heart Rate & Core Conditioning',
        durationMin: 30,
        targetIntensity: 'RPE 7.5',
        exercises: [
          { name: 'Jumping Jacks', sets: 4, reps: '45 sec', restSec: 30, rpe: 'RPE 7', notes: 'Steady rhythm' },
          { name: 'Mountain Climbers', sets: 4, reps: '30 sec', restSec: 30, rpe: 'RPE 8', notes: 'Fast knee drive' },
          { name: 'Shadow Boxing', sets: 3, reps: '2 mins', restSec: 45, rpe: 'RPE 7.5', notes: 'Light footwork and jabs' },
          { name: 'Deadbug & Hollow Core Hold', sets: 3, reps: '35 sec', restSec: 30, rpe: 'RPE 7.5', notes: 'Lower back pressed to floor' },
        ],
      },
      {
        dayName: 'Thursday — Posterior Chain & Mobility',
        focusTitle: 'Back Extensions, Scapular Control & Hips',
        durationMin: 30,
        targetIntensity: 'RPE 7',
        exercises: [
          { name: 'Floor Superman Holds', sets: 4, reps: '12 reps (2s hold)', restSec: 45, rpe: 'RPE 7.5', notes: 'Strengthens lower back and rear delts' },
          { name: 'Prone Y-T-W Raises', sets: 3, reps: '10 each', restSec: 45, rpe: 'RPE 7', notes: 'Postural shoulder health' },
          { name: 'Side Plank Raises', sets: 3, reps: '12 reps/side', restSec: 45, rpe: 'RPE 7.5', notes: 'Oblique & hip stability' },
        ],
      },
      {
        dayName: 'Friday — Full-Body Calisthenics Circuit',
        focusTitle: 'Metabolic Floor Conditioning',
        durationMin: 35,
        targetIntensity: 'RPE 8.5',
        exercises: [
          { name: 'Bodyweight Squats', sets: 3, reps: '20 reps', restSec: 30, rpe: 'RPE 8', notes: 'Smooth tempo' },
          { name: 'Push-Ups', sets: 3, reps: '12 reps', restSec: 30, rpe: 'RPE 8', notes: 'Full range' },
          { name: 'Mountain Climbers', sets: 3, reps: '40 sec', restSec: 30, rpe: 'RPE 8.5', notes: 'High pace' },
          { name: 'Jumping Jacks', sets: 3, reps: '60 sec', restSec: 45, rpe: 'RPE 8', notes: 'Cardio finisher' },
        ],
      },
      {
        dayName: 'Saturday — Unilateral Legs, Core & Upper Endurance',
        focusTitle: 'Single-Leg Balance, Glutes & Push-Up Volume',
        durationMin: 30,
        targetIntensity: 'RPE 7.5',
        exercises: [
          { name: 'Reverse Lunges', sets: 3, reps: '12 reps/leg', restSec: 45, rpe: 'RPE 8', notes: 'Upright posture, smooth control' },
          { name: 'Close-Grip Floor Push-Ups', sets: 3, reps: '10-12 reps', restSec: 45, rpe: 'RPE 8', notes: 'Triceps & inner chest focus' },
          { name: 'Floor Glute Bridges', sets: 3, reps: '20 reps', restSec: 45, rpe: 'RPE 7.5', notes: '2s glute squeeze at top' },
          { name: 'Floor Plank & Shoulder Taps', sets: 3, reps: '40 sec', restSec: 40, rpe: 'RPE 7.5', notes: 'Anti-rotation core bracing' },
        ],
      },
      {
        dayName: 'Sunday — Active Recovery, Mobility & Breathing',
        focusTitle: 'Joint Mobility & Parasympathetic Reset',
        durationMin: 20,
        targetIntensity: 'Zone 1 (RPE 4)',
        exercises: [
          { name: 'Light Brisk Walk / Indoor March', sets: 1, reps: '10 mins easy', restSec: 0, rpe: 'RPE 4', notes: 'Gentle blood flow' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '10 mins', restSec: 0, rpe: 'RPE 4', notes: 'Deep nasal breathing and joint decompression' },
        ],
      },
    ],
  };
}

function buildCardioConditioningPlan(
  equipment: HomeEquipmentId[],
  fitnessGoal: UserAdaptiveInputs['fitnessGoal'],
  intensityLevel: UserAdaptiveInputs['intensityLevel']
): { splitName: string; routines: WorkoutRoutineDay[] } {
  const hasBike = equipment.includes('FITNESS_BIKE');
  const isBeginner = intensityLevel === 'BEGINNER_LIGHT';
  const goalLabel = fitnessGoal === 'FAT_LOSS' ? 'Fat-Burn' : 'VO2 Max & Stamina';
  return {
    splitName: `7-Day Cardio & Conditioning Protocol (${goalLabel})`,
    routines: [
      {
        dayName: 'Monday — Zone-2 Aerobic Base',
        focusTitle: 'Steady-State Fat Oxidation',
        durationMin: isBeginner ? 30 : 40,
        targetIntensity: 'Zone 2 (65% Max HR)',
        exercises: [
          hasBike
            ? { name: 'Stationary Fitness Bike (Zone-2)', sets: 1, reps: '30 mins continuous', restSec: 0, rpe: 'RPE 6.5', notes: 'Conversational pace, 80 RPM' }
            : { name: 'Brisk Walking / Incline Treadmill Walk', sets: 1, reps: '35 mins continuous', restSec: 0, rpe: 'RPE 6.5', notes: 'Steady nasal breathing' },
          { name: 'Floor Plank & Mobility Cooldown', sets: 2, reps: '45 sec', restSec: 30, rpe: 'RPE 6', notes: 'Core stabilization' },
        ],
      },
      {
        dayName: 'Tuesday — HIIT Intervals & Floor Conditioning',
        focusTitle: 'VO2 Max & EPOC Calorie Burn',
        durationMin: 30,
        targetIntensity: 'HIIT (85–90% Max HR)',
        exercises: [
          hasBike
            ? { name: 'Stationary Bike HIIT Sprints', sets: 10, reps: '20s hard / 40s easy', restSec: 40, rpe: 'RPE 9', notes: 'Explosive sprint intervals' }
            : { name: 'Jumping Jacks & Mountain Climbers HIIT', sets: 8, reps: '30s fast / 30s rest', restSec: 30, rpe: 'RPE 9', notes: 'High cadence floor intervals' },
          { name: 'Bodyweight Squats', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 7.5', notes: 'Maintain lower-body tone' },
        ],
      },
      {
        dayName: 'Wednesday — Active Recovery & Core',
        focusTitle: 'Low-Impact Mobility & Steps',
        durationMin: 25,
        targetIntensity: 'Zone 1–2 (RPE 5)',
        exercises: [
          { name: 'Brisk Walking / Light Bike Spin', sets: 1, reps: '20 mins', restSec: 0, rpe: 'RPE 5', notes: 'Flush legs and lower cortisol' },
          { name: 'Floor Stretching & Core Bracing', sets: 1, reps: '5 mins', restSec: 0, rpe: 'RPE 4', notes: 'Hip & thoracic mobility' },
        ],
      },
      {
        dayName: 'Thursday — Shadow Boxing & Tempo Cardio',
        focusTitle: 'Upper-Body Conditioning & Footwork',
        durationMin: 35,
        targetIntensity: 'RPE 7.5–8',
        exercises: [
          { name: 'Shadow Boxing Rounds', sets: 6, reps: '2 mins work / 45s rest', restSec: 45, rpe: 'RPE 8', notes: 'Fast combinations, active guard' },
          { name: 'Jumping Jacks / Jump Rope', sets: 4, reps: '60 sec', restSec: 30, rpe: 'RPE 8', notes: 'Rhythmic calf & cardio work' },
        ],
      },
      {
        dayName: 'Friday — Endurance Zone-2 + Core Finisher',
        focusTitle: 'Mitochondrial Density & Stamina',
        durationMin: 40,
        targetIntensity: 'Zone 2 (RPE 6.5)',
        exercises: [
          hasBike
            ? { name: 'Stationary Fitness Bike Endurance Ride', sets: 1, reps: '30 mins', restSec: 0, rpe: 'RPE 6.5', notes: 'Consistent wattage & cadence' }
            : { name: 'Incline Treadmill / Outdoor Jog', sets: 1, reps: '30 mins', restSec: 0, rpe: 'RPE 6.5', notes: 'Steady aerobic output' },
          { name: 'Mountain Climbers & Plank Circuit', sets: 3, reps: '30s + 30s', restSec: 45, rpe: 'RPE 7.5', notes: 'Core endurance finisher' },
        ],
      },
      {
        dayName: 'Saturday — Metabolic Bodyweight & Agility',
        focusTitle: 'Strength Maintenance & Aerobic Threshold',
        durationMin: 30,
        targetIntensity: 'RPE 7.5–8',
        exercises: [
          { name: 'Bodyweight Squats (Tempo 3-1-1)', sets: 3, reps: '15 reps', restSec: 45, rpe: 'RPE 7.5', notes: 'Preserves leg strength alongside cardio' },
          { name: 'Standard / Incline Push-Ups', sets: 3, reps: '12 reps', restSec: 45, rpe: 'RPE 7.5', notes: 'Upper-body tone & posture' },
          { name: 'Jumping Jacks', sets: 4, reps: '45 sec', restSec: 30, rpe: 'RPE 8', notes: 'Rhythmic aerobic conditioning' },
        ],
      },
      {
        dayName: 'Sunday — Restorative Spin & Mobility',
        focusTitle: 'Parasympathetic Recovery & Joint Reset',
        durationMin: 20,
        targetIntensity: 'Zone 1 (RPE 4)',
        exercises: [
          hasBike
            ? { name: 'Easy Fitness Bike Recovery Spin', sets: 1, reps: '12 mins light', restSec: 0, rpe: 'RPE 4', notes: 'Very light spin for circulation' }
            : { name: 'Light Brisk Walk / Indoor March', sets: 1, reps: '12 mins easy', restSec: 0, rpe: 'RPE 4', notes: 'Easy recovery steps' },
          { name: 'Floor Thoracic, Hip Flexor & Hamstring Mobility Flow', sets: 1, reps: '8 mins', restSec: 0, rpe: 'RPE 4', notes: 'Deep breathing and hip/hamstring release' },
        ],
      },
    ],
  };
}

function generateDynamicMealPlan(
  totalCalories: number,
  macros: { proteinGrams: number; carbsGrams: number; fatGrams: number },
  pref: UserAdaptiveInputs['dietaryPreference']
): MealItem[] {
  // Breakfast 25%, Lunch 35%, Dinner 30%, Snack 10%
  const bCals = Math.round(totalCalories * 0.25);
  const lCals = Math.round(totalCalories * 0.35);
  const dCals = Math.round(totalCalories * 0.3);
  const sCals = Math.round(totalCalories * 0.1);

  if (pref === 'VEGETARIAN') {
    return [
      {
        mealType: 'BREAKFAST',
        time: '8:00 AM',
        title: 'High-Protein Sprouted Moong & Paneer Bowl',
        calories: bCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.25),
        fatG: Math.round(macros.fatGrams * 0.25),
        ingredients: '100g low-fat paneer, 50g sprouted moong, rolled oats, chia seeds, black coffee',
      },
      {
        mealType: 'LUNCH',
        time: '1:00 PM',
        title: 'Soya Chunks & Dal Quinoa Power Thali',
        calories: lCals,
        proteinG: Math.round(macros.proteinGrams * 0.35),
        carbsG: Math.round(macros.carbsGrams * 0.35),
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '60g textured soya chunks curry, 1 bowl yellow dal, 150g cooked quinoa, mixed cucumber & tomato salad',
      },
      {
        mealType: 'SNACK',
        time: '4:30 PM',
        title: 'Greek Yogurt & Roasted Almond Energy Crunch',
        calories: sCals,
        proteinG: Math.round(macros.proteinGrams * 0.1),
        carbsG: Math.round(macros.carbsGrams * 0.1),
        fatG: Math.round(macros.fatGrams * 0.1),
        ingredients: '150g unflavored Greek yogurt, 15g raw almonds, 1 tsp honey, green tea',
      },
      {
        mealType: 'DINNER',
        time: '8:00 PM',
        title: 'Tofu Palak & Vegetable Stir-Fry with Multigrain Roti',
        calories: dCals,
        proteinG: Math.round(macros.proteinGrams * 0.3),
        carbsG: Math.round(macros.carbsGrams * 0.3),
        fatG: Math.round(macros.fatGrams * 0.3),
        ingredients: '150g firm tofu cubes in spinach gravy, 2 multigrain rotis, fresh olive oil drizzle',
      },
    ];
  } else if (pref === 'VEGAN') {
    return [
      {
        mealType: 'BREAKFAST',
        time: '8:00 AM',
        title: 'Tofu Scramble & Avocado Sourdough Toast',
        calories: bCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.25),
        fatG: Math.round(macros.fatGrams * 0.25),
        ingredients: '150g crumbled turmeric tofu, 2 slices toasted sourdough, 40g fresh avocado, black coffee',
      },
      {
        mealType: 'LUNCH',
        time: '1:00 PM',
        title: 'Spiced Chickpea & Tempeh Mediterranean Bowl',
        calories: lCals,
        proteinG: Math.round(macros.proteinGrams * 0.35),
        carbsG: Math.round(macros.carbsGrams * 0.35),
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '100g organic tempeh strips, 100g boiled chickpeas, 150g brown rice, tahini lemon dressing',
      },
      {
        mealType: 'SNACK',
        time: '4:30 PM',
        title: 'Pea Protein Shake with Walnuts & Blueberries',
        calories: sCals,
        proteinG: Math.round(macros.proteinGrams * 0.15),
        carbsG: Math.round(macros.carbsGrams * 0.1),
        fatG: Math.round(macros.fatGrams * 0.1),
        ingredients: '1 scoop plant pea/rice protein isolate, 200ml almond milk, 20g walnuts, berries',
      },
      {
        mealType: 'DINNER',
        time: '8:00 PM',
        title: 'Hearty Lentil Soup with Steamed Broccoli & Sweet Potato',
        calories: dCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.3),
        fatG: Math.round(macros.fatGrams * 0.3),
        ingredients: '200g brown lentil soup, 150g roasted sweet potatoes, 100g steamed broccoli with garlic',
      },
    ];
  } else if (pref === 'EGGETARIAN') {
    return [
      {
        mealType: 'BREAKFAST',
        time: '8:00 AM',
        title: '4-Egg Herb Omelette with Steel-Cut Oats',
        calories: bCals,
        proteinG: Math.round(macros.proteinGrams * 0.3),
        carbsG: Math.round(macros.carbsGrams * 0.2),
        fatG: Math.round(macros.fatGrams * 0.25),
        ingredients: '3 whole eggs + 1 egg white omelette with bell peppers, 40g steel-cut oats with cinnamon',
      },
      {
        mealType: 'LUNCH',
        time: '1:00 PM',
        title: 'Egg Bhurji Curry with Jeera Brown Rice & Dal',
        calories: lCals,
        proteinG: Math.round(macros.proteinGrams * 0.35),
        carbsG: Math.round(macros.carbsGrams * 0.35),
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '4 spiced scrambled eggs, 1 cup yellow moong dal, 150g brown rice, green salad',
      },
      {
        mealType: 'SNACK',
        time: '4:30 PM',
        title: 'Whey Protein Shake with Roasted Almonds',
        calories: sCals,
        proteinG: Math.round(macros.proteinGrams * 0.1),
        carbsG: Math.round(macros.carbsGrams * 0.1),
        fatG: Math.round(macros.fatGrams * 0.1),
        ingredients: '1 scoop whey protein, 15g California almonds, green tea',
      },
      {
        mealType: 'DINNER',
        time: '8:00 PM',
        title: 'Grilled Paneer & Egg Salad Bowl with Olive Oil',
        calories: dCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.35),
        fatG: Math.round(macros.fatGrams * 0.3),
        ingredients: '100g grilled paneer, 2 boiled eggs sliced, large romaine & cherry tomato salad, light vinaigrette',
      },
    ];
  } else if (pref === 'KETO') {
    return [
      {
        mealType: 'BREAKFAST',
        time: '8:00 AM',
        title: 'Scrambled Eggs in Butter with Sliced Avocado',
        calories: bCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: 6,
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '3 whole pasture-raised eggs scrambled in grass-fed butter, half sliced avocado, black coffee',
      },
      {
        mealType: 'LUNCH',
        time: '1:00 PM',
        title: 'Grilled Herb Chicken with Garlic Sauteed Spinach',
        calories: lCals,
        proteinG: Math.round(macros.proteinGrams * 0.4),
        carbsG: 8,
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '200g grilled skinless chicken breast, 150g spinach sauteed in extra virgin olive oil, parmesan shavings',
      },
      {
        mealType: 'SNACK',
        time: '4:30 PM',
        title: 'Macadamia & Walnut Ketogenic Trail Mix',
        calories: sCals,
        proteinG: 6,
        carbsG: 4,
        fatG: Math.round(macros.fatGrams * 0.15),
        ingredients: '25g macadamia nuts, 15g walnuts, green tea',
      },
      {
        mealType: 'DINNER',
        time: '8:00 PM',
        title: 'Wild Salmon Fillet with Asparagus in Herb Butter',
        calories: dCals,
        proteinG: Math.round(macros.proteinGrams * 0.35),
        carbsG: 6,
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '180g pan-seared wild salmon, 100g grilled asparagus spears, lemon herb butter glaze',
      },
    ];
  } else {
    // BALANCED_NON_VEG (Default)
    return [
      {
        mealType: 'BREAKFAST',
        time: '8:00 AM',
        title: 'Golden Scrambled Eggs, Oatmeal & Berries',
        calories: bCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.25),
        fatG: Math.round(macros.fatGrams * 0.25),
        ingredients: '3 whole eggs scrambled, 50g rolled oats with almond milk, fresh blueberries, black coffee',
      },
      {
        mealType: 'LUNCH',
        time: '1:00 PM',
        title: 'Grilled Lemon Herb Chicken & Brown Rice Bowl',
        calories: lCals,
        proteinG: Math.round(macros.proteinGrams * 0.35),
        carbsG: Math.round(macros.carbsGrams * 0.35),
        fatG: Math.round(macros.fatGrams * 0.35),
        ingredients: '180g grilled chicken breast, 150g steamed brown rice, steamed broccoli & carrots with virgin olive oil',
      },
      {
        mealType: 'SNACK',
        time: '4:30 PM',
        title: 'Greek Yogurt with Whey & Raw Walnuts',
        calories: sCals,
        proteinG: Math.round(macros.proteinGrams * 0.15),
        carbsG: Math.round(macros.carbsGrams * 0.1),
        fatG: Math.round(macros.fatGrams * 0.1),
        ingredients: '150g unflavored Greek yogurt, 1 scoop whey isolate, 15g California walnuts, green tea',
      },
      {
        mealType: 'DINNER',
        time: '8:00 PM',
        title: 'Pan-Seared Salmon (or Lean Steak) with Roasted Sweet Potato',
        calories: dCals,
        proteinG: Math.round(macros.proteinGrams * 0.25),
        carbsG: Math.round(macros.carbsGrams * 0.3),
        fatG: Math.round(macros.fatGrams * 0.3),
        ingredients: '160g wild salmon fillet, 150g roasted sweet potatoes, mixed green salad with lemon vinaigrette',
      },
    ];
  }
}

function generateAdaptiveAgenda(
  workHours: number,
  intensity: UserAdaptiveInputs['intensityLevel']
): AdaptiveLifeBlueprint['productivityAgenda'] {
  const isHighIntensity = intensity === 'HIGH_INTENSITY' || intensity === 'MAX_BEAST';

  return [
    {
      time: '6:30 AM',
      title: 'Morning Sunlight, Hydration & Mobility Priming',
      category: 'WELLNESS',
      priority: 'HIGH',
      badge: 'Habit',
      icon: '☼',
      notes: '500ml water with electrolytes + 10 mins mobility stretches to calibrate circadian rhythm',
    },
    {
      time: '7:15 AM',
      title: isHighIntensity ? 'High-Intensity Training Session' : 'Progressive Resistance Workout',
      category: 'WELLNESS',
      priority: 'HIGH',
      badge: 'Planned',
      icon: '♡',
      notes: 'Execute target workout routine with prescribed RPE and rest periods',
    },
    {
      time: '8:30 AM',
      title: 'Nutrient-Dense Breakfast & Hydration Refuel',
      category: 'WELLNESS',
      priority: 'MEDIUM',
      badge: 'Nutrition',
      icon: '♧',
      notes: 'Protein synthesis window + log breakfast calories',
    },
    {
      time: '9:15 AM',
      title: `Deep Work Block 1 (${Math.round(workHours * 0.45)}h Core Focus)`,
      category: 'PRODUCTIVITY',
      priority: 'HIGH',
      badge: 'Deep Work',
      icon: '◎',
      notes: 'Zero-distraction flow state on top priority project deliverable',
    },
    {
      time: '1:00 PM',
      title: 'Mindful Lunch & Financial Pulse Check',
      category: 'FINANCE',
      priority: 'MEDIUM',
      badge: 'Review',
      icon: '₹',
      notes: 'Review daily cash flows, upcoming bills, and portfolio benchmark',
    },
    {
      time: '2:15 PM',
      title: `Deep Work Block 2 (${Math.round(workHours * 0.35)}h Execution)`,
      category: 'PRODUCTIVITY',
      priority: 'MEDIUM',
      badge: 'Deep Work',
      icon: '⌘',
      notes: 'Secondary tasks, communications, code reviews, and meetings',
    },
    {
      time: '5:30 PM',
      title: 'Skill & Learning Acceleration Session',
      category: 'LEARNING',
      priority: 'MEDIUM',
      badge: 'Study',
      icon: '▧',
      notes: '45 mins focused on system design / quantitative finance curriculum',
    },
    {
      time: '8:30 PM',
      title: 'Evening Life Administration & Circadian Shutdown',
      category: 'LIFEADMIN',
      priority: 'LOW',
      badge: 'Shutdown',
      icon: '☾',
      notes: 'Check document reminders, log daily water/macros, prepare tomorrow agenda',
    },
  ];
}
