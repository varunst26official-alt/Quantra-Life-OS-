import React, { useState, useEffect } from 'react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useAuthStore } from '@/stores/authStore';
import { SectionHero } from '@/components/layout/SectionHero';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import { backgroundTimerManager } from '@/services/backgroundTimerService';
import { ExerciseDemoVisual } from '@/components/wellness/ExerciseDemoVisual';
import { InteractiveWorkoutDrawer } from '@/components/wellness/InteractiveWorkoutDrawer';
import { FoodScannerModal } from '@/components/wellness/FoodScannerModal';
import { getExerciseGuide } from '@/services/exerciseGuides';
import {
  searchVerifiedFoods,
  calculateFromPer100g,
  summarizeDailyNutrition,
  VerifiedFoodItem,
} from '@/services/nutritionService';
import {
  Heart,
  Activity,
  Flame,
  Droplets,
  Plus,
  RotateCcw,
  AlertCircle,
  Dumbbell,
  Sparkles,
  CheckCircle2,
  Clock,
  Play,
  Pause,
  Trash2,
  Filter,
  Check,
  Utensils,
  Calendar,
  Zap,
  SlidersHorizontal,
  Camera,
  ScanBarcode,
  Search,
  Copy,
  FileText,
  Bell,
  Volume2,
  Pencil,
  Upload,
} from 'lucide-react';
import {
  getSoundPreferences,
  saveSoundPreferences,
  previewSound,
  getCustomSounds,
  addCustomSound,
  deleteCustomSound,
  CustomSoundItem,
  TIMER_SOUND_OPTIONS,
  NOTIFICATION_SOUND_OPTIONS,
  SoundPreferences,
} from '@/utils/soundEffects';
import {
  getWaterReminderSettings,
  scheduleWaterReminders,
  triggerWaterReminderNotification,
  getNextWaterReminderTimestamp,
  WaterReminderSettings,
} from '@/services/waterReminderService';
import { motion, AnimatePresence } from 'framer-motion';
import { ExerciseDefinition, MealType } from '@/types/lifeos';
import {
  WORKOUT_STYLE_OPTIONS,
  HOME_EQUIPMENT_OPTIONS,
  WorkoutStyle,
  HomeEquipmentId,
  WorkoutRoutineDay,
  ExerciseItem,
} from '@/services/adaptiveLifeEngine';

// Clinically categorized exercise database
const EXERCISE_CATALOG: ExerciseDefinition[] = [
  {
    id: 'barbell_bench',
    name: 'Barbell Flat Bench Press',
    muscleGroup: 'Chest',
    targetSubMuscles: 'Pectoralis Major, Sternal Head, Anterior Deltoid',
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Retract scapula', 'Tuck elbows at 45-degree angle', 'Drive feet through the floor'],
  },
  {
    id: 'incline_dumbbell',
    name: 'Incline Dumbbell Press',
    muscleGroup: 'Chest',
    targetSubMuscles: 'Clavicular Head (Upper Chest), Front Delts',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Set bench at 30 degrees', 'Controlled eccentric 3 seconds', 'Converge dumbbells slightly at apex'],
  },
  {
    id: 'lat_pulldown',
    name: 'Lat Pulldown (Neutral/Wide Grip)',
    muscleGroup: 'Back',
    targetSubMuscles: 'Latissimus Dorsi, Teres Major, Rhomboids',
    equipment: 'Cable',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Depress shoulder blades first', 'Pull bar to upper sternum', 'Avoid excessive torso swinging'],
  },
  {
    id: 'barbell_row',
    name: 'Bent-Over Barbell Row',
    muscleGroup: 'Back',
    targetSubMuscles: 'Mid Traps, Rhomboids, Latissimus Dorsi',
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Hinge hips back at 45 degrees', 'Pull with elbows towards hip crease', 'Maintain neutral lumbar spine'],
  },
  {
    id: 'barbell_squat',
    name: 'Barbell Back Squat',
    muscleGroup: 'Legs',
    targetSubMuscles: 'Quadriceps, Gluteus Maximus, Adductor Magnus',
    equipment: 'Barbell',
    difficulty: 'Advanced',
    mechanics: 'Compound',
    cues: ['Brace core with Valsalva maneuver', 'Break at hips and knees together', 'Knees track over toes'],
  },
  {
    id: 'romanian_deadlift',
    name: 'Romanian Deadlift (RDL)',
    muscleGroup: 'Legs',
    targetSubMuscles: 'Hamstrings, Gluteus Maximus, Erector Spinae',
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Soft bend in knees', 'Push hips back towards the wall', 'Stop when hamstrings reach full stretch'],
  },
  {
    id: 'overhead_press',
    name: 'Standing Overhead Barbell Press',
    muscleGroup: 'Shoulders',
    targetSubMuscles: 'Anterior & Lateral Deltoids, Triceps',
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Squeeze glutes and brace core', 'Press vertical bar path', 'Lockout directly over midfoot'],
  },
  {
    id: 'tricep_rope',
    name: 'Triceps Rope Pushdown',
    muscleGroup: 'Arms',
    targetSubMuscles: 'Triceps Brachii Lateral & Medial Heads',
    equipment: 'Cable',
    difficulty: 'Beginner',
    mechanics: 'Isolation',
    cues: ['Keep elbows pinned to ribcage', 'Flare rope outward at bottom', 'Full contraction 1 second'],
  },
  {
    id: 'cable_curl',
    name: 'Biceps Cable Curl',
    muscleGroup: 'Arms',
    targetSubMuscles: 'Biceps Brachii, Brachialis',
    equipment: 'Cable',
    difficulty: 'Beginner',
    mechanics: 'Isolation',
    cues: ['Constant tension on cable', 'Avoid shoulder flexion', 'Controlled eccentric phase'],
  },
  {
    id: 'zone2_cardio',
    name: 'Incline Treadmill Walk (Zone 2)',
    muscleGroup: 'Cardio',
    targetSubMuscles: 'Cardiovascular System, Mitochondrial Density',
    equipment: 'Machine',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Keep heart rate between 60-70% max HR', 'Nasal breathing pace', '30-45 minutes continuous'],
  },
  {
    id: 'flat_db_press',
    name: 'Flat Dumbbell Press',
    muscleGroup: 'Chest',
    targetSubMuscles: 'Pectoralis Major, Anterior Deltoid, Triceps',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Set adjustable bench flat (0°)', 'Lower dumbbells 3s to chest line', 'Press evenly without flaring elbows'],
  },
  {
    id: 'seated_db_shoulder_press',
    name: 'Seated Dumbbell Shoulder Press',
    muscleGroup: 'Shoulders',
    targetSubMuscles: 'Anterior & Lateral Deltoids, Triceps',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Set adjustable bench at 75°', 'Brace core against backrest', 'Press overhead without shrugging'],
  },
  {
    id: 'db_lateral_raise',
    name: 'Dumbbell Lateral Raises',
    muscleGroup: 'Shoulders',
    targetSubMuscles: 'Lateral (Medial) Deltoid',
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    mechanics: 'Isolation',
    cues: ['Use light dumbbell pair', 'Lead with elbows to shoulder height', 'Control the lowering phase'],
  },
  {
    id: 'chest_supported_db_row',
    name: 'Chest-Supported Dumbbell Row',
    muscleGroup: 'Back',
    targetSubMuscles: 'Mid Traps, Rhomboids, Latissimus Dorsi',
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Set adjustable bench to 30° incline', 'Pull dumbbells toward hip pockets', 'Pause 1s at peak squeeze'],
  },
  {
    id: 'single_arm_db_row',
    name: 'Single-Arm Dumbbell Row',
    muscleGroup: 'Back',
    targetSubMuscles: 'Latissimus Dorsi, Rear Delts, Core Anti-Rotation',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Brace one hand on flat bench', 'Keep spine neutral', 'Pull elbow past torso'],
  },
  {
    id: 'goblet_squat',
    name: 'Goblet Squat (Dumbbell)',
    muscleGroup: 'Legs',
    targetSubMuscles: 'Quadriceps, Glutes, Core',
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Hold heavy dumbbell vertically at chest', 'Sit hips between knees', 'Drive through mid-foot'],
  },
  {
    id: 'bulgarian_split_squat',
    name: 'Bulgarian Split Squat (Bench)',
    muscleGroup: 'Legs',
    targetSubMuscles: 'Quadriceps, Gluteus Maximus',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Place rear foot laces on bench', 'Lower back knee toward floor', 'Keep front knee tracking over toes'],
  },
  {
    id: 'db_rdl',
    name: 'Dumbbell Romanian Deadlift (RDL)',
    muscleGroup: 'Legs',
    targetSubMuscles: 'Hamstrings, Glutes, Erector Spinae',
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    mechanics: 'Compound',
    cues: ['Keep dumbbells close to shins', 'Push hips straight back', 'Stop when hamstrings reach full stretch'],
  },
  {
    id: 'incline_db_curl',
    name: 'Incline / Seated Dumbbell Curl',
    muscleGroup: 'Arms',
    targetSubMuscles: 'Biceps Brachii, Brachialis',
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    mechanics: 'Isolation',
    cues: ['Keep upper arms pinned', 'Supinate palms at the top', 'Slow 2-3s eccentric'],
  },
  {
    id: 'floor_pushup',
    name: 'Floor Push-Ups / Bodyweight Squat',
    muscleGroup: 'Chest',
    targetSubMuscles: 'Pectorals, Triceps, Core / Quads',
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Maintain rigid plank line', 'Full range of motion', 'Controlled breathing'],
  },
  {
    id: 'stationary_bike',
    name: 'Stationary / Fitness Bike',
    muscleGroup: 'Cardio',
    targetSubMuscles: 'Cardiovascular Endurance, Quads, Calves',
    equipment: 'Machine',
    difficulty: 'Beginner',
    mechanics: 'Compound',
    cues: ['Keep cadence 75-90 RPM', 'Adjust resistance for Zone-2 or HIIT', 'Relax shoulders'],
  },
];

const CARDIO_ACTIVITIES: Array<{ name: string; met: number }> = [
  { name: 'Brisk Walking', met: 3.8 },
  { name: 'Incline Treadmill Walk', met: 6.0 },
  { name: 'Stationary / Fitness Bike', met: 7.0 },
  { name: 'Outdoor Cycling', met: 7.5 },
  { name: 'Running / Jogging', met: 9.0 },
  { name: 'HIIT Sprint Intervals', met: 11.0 },
  { name: 'Jump Rope', met: 10.5 },
  { name: 'Rowing Machine', met: 8.5 },
  { name: 'Elliptical Trainer', met: 6.5 },
  { name: 'Stair Climber', met: 8.5 },
  { name: 'Swimming', met: 8.0 },
  { name: 'Jumping Jacks / Floor Cardio', met: 8.0 },
  { name: 'Shadow Boxing', met: 7.5 },
];

const WEEKDAYS_LIST = [
  { key: 'Monday', short: 'Mon', index: 1 },
  { key: 'Tuesday', short: 'Tue', index: 2 },
  { key: 'Wednesday', short: 'Wed', index: 3 },
  { key: 'Thursday', short: 'Thu', index: 4 },
  { key: 'Friday', short: 'Fri', index: 5 },
  { key: 'Saturday', short: 'Sat', index: 6 },
  { key: 'Sunday', short: 'Sun', index: 0 },
];

export const WellnessWorkspace: React.FC = () => {
  const {
    wellness,
    userInputs,
    activeBlueprint,
    setIsAiModalOpen,
    updateBodyMetrics,
    logWater,
    resetWater,
    logCalories,
    updateWorkoutPreferences,
    updateCoachProfile,
    submitWorkoutFeedback,
    workoutSessions,
    recordWorkoutSession,
    deleteWorkoutSession,
    mealLogs,
    addMealLog,
    updateMealLog,
    duplicateMealLog,
    deleteMealLog,
  } = useLifeOSStore();

  const [scannerModalOpen, setScannerModalOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'PHOTO' | 'BARCODE' | 'LABEL'>('PHOTO');
  const [foodSearchQuery, setFoodSearchQuery] = useState('');
  const [selectedVerifiedFood, setSelectedVerifiedFood] = useState<VerifiedFoodItem | null>(null);
  const [selectedFoodGrams, setSelectedFoodGrams] = useState<number>(100);

  // Logged Meal Servings Edit State
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editingServings, setEditingServings] = useState<number>(1);

  // Sound & Notification Preferences State
  const [soundModalOpen, setSoundModalOpen] = useState(false);
  const [soundPrefs, setSoundPrefs] = useState<SoundPreferences>(() => getSoundPreferences());
  const [customSounds, setCustomSounds] = useState<CustomSoundItem[]>(() => getCustomSounds());

  useModalDismiss(soundModalOpen, () => setSoundModalOpen(false), 'sound-preferences');

  // Water Goal Reminders State
  const [waterReminders, setWaterReminders] = useState<WaterReminderSettings>(() =>
    getWaterReminderSettings()
  );

  // Workspace subtab: 'OVERVIEW' | 'WORKOUTS' | 'NUTRITION'
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'WORKOUTS' | 'NUTRITION'>('OVERVIEW');

  const todaySessionDate = new Date().toISOString().split('T')[0];
  const todaysWorkoutSessions = workoutSessions.filter((s) => s.date === todaySessionDate);

  // Body Metrics Slider State
  const [height, setHeight] = useState(wellness.heightCm || 170);
  const [weight, setWeight] = useState(wellness.weightKg || 70);

  // Phase 2: Live Workout Session Builder State (persisted across refreshes per user)
  const activeAuthUser = useAuthStore((s) => s.user);
  const liveSetsStorageKey = `quantra_live_sets_${
    (activeAuthUser?.email || activeAuthUser?.id || 'guest').toLowerCase().replace(/[^a-z0-9]/g, '_')
  }`;
  const [activeExerciseId, setActiveExerciseId] = useState(EXERCISE_CATALOG[0].id);
  const [workoutDuration, setWorkoutDuration] = useState(45);
  const [workoutNotes, setWorkoutNotes] = useState('');
  const [liveSets, setLiveSets] = useState<
    Array<{
      exerciseId: string;
      exerciseName: string;
      muscleGroup: string;
      setNumber: number;
      weightKg: number;
      reps: number;
      rpe: number;
    }>
  >(() => {
    try {
      const raw = localStorage.getItem(liveSetsStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(liveSetsStorageKey, JSON.stringify(liveSets));
    } catch {
      // Ignore storage quota errors
    }
  }, [liveSets, liveSetsStorageKey]);

  // Current Set Inputs
  const [currentWeight, setCurrentWeight] = useState(10);
  const [currentReps, setCurrentReps] = useState(10);
  const [currentRpe, setCurrentRpe] = useState(8);

  // Exercise Filter
  const [exerciseFilter, setExerciseFilter] = useState<string>('ALL');

  // Custom / Prescribed Exercise Override Name (when loaded from Today's Plan)
  const [customExerciseName, setCustomExerciseName] = useState<string | null>(null);
  const [activeDrawerExercise, setActiveDrawerExercise] = useState<ExerciseItem | null>(null);
  const [expandedGuides, setExpandedGuides] = useState<Record<number, boolean>>({});

  // Selected Day for Weekly Workout Plan Viewer (defaults to Today)
  const todayDayIndex = new Date().getDay();
  const todayWeekday = WEEKDAYS_LIST.find((d) => d.index === todayDayIndex) || WEEKDAYS_LIST[0];
  const [selectedPlanDay, setSelectedPlanDay] = useState<string>(todayWeekday.key);

  // Cardio & Conditioning Logger State
  const [cardioActivity, setCardioActivity] = useState<string>(CARDIO_ACTIVITIES[2].name); // Stationary / Fitness Bike
  const [cardioDuration, setCardioDuration] = useState<number>(25);
  const [cardioIntensity, setCardioIntensity] = useState<'Low' | 'Moderate' | 'High'>('Moderate');
  const [cardioDistance, setCardioDistance] = useState<string>('');
  const [cardioCaloriesOverride, setCardioCaloriesOverride] = useState<string>('');
  const [cardioTimerRemaining, setCardioTimerRemaining] = useState<number | null>(null);
  const [isCardioTimerRunning, setIsCardioTimerRunning] = useState(false);
  const [cardioTimerCompleted, setCardioTimerCompleted] = useState(false);

  const cardioTargetSeconds = Math.max(60, Math.round(Number(cardioDuration) || 25) * 60);
  const cardioDisplaySeconds = cardioTimerRemaining !== null ? cardioTimerRemaining : cardioTargetSeconds;

  const handleToggleLoggerCardioTimer = () => {
    if (cardioTimerCompleted) return;
    if (isCardioTimerRunning) {
      setIsCardioTimerRunning(false);
      backgroundTimerManager.pauseTimer(2003);
    } else {
      const startFrom = Math.max(1, cardioDisplaySeconds);
      setCardioTimerRemaining(startFrom);
      setIsCardioTimerRunning(true);
      backgroundTimerManager.startCountdown({
        id: 2003,
        title: `🔥 ${cardioActivity}`,
        category: 'WORKOUT',
        totalSeconds: startFrom,
        onTick: (left) => setCardioTimerRemaining(left),
        onComplete: () => {
          setCardioTimerRemaining(0);
          setIsCardioTimerRunning(false);
          setCardioTimerCompleted(true);
          showToast(`🎉 ${cardioActivity} timer complete!`);
        },
      });
    }
  };

  const handleResetLoggerCardioTimer = () => {
    setIsCardioTimerRunning(false);
    setCardioTimerRemaining(null);
    setCardioTimerCompleted(false);
    backgroundTimerManager.stopTimer(2003);
  };

  // Rest Timer State
  const [restSeconds, setRestSeconds] = useState<number | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Phase 3: Meal Logger State (Zero Preloaded Defaults; User Defined)
  const [mealType, setMealType] = useState<MealType>('LUNCH');
  const [mealName, setMealName] = useState('');
  const [mealCalories, setMealCalories] = useState<number>(0);
  const [mealProtein, setMealProtein] = useState<number>(0);
  const [mealCarbs, setMealCarbs] = useState<number>(0);
  const [mealFat, setMealFat] = useState<number>(0);
  const [mealPortion, setMealPortion] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Rest Timer Countdown Effect with Lock-Screen Notification Support
  useEffect(() => {
    // Check if background timer was already running across tab switch
    const currentRemaining = backgroundTimerManager.getCurrentSeconds(2001);
    if (currentRemaining !== null && currentRemaining > 0 && !isTimerRunning) {
      setRestSeconds(currentRemaining);
      setIsTimerRunning(true);
    }

    if (isTimerRunning && restSeconds !== null && restSeconds > 0) {
      backgroundTimerManager.startCountdown({
        id: 2001,
        title: '🏋️ Workout Rest Timer',
        category: 'WORKOUT',
        totalSeconds: restSeconds,
        preserveIfRunning: true,
        onTick: (secondsLeft) => {
          setRestSeconds(secondsLeft);
        },
        onComplete: () => {
          setRestSeconds(0);
          setIsTimerRunning(false);
          showToast('⏰ Rest period complete! Time for the next set.');
        },
      });
    } else if (!isTimerRunning) {
      backgroundTimerManager.pauseTimer(2001);
    }

    return () => {
      backgroundTimerManager.detachHandlers(2001);
    };
  }, [isTimerRunning]);

  // Resume active water reminders on mount if enabled (preserving active countdown)
  useEffect(() => {
    if (!waterReminders.enabled) return;
    void scheduleWaterReminders(
      waterReminders,
      () => {
        const w = useLifeOSStore.getState().wellness;
        return {
          logged: w.waterLitersLogged,
          target: w.waterTargetLiters || activeBlueprint.dailyWaterTargetLiters || 2.5,
        };
      },
      (msg) => showToast(msg),
      { preserveExistingSchedule: true }
    );
  }, [waterReminders.enabled, waterReminders.intervalMinutes, waterReminders.anytime]);

  const startRestTimer = (seconds: number) => {
    setRestSeconds(seconds);
    setIsTimerRunning(true);
    backgroundTimerManager.startCountdown({
      id: 2001,
      title: '🏋️ Workout Rest Timer',
      category: 'WORKOUT',
      totalSeconds: seconds,
      onTick: (secondsLeft) => {
        setRestSeconds(secondsLeft);
      },
      onComplete: () => {
        setRestSeconds(0);
        setIsTimerRunning(false);
        showToast('⏰ Rest period complete! Time for the next set.');
      },
    });
  };

  // Adult BMI Formula: Weight (kg) / [Height (m)]^2
  const heightM = height / 100;
  const bmi = Math.round((weight / (heightM * heightM)) * 10) / 10;

  const getBmiCategory = (val: number) => {
    if (val < 18.5) return { label: 'Underweight', color: 'text-amber-700 bg-amber-50 border-amber-200' };
    if (val < 25.0) return { label: 'Normal / Healthy', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
    if (val < 30.0) return { label: 'Overweight', color: 'text-orange-700 bg-orange-50 border-orange-200' };
    return { label: 'Obesity Range', color: 'text-rose-700 bg-rose-50 border-rose-200' };
  };

  const bmiCat = getBmiCategory(bmi);
  const waterProgress = wellness.waterTargetLiters > 0 ? Math.min(100, Math.round((wellness.waterLitersLogged / wellness.waterTargetLiters) * 100)) : 0;
  const calorieProgress = wellness.caloriesTarget > 0 ? Math.min(100, Math.round((wellness.caloriesLogged / wellness.caloriesTarget) * 100)) : 0;

  // Macronutrient Totals from Meal Logs
  const totalProteinLogged = mealLogs.reduce((acc, m) => acc + m.proteinGrams, 0);
  const totalCarbsLogged = mealLogs.reduce((acc, m) => acc + m.carbsGrams, 0);
  const totalFatLogged = mealLogs.reduce((acc, m) => acc + m.fatGrams, 0);

  const handleMetricsSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateBodyMetrics(height, weight);
    showToast('Body metrics saved and persisted to database!');
  };

  // Phase 2: Add Set Handler
  const handleAddSet = () => {
    const exercise = EXERCISE_CATALOG.find((e) => e.id === activeExerciseId) || EXERCISE_CATALOG[0];
    const effectiveName = customExerciseName || exercise.name;
    const effectiveId = customExerciseName
      ? `prescribed_${customExerciseName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
      : exercise.id;
    const newSetNumber = liveSets.filter((s) => s.exerciseId === effectiveId).length + 1;

    setLiveSets([
      ...liveSets,
      {
        exerciseId: effectiveId,
        exerciseName: effectiveName,
        muscleGroup: exercise.muscleGroup,
        setNumber: newSetNumber,
        weightKg: Number(currentWeight),
        reps: Number(currentReps),
        rpe: Number(currentRpe),
      },
    ]);

    startRestTimer(90);
    showToast(`Set logged: ${effectiveName} · ${currentWeight}kg × ${currentReps} reps!`);
  };

  // Resolve routine for a given day of the week
  const resolveRoutineForDay = (dayName: string): WorkoutRoutineDay | null => {
    if (!activeBlueprint?.routines || activeBlueprint.routines.length === 0) return null;
    const directMatch = activeBlueprint.routines.find((r) =>
      r.dayName.toLowerCase().includes(dayName.toLowerCase())
    );
    if (directMatch) return directMatch;

    const routineCount = activeBlueprint.routines.length;
    switch (dayName) {
      case 'Monday':
        return activeBlueprint.routines[0] || null;
      case 'Tuesday':
        return routineCount >= 4 ? activeBlueprint.routines[1] : null;
      case 'Wednesday':
        return routineCount >= 2 ? activeBlueprint.routines[1] : null;
      case 'Thursday':
        return routineCount >= 4 ? activeBlueprint.routines[2] : null;
      case 'Friday':
        return routineCount >= 3 ? activeBlueprint.routines[routineCount - 2] : null;
      case 'Saturday':
        return routineCount >= 4 ? activeBlueprint.routines[routineCount - 1] : null;
      case 'Sunday':
      default:
        return null;
    }
  };

  const activePlanRoutine = resolveRoutineForDay(selectedPlanDay);

  const matchCatalogExercise = (name: string): ExerciseDefinition => {
    const lower = name.toLowerCase();
    if (lower.includes('incline') && lower.includes('press')) return EXERCISE_CATALOG.find((e) => e.id === 'incline_dumbbell') || EXERCISE_CATALOG[0];
    if (lower.includes('flat') && lower.includes('dumbbell')) return EXERCISE_CATALOG.find((e) => e.id === 'flat_db_press') || EXERCISE_CATALOG[0];
    if (lower.includes('shoulder press') || lower.includes('overhead')) return EXERCISE_CATALOG.find((e) => e.id === 'seated_db_shoulder_press') || EXERCISE_CATALOG[0];
    if (lower.includes('lateral raise')) return EXERCISE_CATALOG.find((e) => e.id === 'db_lateral_raise') || EXERCISE_CATALOG[0];
    if (lower.includes('chest-supported')) return EXERCISE_CATALOG.find((e) => e.id === 'chest_supported_db_row') || EXERCISE_CATALOG[0];
    if (lower.includes('single-arm') || lower.includes('one-arm')) return EXERCISE_CATALOG.find((e) => e.id === 'single_arm_db_row') || EXERCISE_CATALOG[0];
    if (lower.includes('goblet')) return EXERCISE_CATALOG.find((e) => e.id === 'goblet_squat') || EXERCISE_CATALOG[0];
    if (lower.includes('bulgarian') || lower.includes('step-up')) return EXERCISE_CATALOG.find((e) => e.id === 'bulgarian_split_squat') || EXERCISE_CATALOG[0];
    if (lower.includes('romanian') || lower.includes('rdl')) return EXERCISE_CATALOG.find((e) => e.id === 'db_rdl') || EXERCISE_CATALOG[0];
    if (lower.includes('curl')) return EXERCISE_CATALOG.find((e) => e.id === 'incline_db_curl') || EXERCISE_CATALOG[0];
    if (lower.includes('bike')) return EXERCISE_CATALOG.find((e) => e.id === 'stationary_bike') || EXERCISE_CATALOG[0];
    if (lower.includes('push-up') || lower.includes('squat') || lower.includes('lunge') || lower.includes('plank')) return EXERCISE_CATALOG.find((e) => e.id === 'floor_pushup') || EXERCISE_CATALOG[0];
    return EXERCISE_CATALOG[0];
  };

  const inferExerciseMuscleGroup = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('face pull') || lower.includes('rear delt') || lower.includes('lateral raise') || lower.includes('shoulder') || lower.includes('overhead') || lower.includes('military') || lower.includes('pike') || lower.includes('y-t-w') || lower.includes('snow angel')) return 'Shoulders';
    if (lower.includes('squat') || lower.includes('lunge') || lower.includes('deadlift') || lower.includes('rdl') || lower.includes('leg ') || lower.includes('glute') || lower.includes('hip thrust') || lower.includes('calf') || lower.includes('step-up')) return 'Legs';
    if (lower.includes('pulldown') || lower.includes('pull-up') || lower.includes('pullup') || lower.includes('superman') || lower.includes('dead hang') || /\brows?\b/.test(lower)) return 'Back';
    if (lower.includes('curl') || lower.includes('tricep') || lower.includes('skull crusher')) return 'Arms';
    if (lower.includes('plank') || lower.includes('deadbug') || lower.includes('hollow') || lower.includes('bird-dog') || lower.includes('leg / knee raise')) return 'Core';
    if (lower.includes('bench') || lower.includes('chest') || lower.includes('push-up') || lower.includes('pushup') || lower.includes('fly') || lower.includes('hex press')) return 'Chest';
    return matchCatalogExercise(name).muscleGroup;
  };

  const parseNumericReps = (repsStr: string): number => {
    const match = repsStr.match(/(\d+)/);
    return match ? Number(match[1]) : 10;
  };

  const handleLoadExerciseIntoLogger = (ex: ExerciseItem) => {
    const matched = matchCatalogExercise(ex.name);
    setActiveExerciseId(matched.id);
    setCustomExerciseName(ex.name);
    setCurrentReps(parseNumericReps(ex.reps));
    if (ex.name.toLowerCase().includes('bike') || ex.name.toLowerCase().includes('plank') || ex.name.toLowerCase().includes('jumping') || ex.name.toLowerCase().includes('bodyweight')) {
      setCurrentWeight(0);
    }
    showToast(`Loaded "${ex.name}" into Set Logger!`);
  };

  const handleQuickLogPrescribedSet = (ex: ExerciseItem) => {
    const matched = matchCatalogExercise(ex.name);
    const effectiveId = `prescribed_${ex.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const newSetNumber = liveSets.filter((s) => s.exerciseId === effectiveId).length + 1;
    const isBodyweightOrCardio =
      ex.name.toLowerCase().includes('bike') ||
      ex.name.toLowerCase().includes('plank') ||
      ex.name.toLowerCase().includes('jumping') ||
      ex.name.toLowerCase().includes('bodyweight') ||
      ex.name.toLowerCase().includes('mountain');
    const weightToUse = isBodyweightOrCardio ? 0 : Number(currentWeight);
    const repsToUse = parseNumericReps(ex.reps);

    setLiveSets((prev) => [
      ...prev,
      {
        exerciseId: effectiveId,
        exerciseName: ex.name,
        muscleGroup: matched.muscleGroup,
        setNumber: newSetNumber,
        weightKg: weightToUse,
        reps: repsToUse,
        rpe: 8,
      },
    ]);
    if (ex.restSec > 0) {
      startRestTimer(ex.restSec);
    }
    showToast(`Logged Set #${newSetNumber} for ${ex.name}!`);
  };

  const selectedCardioMeta = CARDIO_ACTIVITIES.find((c) => c.name === cardioActivity) || CARDIO_ACTIVITIES[0];
  const intensityMultiplier = cardioIntensity === 'Low' ? 0.8 : cardioIntensity === 'High' ? 1.25 : 1.0;
  const computedCardioCalories = Math.max(
    10,
    Math.round(selectedCardioMeta.met * (wellness.weightKg || 70) * (Math.max(1, cardioDuration) / 60) * intensityMultiplier)
  );
  const effectiveCardioCalories =
    cardioCaloriesOverride.trim() !== '' ? Math.max(0, Number(cardioCaloriesOverride)) : computedCardioCalories;

  const handleLogCardioSession = () => {
    const distNote = cardioDistance.trim() ? ` · ${cardioDistance.trim()} km` : '';
    const notesText = `${cardioIntensity} intensity${distNote} · ~${effectiveCardioCalories} kcal burned`;

    recordWorkoutSession({
      splitName: `Cardio: ${cardioActivity}`,
      durationMinutes: Math.max(1, Number(cardioDuration)),
      notes: notesText,
      sets: [
        {
          exerciseId: `cardio_${cardioActivity.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          exerciseName: cardioActivity,
          muscleGroup: 'Cardio',
          setNumber: 1,
          weightKg: Number(cardioDistance) || 0,
          reps: Math.max(1, Number(cardioDuration)),
          rpe: cardioIntensity === 'High' ? 9 : cardioIntensity === 'Moderate' ? 7 : 5,
        },
      ],
    });

    if (effectiveCardioCalories > 0) {
      logCalories(effectiveCardioCalories);
    }

    setCardioDistance('');
    setCardioCaloriesOverride('');
    showToast(`🔥 Logged ${cardioActivity} (${cardioDuration} min · ${effectiveCardioCalories} kcal)!`);
  };

  // Phase 2: Save Workout Session Handler
  const handleSaveWorkoutSession = () => {
    if (liveSets.length === 0) {
      alert('Please log at least one set before saving the workout.');
      return;
    }

    recordWorkoutSession({
      splitName: activeBlueprint.workoutSplitName,
      durationMinutes: workoutDuration,
      notes: workoutNotes.trim() || undefined,
      sets: liveSets,
    });

    setLiveSets([]);
    setWorkoutNotes('');
    showToast('🎉 Workout session saved to history and database!');
  };

  const handleDrawerCompleteStrength = (payload: {
    exercise: ExerciseItem;
    muscleGroup: string;
    sets: Array<{ setNumber: number; weightKg: number; reps: number }>;
  }) => {
    const effectiveId = `prescribed_${payload.exercise.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    recordWorkoutSession({
      splitName: payload.exercise.name,
      durationMinutes: Math.max(5, payload.sets.length * 4),
      notes: `${payload.sets.length} sets completed via Interactive Workout Drawer`,
      sets: payload.sets.map((s) => ({
        exerciseId: effectiveId,
        exerciseName: payload.exercise.name,
        muscleGroup: payload.muscleGroup,
        setNumber: s.setNumber,
        weightKg: s.weightKg,
        reps: s.reps,
        rpe: 8,
      })),
    });
    setActiveDrawerExercise(null);
    showToast(`🎉 Completed & logged "${payload.exercise.name}" (${payload.sets.length} sets)!`);
  };

  const handleDrawerCompleteCardio = (payload: {
    exercise: ExerciseItem;
    durationMinutes: number;
    elapsedSeconds: number;
  }) => {
    const effectiveId = `cardio_${payload.exercise.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    recordWorkoutSession({
      splitName: `Cardio: ${payload.exercise.name}`,
      durationMinutes: payload.durationMinutes,
      notes:
        payload.elapsedSeconds > 0
          ? `Timed session (${Math.floor(payload.elapsedSeconds / 60)}m ${payload.elapsedSeconds % 60}s)`
          : `Prescribed cardio session (${payload.exercise.reps})`,
      sets: [
        {
          exerciseId: effectiveId,
          exerciseName: payload.exercise.name,
          muscleGroup: 'Cardio',
          setNumber: 1,
          weightKg: 0,
          reps: payload.durationMinutes,
          rpe: 7,
        },
      ],
    });
    setActiveDrawerExercise(null);
    showToast(`🔥 Logged cardio "${payload.exercise.name}" (${payload.durationMinutes} min)!`);
  };

  // Phase 3: Add Meal Handler
  const handleAddMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealName.trim()) return;

    addMealLog({
      mealType,
      name: mealName.trim(),
      calories: Number(mealCalories),
      proteinGrams: Number(mealProtein),
      carbsGrams: Number(mealCarbs),
      fatGrams: Number(mealFat),
      portionDescription: mealPortion.trim() || undefined,
    });

    setMealName('');
    setMealPortion('');
    showToast(`Logged "${mealName.trim()}" (${mealCalories} kcal)!`);
  };

  const selectedExercise = EXERCISE_CATALOG.find((e) => e.id === activeExerciseId) || EXERCISE_CATALOG[0];

  const filteredExercises = EXERCISE_CATALOG.filter(
    (ex) => exerciseFilter === 'ALL' || ex.muscleGroup.toUpperCase() === exerciseFilter
  );

  return (
    <div className="space-y-6 pb-24">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-[#17365d] text-white px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 flex items-center gap-2 text-xs font-bold"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Rose Gradient Hero Banner */}
      <SectionHero
        section="wellness"
        onPrimaryAction={() => setIsAiModalOpen(true)}
        primaryActionLabel="✨ AI Adaptive Blueprint"
        onSecondaryAction={() => {
          logWater(0.25);
          showToast('+250ml Water Logged');
        }}
        secondaryActionLabel="+ Log 250ml Water"
      />

      {/* 2. Adaptive Calibration Notice Strip */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#fdebf0] via-[#fff5f7] to-[#fbfcfe] border border-[#d45b73]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#d45b73] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#d45b73]/30">
            <Sparkles className="w-4 h-4 text-[#fdebf0]" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#243047] flex items-center gap-2">
              <span>Active Adaptive Plan:</span>
              <span className="text-[#d45b73] uppercase tracking-wider text-[11px]">
                {userInputs.fitnessGoal ? userInputs.fitnessGoal.replace(/_/g, ' ') : 'Custom Protocol'} · {userInputs.intensityLevel ? userInputs.intensityLevel.replace(/_/g, ' ') : 'Standard'}
              </span>
            </div>
            <p className="text-[11px] text-[#6f7c91] font-medium mt-0.5">
              Split: <strong className="text-slate-800">{activeBlueprint.workoutSplitName}</strong> · Daily Target: <strong className="text-slate-800">{activeBlueprint.targetCalories} kcal</strong> · Water: <strong className="text-slate-800">{activeBlueprint.dailyWaterTargetLiters} L</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="sound-settings-btn"
            onClick={() => setSoundModalOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[#243047] text-xs font-bold hover:bg-slate-50 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#17365d]" />
            <span>Sound &amp; Alerts</span>
          </button>
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-[#d45b73]/40 text-[#d45b73] text-xs font-bold hover:bg-[#fdebf0] transition-all cursor-pointer shadow-xs whitespace-nowrap"
          >
            ⚡ Change Parameters & Recalibrate
          </button>
        </div>
      </div>

      {/* 3. Navigation Sub-Tabs (All tabs visible without horizontal sliding) */}
      <div
        data-testid="wellness-subtabs"
        className="grid grid-cols-3 sm:inline-flex sm:flex-wrap gap-1.5 sm:gap-2 border-b border-[#e4e9f1] pb-2.5 text-xs font-bold w-full"
      >
        <button
          type="button"
          onClick={() => setActiveTab('OVERVIEW')}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'OVERVIEW'
              ? 'bg-[#d45b73] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden truncate">Overview</span>
          <span className="hidden sm:inline">Wellness Overview & Metrics</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('WORKOUTS')}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'WORKOUTS'
              ? 'bg-[#d45b73] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden truncate">Workouts</span>
          <span className="hidden sm:inline">Workouts & Movement Catalog</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('NUTRITION')}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'NUTRITION'
              ? 'bg-[#d45b73] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <Utensils className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden truncate">Nutrition</span>
          <span className="hidden sm:inline">Clinical Nutrition & Meal Planner</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* SUBTAB 1: WELLNESS OVERVIEW & BODY METRICS               */}
      {/* ======================================================== */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          {/* Top 4 Wellness Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-[#6f7c91] truncate">Adult BMI</span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#fdebf0] text-[#d45b73] flex items-center justify-center shrink-0">
                  <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
                {bmi}
              </div>
              <div className="mt-1 flex items-center gap-1">
                <span className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold border truncate ${bmiCat.color}`}>
                  {bmiCat.label}
                </span>
              </div>
            </article>

            <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-[#6f7c91] truncate">Workout mins</span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#f5eee3] text-[#a47b3c] flex items-center justify-center shrink-0">
                  <Dumbbell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
                {wellness.workoutMinutesLogged} m
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#6f7c91] mt-0.5 font-medium truncate">
                Goal: 150m weekly
              </div>
            </article>

            <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-[#6f7c91] truncate">Calories</span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                  <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5 truncate">
                {wellness.caloriesLogged} / {wellness.caloriesTarget > 0 ? wellness.caloriesTarget : '--'}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#6f7c91] mt-0.5 font-medium truncate">
                {wellness.caloriesTarget > 0 ? (
                  wellness.caloriesTarget - wellness.caloriesLogged >= 0 ? (
                    <span>
                      <strong className="text-emerald-700">
                        {wellness.caloriesTarget - wellness.caloriesLogged} kcal left
                      </strong>{' '}
                      ({calorieProgress}%)
                    </span>
                  ) : (
                    <span className="text-rose-600 font-bold">
                      +{Math.abs(wellness.caloriesTarget - wellness.caloriesLogged)} kcal over
                    </span>
                  )
                ) : (
                  'Target not set'
                )}
              </div>
            </article>

            <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-[#6f7c91] truncate">Hydration</span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <Droplets className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
                {wellness.waterLitersLogged} L
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#6f7c91] mt-0.5 font-medium truncate">
                {wellness.waterTargetLiters > 0 ? `${waterProgress}% of ${wellness.waterTargetLiters} L` : 'Target not set'}
              </div>
            </article>
          </div>

          {/* Interactive Body Metrics & Hydration Station Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Panel: BMI Screening Calculator */}
            <section className="lg:col-span-6 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#d45b73]" />
                    <span>Adult BMI Screening Calculator</span>
                  </h3>
                  <p className="text-[11px] text-[#6f7c91]">
                    Formula: Weight (kg) / [Height (m)]²
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border ${bmiCat.color}`}>
                  {bmiCat.label}
                </span>
              </div>

              <form onSubmit={handleMetricsSave} className="space-y-4 text-xs font-semibold">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between items-center mb-1.5 text-slate-700">
                      <span>Height (cm)</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {(height / 100).toFixed(2)} m
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHeight((h) => Math.max(120, Math.round(h - 1)))}
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={120}
                        max={220}
                        step={1}
                        data-testid="bmi-height-input"
                        value={height}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setHeight(v);
                        }}
                        onBlur={() => setHeight((h) => Math.max(120, Math.min(220, h || 170)))}
                        className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-slate-50 text-center font-extrabold text-[#243047] focus:outline-none focus:ring-2 focus:ring-[#d45b73]/40"
                      />
                      <button
                        type="button"
                        onClick={() => setHeight((h) => Math.min(220, Math.round(h + 1)))}
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1.5 text-slate-700">
                      <span>Current Weight (kg)</span>
                      <span className="font-mono text-[11px] text-slate-500">40 - 160 kg</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setWeight((w) => Math.max(40, Math.round((w - 0.5) * 10) / 10))
                        }
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={40}
                        max={160}
                        step={0.5}
                        data-testid="bmi-weight-input"
                        value={weight}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setWeight(v);
                        }}
                        onBlur={() => setWeight((w) => Math.max(40, Math.min(160, w || 70)))}
                        className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-slate-50 text-center font-extrabold text-[#243047] focus:outline-none focus:ring-2 focus:ring-[#d45b73]/40"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setWeight((w) => Math.min(160, Math.round((w + 0.5) * 10) / 10))
                        }
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[#6f7c91]">
                    Target: {wellness.targetWeightKg} kg ({weight > wellness.targetWeightKg ? `-${(weight - wellness.targetWeightKg).toFixed(1)} kg to goal` : 'Goal achieved!'})
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#d45b73] text-white text-xs font-bold hover:bg-[#b8485e] shadow-md shadow-[#d45b73]/20 cursor-pointer"
                  >
                    Save Measurements
                  </button>
                </div>
              </form>

              {/* Medical Disclaimer Banner */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Medical Disclaimer:</strong> Body Mass Index (BMI) is an observational screening tool. It does not measure body fat percentage, muscle density, bone mass, or cardiovascular fitness directly. Always consult a certified healthcare professional before starting an intensive training regimen.
                </div>
              </div>
            </section>

            {/* Right Panel: Smart Hydration Station */}
            <section className="lg:col-span-6 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                  <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                    <Droplets className="w-4 h-4 text-sky-600" />
                    <span>Daily Water Hydration Station</span>
                  </h3>
                  <button
                    onClick={() => {
                      resetWater();
                      showToast('Water log reset to 0L');
                    }}
                    className="text-xs text-[#6f7c91] hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                    title="Reset water log"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Animated Bottle Progress Bar */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-50 border border-sky-100 flex items-center gap-4">
                  <div className="w-14 h-24 rounded-2xl bg-white border-2 border-sky-300 relative overflow-hidden shrink-0 shadow-inner flex flex-col justify-end">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${waterProgress}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className="w-full bg-gradient-to-t from-sky-500 to-sky-300 rounded-b-xl"
                    />
                    <div className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold text-sky-900 drop-shadow-xs">
                      {waterProgress}%
                    </div>
                  </div>

                  <div className="flex-1 space-y-1">
                    <div className="text-xs font-bold text-slate-700">Daily Hydration Target:</div>
                    <div className="text-xl font-extrabold text-sky-800">
                      {wellness.waterLitersLogged} / {wellness.waterTargetLiters > 0 ? `${wellness.waterTargetLiters} Liters` : 'Not Set'}
                    </div>
                    <p className="text-[11px] text-sky-700">
                      {wellness.weightKg > 0
                        ? `Based on clinical standard of 35ml water per kg bodyweight (${wellness.weightKg}kg × 35ml).`
                        : 'Set your body weight to calculate clinical hydration needs.'}
                    </p>
                  </div>
                </div>

                {/* Quick Logging Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => {
                      logWater(0.25);
                      showToast('+250ml Glass Logged');
                    }}
                    className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 transition-all flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span>🥛 Glass</span>
                    <span className="text-[10px] text-sky-600">+250 ml</span>
                  </button>
                  <button
                    onClick={() => {
                      logWater(0.5);
                      showToast('+500ml Bottle Logged');
                    }}
                    className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 transition-all flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span>🍶 Bottle</span>
                    <span className="text-[10px] text-sky-600">+500 ml</span>
                  </button>
                  <button
                    onClick={() => {
                      logWater(0.75);
                      showToast('+750ml Flask Logged');
                    }}
                    className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 transition-all flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span>🫗 Flask</span>
                    <span className="text-[10px] text-sky-600">+750 ml</span>
                  </button>
                  <button
                    onClick={() => {
                      logWater(1.0);
                      showToast('+1L Jug Logged');
                    }}
                    className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 transition-all flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span>🪣 1L Jug</span>
                    <span className="text-[10px] text-sky-600">+1.0 Liter</span>
                  </button>
                </div>
              </div>

              {/* Water Goal Reminders Strip */}
              <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-sky-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#243047]">
                        Water Goal Reminders
                      </div>
                      <div className="text-[10px] text-slate-600 truncate">
                        {waterReminders.enabled && getNextWaterReminderTimestamp()
                          ? `Next alert: ${new Date(getNextWaterReminderTimestamp()!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${waterReminders.anytime ? '24/7 active' : `${waterReminders.startHour}:00–${waterReminders.endHour}:00`}`
                          : wellness.waterTargetLiters > 0
                            ? `${Math.max(0, Math.round((wellness.waterTargetLiters - wellness.waterLitersLogged) * 100) / 100)}L left to hit your ${wellness.waterTargetLiters}L goal`
                            : 'Periodic alerts until daily hydration goal is reached'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const next: WaterReminderSettings = {
                          ...waterReminders,
                          anytime: !waterReminders.anytime,
                        };
                        setWaterReminders(next);
                        if (next.enabled) {
                          await scheduleWaterReminders(
                            next,
                            () => {
                              const w = useLifeOSStore.getState().wellness;
                              return {
                                logged: w.waterLitersLogged,
                                target:
                                  w.waterTargetLiters || activeBlueprint.dailyWaterTargetLiters || 2.5,
                              };
                            },
                            (msg) => showToast(msg)
                          );
                        }
                        showToast(
                          next.anytime
                            ? '💧 Water reminders active 24/7'
                            : `💧 Water reminders active ${next.startHour}:00 – ${next.endHour}:00`
                        );
                      }}
                      className="px-2 py-1 rounded-full text-[10px] font-bold bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 cursor-pointer"
                      title="Toggle 24/7 vs daytime-only alerts"
                    >
                      {waterReminders.anytime ? '24/7' : '7A–10P'}
                    </button>
                    <button
                      type="button"
                      data-testid="toggle-water-reminders-btn"
                      onClick={async () => {
                        const next: WaterReminderSettings = {
                          ...waterReminders,
                          enabled: !waterReminders.enabled,
                        };
                        setWaterReminders(next);
                        const res = await scheduleWaterReminders(
                          next,
                          () => {
                            const w = useLifeOSStore.getState().wellness;
                            return {
                              logged: w.waterLitersLogged,
                              target: w.waterTargetLiters || activeBlueprint.dailyWaterTargetLiters || 2.5,
                            };
                          },
                          (msg) => showToast(msg)
                        );
                        if (next.enabled && !res.permissionGranted) {
                          showToast('⚠️ Allow Notifications in Android Settings so alerts can ring in the background.');
                        } else {
                          showToast(
                            next.enabled
                              ? `💧 Water reminders ON (every ${next.intervalMinutes} min)`
                              : 'Water reminders turned off'
                          );
                        }
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition-colors ${
                        waterReminders.enabled
                          ? 'bg-sky-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-300'
                      }`}
                    >
                      {waterReminders.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-600">Every:</span>
                    {([45, 60, 90, 120, 180] as const).map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={async () => {
                          const next: WaterReminderSettings = {
                            ...waterReminders,
                            enabled: true,
                            intervalMinutes: mins,
                          };
                          setWaterReminders(next);
                          const res = await scheduleWaterReminders(
                            next,
                            () => {
                              const w = useLifeOSStore.getState().wellness;
                              return {
                                logged: w.waterLitersLogged,
                                target:
                                  w.waterTargetLiters || activeBlueprint.dailyWaterTargetLiters || 2.5,
                              };
                            },
                            (msg) => showToast(msg)
                          );
                          if (!res.permissionGranted) {
                            showToast('⚠️ Allow Notifications in Android Settings for background reminders.');
                          } else {
                            showToast(`💧 Water reminder scheduled every ${mins}m`);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
                          waterReminders.intervalMinutes === mins
                            ? 'bg-sky-700 text-white'
                            : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                      >
                        {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = Math.max(
                        0,
                        (wellness.waterTargetLiters || 2.5) - wellness.waterLitersLogged
                      );
                      void triggerWaterReminderNotification(remaining, (msg) => showToast(msg));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-sky-700 font-bold hover:bg-sky-100 cursor-pointer"
                  >
                    Test Alert
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#e4e9f1] text-[11px] text-[#6f7c91]">
                💧 Hydration improves cognitive focus, muscle recovery, and energy metabolism.
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 2: WORKOUTS & MOVEMENT CATALOG (PHASE 2)          */}
      {/* ======================================================== */}
      {activeTab === 'WORKOUTS' && (
        <div className="space-y-6">
          {/* Active Workout Split Header */}
          <div className="p-5 rounded-3xl bg-white border border-[#e4e9f1] shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#d45b73]">
                <Sparkles className="w-4 h-4" />
                <span>Active Adaptive Workout Program</span>
              </div>
              <h3 className="text-lg font-extrabold text-[#243047] mt-1">
                {activeBlueprint.workoutSplitName}
              </h3>
              <p className="text-xs text-[#6f7c91] mt-0.5">
                Calibrated for your {userInputs.fitnessGoal ? userInputs.fitnessGoal.replace(/_/g, ' ') : 'custom'} goal and {userInputs.intensityLevel ? userInputs.intensityLevel.replace(/_/g, ' ') : 'balanced'} intensity.
              </p>
            </div>

            {/* Rest Timer Widget */}
            <div className="flex items-center gap-3 bg-[#fdebf0] p-3 rounded-2xl border border-[#d45b73]/20 self-stretch sm:self-auto justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#d45b73]" />
                <div>
                  <div className="text-[10px] font-extrabold text-[#d45b73] uppercase">Rest Timer</div>
                  <div className="text-base font-extrabold text-[#243047] font-mono">
                    {restSeconds !== null ? `${Math.floor(restSeconds / 60)}:${(restSeconds % 60).toString().padStart(2, '0')}` : '0:00'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => startRestTimer(60)}
                  className="px-2 py-1 rounded-lg bg-white text-[10px] font-bold text-slate-700 hover:bg-[#d45b73] hover:text-white transition-all cursor-pointer"
                >
                  60s
                </button>
                <button
                  onClick={() => startRestTimer(90)}
                  className="px-2 py-1 rounded-lg bg-white text-[10px] font-bold text-slate-700 hover:bg-[#d45b73] hover:text-white transition-all cursor-pointer"
                >
                  90s
                </button>
                <button
                  onClick={() => startRestTimer(120)}
                  className="px-2 py-1 rounded-lg bg-white text-[10px] font-bold text-slate-700 hover:bg-[#d45b73] hover:text-white transition-all cursor-pointer"
                >
                  120s
                </button>
                {isTimerRunning ? (
                  <button
                    onClick={() => setIsTimerRunning(false)}
                    className="p-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    onClick={() => setIsTimerRunning(true)}
                    className="p-1.5 rounded-lg bg-[#d45b73] text-white hover:bg-[#b8485e] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Workout Style & Equipment Switcher */}
          <section className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e4e9f1] shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#d45b73]" />
                <h3 className="text-sm font-extrabold text-[#243047]">
                  Workout Style & Available Equipment
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-[#6f7c91]">
                Tailors your 7-day workout split automatically
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {WORKOUT_STYLE_OPTIONS.map((opt) => {
                const isActive = (userInputs.workoutStyle || 'COMMERCIAL_GYM') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`workout-style-${opt.id}`}
                    onClick={() => {
                      const nextEquip: HomeEquipmentId[] =
                        opt.id === 'HOME_GYM'
                          ? userInputs.homeEquipment?.length
                            ? userInputs.homeEquipment
                            : ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT']
                          : userInputs.homeEquipment || [];
                      updateWorkoutPreferences({ workoutStyle: opt.id as WorkoutStyle, homeEquipment: nextEquip });
                      showToast(`Switched workout plan to ${opt.shortLabel}!`);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#fdebf0]/60 border-[#d45b73] shadow-xs'
                        : 'bg-[#faf8f5] border-[#e4e9f1] hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#243047] flex items-center justify-between gap-1">
                      <span>{opt.shortLabel}</span>
                      {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-[#d45b73] shrink-0" />}
                    </div>
                    <p className="text-[10px] text-[#6f7c91] mt-1 leading-snug">{opt.description}</p>
                  </button>
                );
              })}
            </div>

            {/* Equipment Toggle Chips */}
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                Equipment:
              </span>
              {HOME_EQUIPMENT_OPTIONS.map((eq) => {
                const activeList: HomeEquipmentId[] =
                  userInputs.homeEquipment && userInputs.homeEquipment.length > 0
                    ? userInputs.homeEquipment
                    : ['DUMBBELLS', 'ADJUSTABLE_BENCH', 'FITNESS_BIKE', 'FLOOR_MAT'];
                const isSelected = activeList.includes(eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => {
                      const next = isSelected
                        ? activeList.filter((item) => item !== eq.id)
                        : [...activeList, eq.id];
                      updateWorkoutPreferences({
                        workoutStyle: (userInputs.workoutStyle as WorkoutStyle) || 'HOME_GYM',
                        homeEquipment: next,
                      });
                      showToast(`Updated equipment: ${eq.shortLabel}`);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#17365d] text-white border-[#17365d]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '}
                    {eq.label}
                  </button>
                );
              })}
            </div>

            {/* Coach Profile: Experience, Days/Week, Session Cap & Safety Screening */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Level:</span>
                {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => {
                  const active = (userInputs.coachProfile?.experienceLevel || 'intermediate') === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateCoachProfile({ experienceLevel: lvl })}
                      className={`px-2 py-1 rounded-lg font-bold capitalize cursor-pointer border transition-all ${
                        active
                          ? 'bg-[#243047] text-white border-[#243047]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Days/Wk:</span>
                {[2, 3, 4, 5, 6, 7].map((d) => {
                  const active = (userInputs.coachProfile?.daysAvailable ?? 6) === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateCoachProfile({ daysAvailable: d })}
                      className={`w-6 h-6 rounded-lg font-bold cursor-pointer border transition-all ${
                        active
                          ? 'bg-[#d45b73] text-white border-[#d45b73]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Cap:</span>
                {[20, 30, 45, 60].map((mins) => {
                  const active = (userInputs.coachProfile?.sessionDurationMin ?? 60) === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => updateCoachProfile({ sessionDurationMin: mins })}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer border transition-all ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  updateCoachProfile({
                    hasPainOrRestriction: !(userInputs.coachProfile?.hasPainOrRestriction ?? false),
                  })
                }
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer border transition-all ${
                  userInputs.coachProfile?.hasPainOrRestriction
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {userInputs.coachProfile?.hasPainOrRestriction
                  ? '⚠ Gentle / Pain-Safe Mode ON'
                  : 'Safety: Pain-Free'}
              </button>
            </div>
          </section>

          {/* Today's Prescribed Workout with Direct Logger */}
          <section
            data-testid="todays-workout-card"
            className="p-4 sm:p-6 rounded-3xl bg-gradient-to-br from-white via-[#fff9fb] to-[#faf8f5] border border-[#d45b73]/25 shadow-xs space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#d45b73] uppercase tracking-wider">
                  <Calendar className="w-4 h-4" />
                  <span>
                    {selectedPlanDay === todayWeekday.key
                      ? `Today's Workout (${todayWeekday.key})`
                      : `${selectedPlanDay} Workout Preview`}
                  </span>
                </div>
                {activePlanRoutine ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#243047]">
                        {activePlanRoutine.focusTitle}
                      </h3>
                      {activePlanRoutine.blockPhaseLabel && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {activePlanRoutine.blockPhaseLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6f7c91] font-medium mt-0.5">
                      {activePlanRoutine.dayName} ·{' '}
                      {activePlanRoutine.isRestDay
                        ? 'Full Rest Day'
                        : `About ${activePlanRoutine.durationMin} min (est.)`}{' '}
                      · {activePlanRoutine.targetIntensity}
                    </p>
                    {activePlanRoutine.coachReason && (
                      <p className="text-[11px] text-slate-600 mt-1 bg-white/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5">
                        <span className="font-bold text-[#243047]">Why this session:</span>{' '}
                        {activePlanRoutine.coachReason}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h3 className="text-base font-extrabold text-[#243047] mt-1">
                      Active Recovery & Mobility Day
                    </h3>
                    <p className="text-[11px] text-[#6f7c91] mt-0.5">
                      Light walking, gentle stretching, or easy stationary bike flush.
                    </p>
                  </>
                )}
              </div>

              {activePlanRoutine && !activePlanRoutine.isRestDay && activePlanRoutine.exercises.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    recordWorkoutSession({
                      splitName: activePlanRoutine.focusTitle,
                      durationMinutes: activePlanRoutine.durationMin,
                      notes: `Full prescribed session (${activePlanRoutine.dayName})`,
                      sets: activePlanRoutine.exercises.map((ex, idx) => ({
                        exerciseId: `prescribed_${ex.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
                        exerciseName: ex.name,
                        muscleGroup: matchCatalogExercise(ex.name).muscleGroup,
                        setNumber: idx + 1,
                        weightKg: 0,
                        reps: parseNumericReps(ex.reps),
                        rpe: 8,
                      })),
                    });
                    showToast(`💪 Completed & logged ${activePlanRoutine.durationMin} min workout!`);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Log Full Session ({activePlanRoutine.durationMin}m)</span>
                </button>
              )}
            </div>

            {/* 7-Day Selector Strip */}
            <div className="grid grid-cols-7 gap-1 bg-white p-1 rounded-2xl border border-[#e4e9f1]">
              {WEEKDAYS_LIST.map((d) => {
                const isToday = d.key === todayWeekday.key;
                const isSelected = selectedPlanDay === d.key;
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setSelectedPlanDay(d.key)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex flex-col items-center ${
                      isSelected
                        ? 'bg-[#17365d] text-white shadow-xs'
                        : isToday
                        ? 'bg-[#fdebf0] text-[#d45b73]'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>{d.short}</span>
                    {isToday && (
                      <span className={`text-[8px] font-extrabold ${isSelected ? 'text-amber-300' : 'text-[#d45b73]'}`}>
                        Today
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Post-Session Coach Feedback & Adaptation */}
            {activePlanRoutine && !activePlanRoutine.isRestDay && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white border border-slate-200/80 text-[11px]">
                <span className="font-bold text-slate-600">How did this session feel?</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { label: 'Easy', status: 'completed', effort: 'easy', pain: false },
                      { label: 'About Right', status: 'completed', effort: 'about_right', pain: false },
                      { label: 'Hard', status: 'completed', effort: 'hard', pain: false },
                      { label: 'Too Hard', status: 'partial', effort: 'too_hard', pain: false },
                      { label: 'Pain / Discomfort', status: 'partial', effort: 'too_hard', pain: true },
                      { label: 'Skipped', status: 'skipped', effort: 'about_right', pain: false },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        submitWorkoutFeedback({
                          completedStatus: opt.status,
                          effort: opt.effort,
                          painFlag: opt.pain,
                          workoutName: activePlanRoutine.focusTitle,
                        });
                        showToast(
                          opt.pain
                            ? 'Safety mode enabled: volume reduced. Stop if sharp pain occurs and consult a healthcare professional.'
                            : opt.status === 'skipped'
                            ? 'Session rescheduled cleanly—missed workouts are never stacked.'
                            : `Coach adapted plan based on "${opt.label}" feedback.`
                        );
                      }}
                      className={`px-2 py-1 rounded-lg font-bold border cursor-pointer transition-all ${
                        opt.pain
                          ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activePlanRoutine && activePlanRoutine.isRestDay ? (
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <p className="font-extrabold">Full Rest & Recovery Day</p>
                <p className="text-[11px] text-emerald-800">
                  No mandatory workout today. Prioritize sleep, hydration, and light everyday movement so your muscles and nervous system recover.
                </p>
              </div>
            ) : activePlanRoutine ? (
              <div className="space-y-2">
                {activePlanRoutine.exercises.map((ex, idx) => {
                  const prescribedId = `prescribed_${ex.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
                  const loggedCount = liveSets.filter((s) => s.exerciseId === prescribedId).length;
                  const guide =
                    ex.description && ex.howTo && ex.howTo.length > 0
                      ? { description: ex.description, howTo: ex.howTo }
                      : getExerciseGuide(ex.name, ex.notes);
                  return (
                    <div
                      key={idx}
                      data-testid={`todays-workout-item-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveDrawerExercise(ex)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveDrawerExercise(ex);
                        }
                      }}
                      className="p-3.5 rounded-2xl bg-white border border-[#e4e9f1] hover:border-[#d45b73]/50 hover:shadow-sm transition-all cursor-pointer flex flex-col gap-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0">
                          <ExerciseDemoVisual
                            exerciseName={ex.name}
                            size="md"
                            cues={ex.notes ? [ex.notes] : undefined}
                          />
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs sm:text-sm font-extrabold text-[#243047]">{ex.name}</span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                                {ex.sets} × {ex.reps}
                              </span>
                              {loggedCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                  ✓ {loggedCount} set{loggedCount > 1 ? 's' : ''} logged
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-[#6f7c91]">
                              {ex.rpe} {ex.restSec > 0 ? `· Rest ${ex.restSec}s` : ''} · {ex.notes}
                            </p>
                            <p className="text-[11px] text-slate-700 leading-snug">
                              {guide.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadExerciseIntoLogger(ex);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer transition-all"
                          >
                            Load into Logger
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickLogPrescribedSet(ex);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[#d45b73] hover:bg-[#b8485e] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Log Set</span>
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#faf8f5] border border-[#e8e0d1]/70 px-3 py-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedGuides((prev) => ({ ...prev, [idx]: !prev[idx] }));
                          }}
                          className="w-full flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#243047] cursor-pointer"
                        >
                          <span>How to do it ({guide.howTo.length} steps)</span>
                          <span className="text-[#d45b73]">
                            {expandedGuides[idx] ? 'Hide ▴' : 'Show ▾'}
                          </span>
                        </button>
                        {expandedGuides[idx] && (
                          <ol className="mt-1.5 list-decimal list-inside space-y-0.5 text-[11px] text-slate-600 leading-relaxed">
                            {guide.howTo.map((step, stepIdx) => (
                              <li key={stepIdx}>{step}</li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-emerald-900">
                  Focus on 8,000 brisk steps, light bike flush, or 15 min mobility today.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    recordWorkoutSession({
                      splitName: 'Active Recovery & Mobility',
                      durationMinutes: 20,
                      notes: 'Light walking, gentle stretching, or easy bike flush',
                      sets: [
                        {
                          exerciseId: 'active_recovery',
                          exerciseName: 'Active Recovery & Mobility',
                          muscleGroup: 'Cardio',
                          setNumber: 1,
                          weightKg: 0,
                          reps: 20,
                          rpe: 5,
                        },
                      ],
                    });
                    showToast('Logged 20 min Active Recovery!');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Log 20m Recovery
                </button>
              </div>
            )}

            {/* Logged Workouts Summary right inside Today's Workout Card for quick Remove (current day only) */}
            {todaysWorkoutSessions.length > 0 && (
              <div
                data-testid="todays-logged-workouts-strip"
                className="pt-3 border-t border-[#d45b73]/15 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Today&apos;s Logged Workouts ({todaysWorkoutSessions.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {todaysWorkoutSessions.map((session) => (
                    <div
                      key={session.id}
                      className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">
                          {session.splitName}
                        </div>
                        <div className="text-[11px] text-[#6f7c91]">
                          {session.date} · {session.durationMinutes} min · {session.totalSets} sets
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`today-remove-workout-${session.id}`}
                        aria-label={`Remove ${session.splitName}`}
                        onClick={() => {
                          deleteWorkoutSession(session.id);
                          showToast(`Removed "${session.splitName}" from logged workouts.`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Interactive Set-by-Set Workout Logger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Set Logger Form (col-span-7) */}
            <section className="lg:col-span-7 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                  <Dumbbell className="w-4 h-4 text-[#d45b73]" />
                  <span>Interactive Set Logger</span>
                </h3>
                <span className="text-xs font-bold text-[#6f7c91]">
                  {liveSets.length} sets logged in session
                </span>
              </div>

              {/* Select Exercise & Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Select Exercise
                  </label>
                  <select
                    value={activeExerciseId}
                    onChange={(e) => {
                      setActiveExerciseId(e.target.value);
                      setCustomExerciseName(null);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white text-[#243047] focus:ring-2 focus:ring-[#d45b73]/20"
                  >
                    {EXERCISE_CATALOG.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        [{ex.muscleGroup}] {ex.name} ({ex.equipment})
                      </option>
                    ))}
                  </select>
                  {customExerciseName && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] bg-[#fdebf0]/60 text-[#d45b73] px-2.5 py-1 rounded-lg font-bold">
                      <span className="truncate">Loaded: {customExerciseName}</span>
                      <button
                        type="button"
                        onClick={() => setCustomExerciseName(null)}
                        className="ml-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Duration (Min)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="180"
                    value={workoutDuration}
                    onChange={(e) => setWorkoutDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Selected Exercise Form Cues & Visual Demo Card */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-start gap-3">
                <ExerciseDemoVisual
                  exerciseName={customExerciseName || selectedExercise.name}
                  size="lg"
                  cues={selectedExercise.cues}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="font-bold text-slate-800 flex items-center justify-between gap-2">
                    <span className="truncate">Target: {selectedExercise.targetSubMuscles}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-extrabold shrink-0">
                      {selectedExercise.mechanics}
                    </span>
                  </div>
                  <ul className="text-[11px] text-slate-600 list-disc list-inside space-y-0.5">
                    {selectedExercise.cues.map((cue, idx) => (
                      <li key={idx}>{cue}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Set Inputs: Weight, Reps, RPE */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={currentWeight}
                    onChange={(e) => setCurrentWeight(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Reps
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={currentReps}
                    onChange={(e) => setCurrentReps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    RPE (1-10)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="0.5"
                    value={currentRpe}
                    onChange={(e) => setCurrentRpe(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddSet}
                  className="flex-1 py-2.5 rounded-xl bg-[#d45b73] hover:bg-[#b8485e] text-white text-xs font-bold transition-all shadow-sm shadow-[#d45b73]/20 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log This Set & Start Rest Timer</span>
                </button>
              </div>

              {/* Live Sets Table */}
              {liveSets.length > 0 && (
                <div className="pt-2 border-t border-[#e4e9f1] space-y-2">
                  <div className="text-xs font-bold text-slate-700">Current Session Sets:</div>
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {liveSets.map((s, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px] font-extrabold">
                            #{s.setNumber}
                          </span>
                          <span className="font-bold text-slate-800">{s.exerciseName}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-slate-600 font-semibold">
                            {s.weightKg} kg × {s.reps} reps (RPE {s.rpe})
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600">
                            {s.weightKg * s.reps} kg tonnage
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Save Session Actions */}
                  <div className="pt-3 border-t border-[#e4e9f1] flex items-center justify-between">
                    <div className="text-xs text-[#6f7c91]">
                      Total Tonnage:{' '}
                      <strong className="text-slate-800">
                        {liveSets.reduce((acc, s) => acc + s.weightKg * s.reps, 0)} kg
                      </strong>
                    </div>
                    <button
                      onClick={handleSaveWorkoutSession}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/20 cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Complete & Save Workout</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Exercise Movement Catalog (col-span-5) */}
            <section className="lg:col-span-5 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[#a47b3c]" />
                  <span>Exercise Movement Catalog</span>
                </h3>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {filteredExercises.length} movements
                </span>
              </div>

              {/* Muscle Filters */}
              <div className="flex flex-wrap items-center gap-1 pb-1 text-[10px] font-bold">
                {['ALL', 'CHEST', 'BACK', 'LEGS', 'SHOULDERS', 'ARMS', 'CARDIO'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setExerciseFilter(cat)}
                    className={`px-2 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      exerciseFilter === cat
                        ? 'bg-[#17365d] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Exercise Items List */}
              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto pr-1 space-y-1">
                {filteredExercises.map((ex) => (
                  <div
                    key={ex.id}
                    onClick={() => {
                      setActiveExerciseId(ex.id);
                      setCustomExerciseName(null);
                      setActiveDrawerExercise({
                        name: ex.name,
                        sets: ex.muscleGroup === 'Cardio' ? 1 : 3,
                        reps: ex.muscleGroup === 'Cardio' ? '20 mins' : '10-12 reps',
                        restSec: ex.muscleGroup === 'Cardio' ? 0 : 75,
                        rpe: 'RPE 8',
                        notes: ex.cues.join(' · '),
                      });
                    }}
                    className={`p-3 rounded-2xl transition-all cursor-pointer border ${
                      activeExerciseId === ex.id
                        ? 'border-[#d45b73] bg-[#fdebf0]/30'
                        : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <ExerciseDemoVisual exerciseName={ex.name} size="sm" cues={ex.cues} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#243047] truncate">{ex.name}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#f5eee3] text-[#a47b3c] shrink-0">
                            {ex.muscleGroup}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#6f7c91] mt-0.5 truncate">
                          {ex.equipment} · {ex.difficulty}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Dedicated Cardio & Conditioning Logger Card */}
          <section
            data-testid="cardio-logger-card"
            className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e4e9f1]">
              <div className="flex items-center gap-3">
                <ExerciseDemoVisual exerciseName={cardioActivity} size="md" />
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                    Cardio & Conditioning Logger
                  </h3>
                  <p className="text-[11px] text-[#6f7c91]">
                    Tap visual for form cues · Bike, walk, run, HIIT, jump rope, or floor cardio
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold self-start sm:self-auto">
                Est. ~{effectiveCardioCalories} kcal
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cardio Workout
                </label>
                <select
                  data-testid="cardio-activity-select"
                  value={cardioActivity}
                  onChange={(e) => setCardioActivity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white text-[#243047]"
                >
                  {CARDIO_ACTIVITIES.map((act) => (
                    <option key={act.name} value={act.name}>
                      {act.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={cardioDuration}
                  onChange={(e) => {
                    setCardioDuration(Number(e.target.value));
                    if (!isCardioTimerRunning) {
                      setCardioTimerRemaining(null);
                      setCardioTimerCompleted(false);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Intensity
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['Low', 'Moderate', 'High'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setCardioIntensity(level)}
                      className={`py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        cardioIntensity === level
                          ? 'bg-[#17365d] text-white border-[#17365d]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Distance (km, opt.)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder="e.g. 5.0"
                  value={cardioDistance}
                  onChange={(e) => setCardioDistance(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>
            </div>

            {/* Live Cardio Countdown Timer Bar */}
            <div className="p-4 rounded-2xl bg-[#17365d] bg-gradient-to-r from-[#17365d] to-[#244b7a] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-sky-300 shrink-0" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
                    {cardioTimerCompleted ? 'Session Complete' : 'Cardio Countdown Timer'}
                  </div>
                  <div
                    data-testid="cardio-logger-timer-display"
                    className="text-2xl font-mono font-black tracking-tight"
                  >
                    {`${String(Math.floor(cardioDisplaySeconds / 60)).padStart(2, '0')}:${String(cardioDisplaySeconds % 60).padStart(2, '0')}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!cardioTimerCompleted && (
                  <button
                    type="button"
                    data-testid="cardio-logger-timer-toggle"
                    onClick={handleToggleLoggerCardioTimer}
                    className="px-4 py-2 rounded-xl bg-white text-[#17365d] hover:bg-sky-50 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    {isCardioTimerRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{cardioTimerRemaining !== null ? 'Resume' : 'Start Timer'}</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="cardio-logger-timer-reset"
                  onClick={handleResetLoggerCardioTimer}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                  Est. Calories (kcal):
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder={String(computedCardioCalories)}
                  value={cardioCaloriesOverride}
                  onChange={(e) => setCardioCaloriesOverride(e.target.value)}
                  className="w-28 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>

              {cardioTimerCompleted ? (
                <button
                  type="button"
                  data-testid="log-cardio-btn"
                  onClick={() => {
                    handleLogCardioSession();
                    handleResetLoggerCardioTimer();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>Log Cardio Session</span>
                </button>
              ) : (
                <span className="px-4 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold text-center">
                  Start &amp; finish {Math.max(1, Math.round(Number(cardioDuration) || 25))}m timer to unlock logging
                </span>
              )}
            </div>
          </section>

          {/* Today's Completed Workout History Log */}
          <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
              Today&apos;s Completed Workout History
            </h3>

            {todaysWorkoutSessions.length === 0 ? (
              <p className="text-xs text-[#6f7c91]">No completed workouts logged today yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {todaysWorkoutSessions.map((session) => (
                  <div
                    key={session.id}
                    data-testid={`logged-workout-card-${session.id}`}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">{session.splitName}</span>
                      <button
                        type="button"
                        data-testid={`remove-workout-${session.id}`}
                        aria-label={`Remove ${session.splitName}`}
                        onClick={() => {
                          deleteWorkoutSession(session.id);
                          showToast(`Removed "${session.splitName}" from workout history.`);
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                        title="Remove logged workout"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div className="text-[11px] text-[#6f7c91]">
                      Date: {session.date} · Duration: {session.durationMinutes} min
                    </div>

                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 pt-1 border-t border-slate-200">
                      <span>{session.totalSets} Sets performed</span>
                      <span className="text-emerald-700">{session.totalTonnage} kg total volume</span>
                    </div>

                    {session.notes && (
                      <p className="text-[11px] text-slate-500 italic mt-1">{session.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 3: CLINICAL NUTRITION & MEAL PLANNER (PHASE 3)   */}
      {/* ======================================================== */}
      {activeTab === 'NUTRITION' && (
        <div className="space-y-6">
          {/* 3 Clear Food Entry Actions */}
          <section className="bg-white border border-[#e4e9f1] rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#243047]">
                  Track Food &amp; Calories
                </h3>
                <p className="text-[11px] text-[#6f7c91]">
                  Scan a food photo (AI estimate), scan a packaged barcode (Open Food Facts), or search verified foods.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="scan-food-photo-btn"
                  onClick={() => {
                    setScannerMode('PHOTO');
                    setScannerModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Scan Food Photo</span>
                </button>
                <button
                  type="button"
                  data-testid="scan-barcode-btn"
                  onClick={() => {
                    setScannerMode('BARCODE');
                    setScannerModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#17365d] hover:bg-[#1e4679] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ScanBarcode className="w-3.5 h-3.5" />
                  <span>Scan Barcode</span>
                </button>
                <button
                  type="button"
                  data-testid="scan-label-btn"
                  onClick={() => {
                    setScannerMode('LABEL');
                    setScannerModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Scan Label</span>
                </button>
              </div>
            </div>

            {/* Verified Food Search */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="food-search-input"
                  placeholder="Search verified foods (e.g., Idli, Masala Dosa, Chapati, Chicken Biryani, Oats, Eggs)..."
                  value={foodSearchQuery}
                  onChange={(e) => setFoodSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/70 focus:bg-white"
                />
              </div>

              {(foodSearchQuery.trim().length > 0 || selectedVerifiedFood) && (
                <div className="space-y-2">
                  {foodSearchQuery.trim().length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {searchVerifiedFoods(foodSearchQuery)
                        .slice(0, 6)
                        .map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedVerifiedFood(item);
                              setSelectedFoodGrams(item.defaultServingGrams);
                            }}
                            className={`text-left p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                              selectedVerifiedFood?.id === item.id
                                ? 'border-orange-400 bg-orange-50'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="font-bold text-slate-800">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.per100g.calories} kcal / 100g · {item.defaultServingLabel}
                            </div>
                          </button>
                        ))}
                    </div>
                  )}

                  {selectedVerifiedFood && (
                    <div className="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-extrabold text-[#243047]">
                          {selectedVerifiedFood.name} ({selectedFoodGrams}g)
                        </div>
                        {(() => {
                          const calc = calculateFromPer100g(
                            selectedVerifiedFood.per100g,
                            selectedFoodGrams
                          );
                          return (
                            <div className="text-[11px] text-slate-600">
                              <strong>{calc.calories} kcal</strong> · {calc.proteinGrams}g P ·{' '}
                              {calc.carbsGrams}g C · {calc.fatGrams}g F · Verified ({selectedVerifiedFood.source})
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold text-slate-600">Grams:</label>
                        <input
                          type="number"
                          min={1}
                          value={selectedFoodGrams}
                          onChange={(e) =>
                            setSelectedFoodGrams(Math.max(1, Number(e.target.value)))
                          }
                          className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const calc = calculateFromPer100g(
                              selectedVerifiedFood.per100g,
                              selectedFoodGrams
                            );
                            addMealLog({
                              mealType,
                              name: selectedVerifiedFood.name,
                              calories: calc.calories,
                              proteinGrams: calc.proteinGrams,
                              carbsGrams: calc.carbsGrams,
                              fatGrams: calc.fatGrams,
                              fiberGrams: calc.fiberGrams,
                              quantity: selectedFoodGrams,
                              unit: 'g',
                              portionDescription: `${selectedFoodGrams}g`,
                              sourceType: 'MANUAL',
                              nutritionSource: selectedVerifiedFood.source,
                              verificationStatus: 'VERIFIED',
                            });
                            showToast(`Logged ${selectedVerifiedFood.name} (${calc.calories} kcal)`);
                            setSelectedVerifiedFood(null);
                            setFoodSearchQuery('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          + Log to {mealType}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Daily Energy & Macro Target Strip */}
          {(() => {
            const summary = summarizeDailyNutrition({
              mealLogs,
              targetCalories: wellness.caloriesTarget,
              proteinTarget: activeBlueprint.macros.proteinGrams,
              carbsTarget: activeBlueprint.macros.carbsGrams,
              fatTarget: activeBlueprint.macros.fatGrams,
            });
            return (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <article className="p-4 rounded-2xl bg-white border border-[#e4e9f1] shadow-xs">
              <span className="text-xs font-bold text-[#6f7c91]">Calories Intake</span>
              <div className="text-2xl font-extrabold text-[#243047] mt-1">
                {wellness.caloriesLogged} / {wellness.caloriesTarget} kcal
              </div>
              <div className="text-[11px] font-bold text-orange-600 mt-0.5">
                {summary.remainingCalories >= 0
                  ? `Remaining: ${summary.remainingCalories} kcal`
                  : `Over target by ${Math.abs(summary.remainingCalories)} kcal`}
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-2">
                <div
                  className="h-full bg-orange-500 rounded-full"
                  style={{ width: `${calorieProgress}%` }}
                />
              </div>
            </article>

            <article className="p-4 rounded-2xl bg-white border border-[#e4e9f1] shadow-xs">
              <span className="text-xs font-bold text-[#6f7c91]">Protein (1.8-2.2g/kg)</span>
              <div className="text-2xl font-extrabold text-[#243047] mt-1">
                {Math.round(totalProteinLogged)} / {activeBlueprint.macros.proteinGrams} g
              </div>
              <div className="text-[11px] text-emerald-600 font-bold mt-1">
                {Math.round((totalProteinLogged / Math.max(1, activeBlueprint.macros.proteinGrams)) * 100)}% of muscle target
              </div>
            </article>

            <article className="p-4 rounded-2xl bg-white border border-[#e4e9f1] shadow-xs">
              <span className="text-xs font-bold text-[#6f7c91]">Carbohydrates</span>
              <div className="text-2xl font-extrabold text-[#243047] mt-1">
                {Math.round(totalCarbsLogged)} / {activeBlueprint.macros.carbsGrams} g
              </div>
              <div className="text-[11px] text-amber-600 font-bold mt-1">
                Energy & glycogen replenishment
              </div>
            </article>

            <article className="p-4 rounded-2xl bg-white border border-[#e4e9f1] shadow-xs">
              <span className="text-xs font-bold text-[#6f7c91]">Healthy Fats</span>
              <div className="text-2xl font-extrabold text-[#243047] mt-1">
                {Math.round(totalFatLogged)} / {activeBlueprint.macros.fatGrams} g
              </div>
              <div className="text-[11px] text-indigo-600 font-bold mt-1">
                Hormonal balance & cell function
              </div>
            </article>
          </div>
            );
          })()}

          {/* Meal Logger & Today's Meals Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Add Meal Form (col-span-5) */}
            <section className="lg:col-span-5 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2 pb-3 border-b border-[#e4e9f1]">
                <Utensils className="w-4 h-4 text-orange-600" />
                <span>Log Meal or Snack</span>
              </h3>

              <form onSubmit={handleAddMeal} className="space-y-3 text-xs font-semibold">
                <div>
                  <label className="block text-slate-700 mb-1">Meal Type</label>
                  <select
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="BREAKFAST">🍳 Breakfast</option>
                    <option value="LUNCH">🥗 Lunch</option>
                    <option value="DINNER">🍲 Dinner</option>
                    <option value="SNACK">🍎 Snack / Pre-Workout</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Meal / Food Description *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Healthy lunch, Protein shake, Salad"
                    value={mealName}
                    onChange={(e) => setMealName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Calories (kcal) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={mealCalories}
                      onChange={(e) => setMealCalories(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Portion Size</label>
                    <input
                      type="text"
                      placeholder="e.g., 1 bowl, 200g, 1 serving"
                      value={mealPortion}
                      onChange={(e) => setMealPortion(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                {/* Macros Breakdown */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">Protein (g)</label>
                    <input
                      type="number"
                      min="0"
                      value={mealProtein}
                      onChange={(e) => setMealProtein(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">Carbs (g)</label>
                    <input
                      type="number"
                      min="0"
                      value={mealCarbs}
                      onChange={(e) => setMealCarbs(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">Fat (g)</label>
                    <input
                      type="number"
                      min="0"
                      value={mealFat}
                      onChange={(e) => setMealFat(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold transition-all shadow-md shadow-orange-600/20 cursor-pointer mt-2"
                >
                  + Add to Today's Nutrition Log
                </button>
              </form>
            </section>

            {/* Right: Today's Logged Meals (col-span-7) */}
            <section className="lg:col-span-7 bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                  Today's Meals Logged ({mealLogs.length})
                </h3>
                <span className="text-xs font-bold text-orange-600">
                  {wellness.caloriesLogged} kcal total
                </span>
              </div>

              {mealLogs.length === 0 ? (
                <p className="text-xs text-[#6f7c91]">No meals logged for today yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 space-y-1">
                  {mealLogs.map((m) => {
                    const isEditing = editingMealId === m.id;
                    const baseQty = m.quantity && m.quantity > 0 ? m.quantity : 1;
                    const ratio = isEditing && baseQty > 0 ? editingServings / baseQty : 1;
                    return (
                    <div key={m.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-lg">
                          {m.mealType === 'BREAKFAST'
                            ? '🍳'
                            : m.mealType === 'LUNCH'
                            ? '🥗'
                            : m.mealType === 'DINNER'
                            ? '🍲'
                            : '🍎'}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800">{m.name}</span>
                            {m.sourceType && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                                  m.verificationStatus === 'ESTIMATED'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {m.sourceType === 'PHOTO_AI'
                                  ? 'Photo AI · Estimated'
                                  : m.sourceType === 'BARCODE'
                                  ? 'Barcode · Verified'
                                  : m.verificationStatus === 'VERIFIED'
                                  ? 'Search · Verified'
                                  : 'Manual'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium">
                            {m.portionDescription ? `${m.portionDescription} · ` : ''}
                            {m.calories} kcal · {m.proteinGrams}g P · {m.carbsGrams}g C · {m.fatGrams}g F
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid={`edit-meal-servings-${m.id}`}
                          onClick={() => {
                            if (isEditing) {
                              setEditingMealId(null);
                            } else {
                              setEditingMealId(m.id);
                              setEditingServings(m.quantity && m.quantity > 0 ? m.quantity : 1);
                            }
                          }}
                          className="text-slate-400 hover:text-emerald-700 transition-colors cursor-pointer p-1"
                          title="Edit servings / quantity"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            duplicateMealLog(m.id);
                            showToast(`Duplicated "${m.name}"`);
                          }}
                          className="text-slate-400 hover:text-[#17365d] transition-colors cursor-pointer p-1"
                          title="Duplicate meal"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMealLog(m.id)}
                          className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer p-1"
                          title="Delete meal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-700">
                            {m.unit === 'g' || m.unit === 'ml' ? `Amount (${m.unit}):` : 'Servings:'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingServings((v) =>
                                Math.max(m.unit === 'g' || m.unit === 'ml' ? 5 : 0.25, Math.round((v - (m.unit === 'g' || m.unit === 'ml' ? 10 : 0.5)) * 100) / 100)
                              )
                            }
                            className="w-7 h-7 rounded-lg bg-white border border-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            step={m.unit === 'g' || m.unit === 'ml' ? 5 : 0.25}
                            min={0.25}
                            value={editingServings}
                            onChange={(e) =>
                              setEditingServings(Math.max(0.25, Number(e.target.value) || 0.25))
                            }
                            className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white text-center font-bold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingServings((v) =>
                                Math.round((v + (m.unit === 'g' || m.unit === 'ml' ? 10 : 0.5)) * 100) / 100
                              )
                            }
                            className="w-7 h-7 rounded-lg bg-white border border-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                          >
                            +
                          </button>
                          <span className="text-[11px] font-bold text-orange-700">
                            → {Math.round(m.calories * ratio)} kcal
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextCal = Math.round(m.calories * ratio);
                              const nextP = Math.round(m.proteinGrams * ratio * 10) / 10;
                              const nextC = Math.round(m.carbsGrams * ratio * 10) / 10;
                              const nextF = Math.round(m.fatGrams * ratio * 10) / 10;
                              const nextFiber =
                                m.fiberGrams !== undefined
                                  ? Math.round(m.fiberGrams * ratio * 10) / 10
                                  : undefined;
                              updateMealLog(m.id, {
                                quantity: editingServings,
                                calories: nextCal,
                                proteinGrams: nextP,
                                carbsGrams: nextC,
                                fatGrams: nextF,
                                fiberGrams: nextFiber,
                                portionDescription: `${editingServings} ${m.unit || 'serving'}${
                                  editingServings !== 1 && (!m.unit || m.unit === 'serving') ? 's' : ''
                                }`,
                              });
                              setEditingMealId(null);
                              showToast(`Updated "${m.name}" to ${nextCal} kcal`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMealId(null)}
                            className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                    </div>
                  );})}
                </div>
              )}
            </section>
          </div>

          {/* Adaptive Meal Plan Recommendations */}
          <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#a47b3c]" />
                  <span>Adaptive Meal Plan Suggestions</span>
                </h3>
                <p className="text-xs text-[#6f7c91]">
                  Tailored to your {userInputs.dietaryPreference ? userInputs.dietaryPreference.replace(/_/g, ' ') : 'balanced'} preference and {activeBlueprint.targetCalories} kcal target.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activeBlueprint.dailyMealPlan.map((rec, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#a47b3c]">{rec.mealType} ({rec.time})</span>
                      <span className="text-slate-500 font-mono">{rec.calories} kcal</span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-800 mt-1">
                      {rec.title}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">{rec.ingredients}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>{rec.proteinG}g Protein</span>
                    <button
                      onClick={() => {
                        addMealLog({
                          mealType: (rec.mealType.toUpperCase() as MealType) || 'SNACK',
                          name: rec.title,
                          calories: rec.calories,
                          proteinGrams: rec.proteinG,
                          carbsGrams: rec.carbsG,
                          fatGrams: rec.fatG,
                          portionDescription: 'Recommended standard serving',
                        });
                        showToast(`Logged suggested meal "${rec.title}"!`);
                      }}
                      className="text-xs font-bold text-[#d45b73] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>+ Log This Meal</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Interactive Workout Drawer (Strength Set Cards + Rest Timer / Cardio Timer) */}
      <InteractiveWorkoutDrawer
        exercise={activeDrawerExercise}
        muscleGroup={
          activeDrawerExercise
            ? inferExerciseMuscleGroup(activeDrawerExercise.name)
            : 'Full Body'
        }
        defaultWeightKg={currentWeight}
        onClose={() => setActiveDrawerExercise(null)}
        onCompleteStrength={handleDrawerCompleteStrength}
        onCompleteCardio={handleDrawerCompleteCardio}
      />

      {/* Food Photo AI & Barcode Scanner Modal */}
      <FoodScannerModal
        isOpen={scannerModalOpen}
        initialMode={scannerMode}
        defaultMealType={mealType}
        onClose={() => setScannerModalOpen(false)}
        onSaveMeals={(meals) => {
          meals.forEach((meal) => addMealLog(meal));
          showToast(`Logged ${meals.length} item(s) to ${meals[0]?.mealType || mealType}!`);
        }}
      />

      {/* Sound, Timer & Notification Preferences Modal */}
      <AnimatePresence>
        {soundModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSoundModalOpen(false)}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-[#17365d]" />
                  <h3 className="text-base font-extrabold text-[#243047]">
                    Sound &amp; Alert Preferences
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundModalOpen(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Done
                </button>
              </div>

              {/* Timer Sound */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Workout &amp; Rest Timer Sound
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={soundPrefs.timerSound}
                    onChange={(e) => {
                      const next: SoundPreferences = {
                        ...soundPrefs,
                        timerSound: e.target.value as SoundPreferences['timerSound'],
                      };
                      setSoundPrefs(next);
                      saveSoundPreferences(next);
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#243047]"
                  >
                    {TIMER_SOUND_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                    {customSounds.map((cs) => (
                      <option key={cs.id} value={`custom:${cs.id}`}>
                        🎵 {cs.name} (Custom)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => previewSound(soundPrefs.timerSound, soundPrefs.volume)}
                    className="px-3 py-2 rounded-xl bg-[#17365d] hover:bg-[#1f477a] text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {/* Notification / Water Reminder Sound */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Notification &amp; Water Reminder Sound
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={soundPrefs.notificationSound}
                    onChange={(e) => {
                      const next: SoundPreferences = {
                        ...soundPrefs,
                        notificationSound: e.target.value as SoundPreferences['notificationSound'],
                      };
                      setSoundPrefs(next);
                      saveSoundPreferences(next);
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#243047]"
                  >
                    {NOTIFICATION_SOUND_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                    {customSounds.map((cs) => (
                      <option key={cs.id} value={`custom:${cs.id}`}>
                        🎵 {cs.name} (Custom)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => previewSound(soundPrefs.notificationSound, soundPrefs.volume)}
                    className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {/* Master Volume Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Alert Volume</span>
                  <span className="text-[#17365d]">{Math.round(soundPrefs.volume * 100)}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(soundPrefs.volume * 100)}
                    onChange={(e) => {
                      const next: SoundPreferences = {
                        ...soundPrefs,
                        volume: Number(e.target.value) / 100,
                      };
                      setSoundPrefs(next);
                      saveSoundPreferences(next);
                    }}
                    className="flex-1 accent-[#17365d] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => previewSound(soundPrefs.timerSound, soundPrefs.volume)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Test
                  </button>
                </div>
              </div>

              {/* Custom Audio Upload */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Custom Sounds ({customSounds.length})
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Add Custom Sound</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.size > 2 * 1024 * 1024) {
                          showToast('Please choose an audio clip under 2 MB');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            try {
                              const added = addCustomSound(file.name, reader.result);
                              setCustomSounds(getCustomSounds());
                              showToast(`Added custom sound "${added.name}"`);
                            } catch {
                              showToast('Storage full — remove an old custom sound first');
                            }
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>

                {customSounds.length > 0 ? (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {customSounds.map((cs) => (
                      <div
                        key={cs.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <span className="font-bold text-[#243047] truncate">🎵 {cs.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => previewSound(`custom:${cs.id}`, soundPrefs.volume)}
                            className="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-[#17365d] font-bold cursor-pointer"
                          >
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteCustomSound(cs.id);
                              setCustomSounds(getCustomSounds());
                              setSoundPrefs(getSoundPreferences());
                              showToast(`Removed "${cs.name}"`);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete custom sound"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Upload your own .mp3, .wav, or .ogg tone (under 2 MB) to use for timers or water alerts.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
