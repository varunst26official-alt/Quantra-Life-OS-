export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'carry'
  | 'core_anti_extension'
  | 'core_anti_rotation'
  | 'locomotion'
  | 'cardio'
  | 'mobility'
  | 'isolation';

export type EquipmentRequirement =
  | 'DUMBBELLS'
  | 'ADJUSTABLE_BENCH'
  | 'FITNESS_BIKE'
  | 'FLOOR_MAT'
  | 'BARBELL_MACHINES';

export interface StructuredExerciseGuide {
  id: string;
  canonicalName: string;
  aliases: string[];
  category: 'strength' | 'cardio' | 'core' | 'mobility' | 'warmup';
  movementPattern: MovementPattern;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipmentRequired: EquipmentRequirement[];
  equipmentOptional?: EquipmentRequirement[];
  difficulty: ExerciseDifficulty;
  description: string;
  howTo: string[];
  instructions: {
    setup: string[];
    execution: string[];
    breathing: string;
    tempoCue: string;
  };
  commonMistakes: string[];
  coachingCues: string[];
  easierAlternatives: string[];
  harderAlternatives: string[];
  lowImpactAlternative?: string;
  contraindicationNotes?: string[];
  guideVersion: number;
  reviewed: boolean;
}

/** Backward-compatible return shape consumed by existing UI components */
export interface ExerciseGuide {
  id?: string;
  canonicalName?: string;
  category?: StructuredExerciseGuide['category'];
  movementPattern?: MovementPattern;
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  equipmentRequired?: EquipmentRequirement[];
  difficulty?: ExerciseDifficulty;
  description: string;
  howTo: string[];
  commonMistakes?: string[];
  coachingCues?: string[];
  easierAlternatives?: string[];
  harderAlternatives?: string[];
  lowImpactAlternative?: string;
  contraindicationNotes?: string[];
  reviewed?: boolean;
}

function defineGuide(
  spec: Omit<StructuredExerciseGuide, 'howTo' | 'guideVersion' | 'reviewed'> & {
    reviewed?: boolean;
    guideVersion?: number;
  }
): StructuredExerciseGuide {
  const setupLine = spec.instructions.setup.join(' ');
  const execLine = spec.instructions.execution.join(' ');
  const thirdLine = `${spec.instructions.breathing} (${spec.instructions.tempoCue}).`;
  return {
    ...spec,
    howTo: [setupLine, execLine, thirdLine],
    guideVersion: spec.guideVersion ?? 2,
    reviewed: spec.reviewed ?? true,
  };
}

export const EXERCISE_LIBRARY: StructuredExerciseGuide[] = [
  // ── Chest & Horizontal Push ───────────────────────────────────────────────
  defineGuide({
    id: 'flat_dumbbell_press',
    canonicalName: 'Flat Dumbbell Press',
    aliases: ['flat dumbbell press (heavy pair)', 'floor dumbbell chest press', 'dumbbell bench press'],
    category: 'strength',
    movementPattern: 'horizontal_push',
    primaryMuscles: ['Pectoralis Major'],
    secondaryMuscles: ['Anterior Deltoids', 'Triceps Brachii'],
    equipmentRequired: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Primary horizontal chest press targeting the mid-pectorals, anterior deltoids, and triceps.',
    instructions: {
      setup: ['Lie flat on the bench with shoulder blades pinched down and back, and feet planted firmly on the floor.'],
      execution: ['Lower the dumbbells with elbows at ~45° from your torso until wrists stack over elbows, then press up smoothly.'],
      breathing: 'Inhale during the lowering phase and exhale as you press up',
      tempoCue: '3-1-1 controlled tempo',
    },
    commonMistakes: ['Flaring elbows straight out to 90°', 'Bouncing dumbbells off the chest', 'Lifting hips off the bench'],
    coachingCues: ['Tuck elbows ~45°', 'Drive feet into the floor'],
    easierAlternatives: ['push_ups', 'floor_dumbbell_press'],
    harderAlternatives: ['incline_dumbbell_press', 'barbell_bench_press'],
  }),
  defineGuide({
    id: 'floor_dumbbell_press',
    canonicalName: 'Floor Dumbbell Chest Press',
    aliases: ['floor dumbbell press', 'dumbbell floor press'],
    category: 'strength',
    movementPattern: 'horizontal_push',
    primaryMuscles: ['Pectoralis Major', 'Triceps Brachii'],
    secondaryMuscles: ['Anterior Deltoids'],
    equipmentRequired: ['DUMBBELLS', 'FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Shoulder-friendly horizontal press performed on the floor to limit bottom-end shoulder strain.',
    instructions: {
      setup: ['Lie on the mat with knees bent, feet flat, and upper back braced into the floor.'],
      execution: ['Lower dumbbells until the backs of your triceps lightly touch the floor, pause 1 second, then press straight up.'],
      breathing: 'Inhale as triceps touch down and exhale on the press',
      tempoCue: '2-1-1 pause at floor',
    },
    commonMistakes: ['Crashing elbows hard onto the floor', 'Overarching the lower back'],
    coachingCues: ['Pause gently on triceps', 'Keep wrists stacked'],
    easierAlternatives: ['push_ups'],
    harderAlternatives: ['flat_dumbbell_press'],
  }),
  defineGuide({
    id: 'barbell_bench_press',
    canonicalName: 'Barbell Flat Bench Press',
    aliases: ['barbell bench press', 'flat barbell bench press'],
    category: 'strength',
    movementPattern: 'horizontal_push',
    primaryMuscles: ['Pectoralis Major'],
    secondaryMuscles: ['Anterior Deltoids', 'Triceps Brachii'],
    equipmentRequired: ['BARBELL_MACHINES', 'ADJUSTABLE_BENCH'],
    difficulty: 'intermediate',
    description: 'Classic compound barbell press for maximal upper-body pressing strength and chest hypertrophy.',
    instructions: {
      setup: ['Grip the bar slightly wider than shoulder width, retract your shoulder blades, and plant feet firmly.'],
      execution: ['Lower the bar with control to the mid-sternum, pause briefly, and drive evenly back to lockout.'],
      breathing: 'Brace breath before descent and exhale past the sticking point',
      tempoCue: '2-1-1 controlled tempo',
    },
    commonMistakes: ['Bouncing bar off the sternum', 'Losing upper-back tightness'],
    coachingCues: ['Bend the bar slightly to engage lats', 'Touch mid-chest'],
    easierAlternatives: ['flat_dumbbell_press'],
    harderAlternatives: ['incline_dumbbell_press'],
  }),
  defineGuide({
    id: 'incline_dumbbell_press',
    canonicalName: 'Incline Dumbbell Press',
    aliases: ['incline dumbbell press (30° bench · medium pair)', 'incline barbell bench press', 'incline press'],
    category: 'strength',
    movementPattern: 'horizontal_push',
    primaryMuscles: ['Clavicular Pectorals (Upper Chest)'],
    secondaryMuscles: ['Anterior Deltoids', 'Triceps Brachii'],
    equipmentRequired: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Targets the upper chest fibers and front shoulders on a 30° incline.',
    instructions: {
      setup: ['Set the adjustable bench to a 30° incline and brace your upper back against the pad.'],
      execution: ['Lower weights slowly to the outer upper chest with elbows at ~45°, then press up and slightly inward.'],
      breathing: 'Inhale on the descent and exhale smoothly at the top',
      tempoCue: '3-0-1 controlled tempo',
    },
    commonMistakes: ['Setting bench angle too steep (45–60°)', 'Shrugging shoulders toward ears'],
    coachingCues: ['Keep chest proud', '30° bench angle'],
    easierAlternatives: ['flat_dumbbell_press', 'push_ups'],
    harderAlternatives: ['barbell_bench_press'],
  }),
  defineGuide({
    id: 'cable_chest_fly',
    canonicalName: 'Cable Chest Fly / Pec Deck',
    aliases: ['cable chest fly', 'pec deck', 'dumbbell hex press', 'hex press'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Pectoralis Major'],
    secondaryMuscles: ['Anterior Deltoids'],
    equipmentRequired: ['BARBELL_MACHINES'],
    equipmentOptional: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Chest isolation movement emphasizing continuous pectoral tension and a controlled stretch.',
    instructions: {
      setup: ['Set handles at chest height, step forward into a staggered stance, and maintain a soft elbow bend.'],
      execution: ['Open arms wide until you feel a comfortable chest stretch, then squeeze pectorals to bring hands together.'],
      breathing: 'Inhale as arms open and exhale as hands meet',
      tempoCue: '2-1-2 squeeze',
    },
    commonMistakes: ['Turning the fly into a press by bending elbows deeply', 'Letting shoulders roll forward'],
    coachingCues: ['Hug a wide tree', 'Keep shoulders down'],
    easierAlternatives: ['push_ups'],
    harderAlternatives: ['incline_dumbbell_press'],
  }),
  defineGuide({
    id: 'push_ups',
    canonicalName: 'Push-Ups',
    aliases: ['standard push-ups', 'incline push-ups', 'tempo push-ups', 'push-ups (knee or full)', 'diamond push-ups'],
    category: 'strength',
    movementPattern: 'horizontal_push',
    primaryMuscles: ['Pectoralis Major', 'Triceps Brachii'],
    secondaryMuscles: ['Anterior Deltoids', 'Rectus Abdominis'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Foundational bodyweight horizontal press building chest, triceps, and anterior core stability.',
    instructions: {
      setup: ['Place hands slightly wider than shoulder-width, brace abs and glutes, and align head to heels.'],
      execution: ['Lower your chest toward the floor with elbows angled ~45° back, then push the floor away cleanly.'],
      breathing: 'Inhale lowering down and exhale pressing up',
      tempoCue: '2-1-1 controlled tempo',
    },
    commonMistakes: ['Sagging hips', 'Flaring elbows to 90°', 'Half-rep range of motion'],
    coachingCues: ['Squeeze glutes', 'Chest to 2 inches above floor'],
    easierAlternatives: ['floor_dumbbell_press'],
    harderAlternatives: ['pike_push_ups', 'flat_dumbbell_press'],
  }),
  defineGuide({
    id: 'pike_push_ups',
    canonicalName: 'Pike Push-Ups',
    aliases: ['pike push-ups (shoulder focus)', 'pike pushups'],
    category: 'strength',
    movementPattern: 'vertical_push',
    primaryMuscles: ['Anterior Deltoids', 'Medial Deltoids'],
    secondaryMuscles: ['Triceps Brachii', 'Upper Trapezius'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'intermediate',
    description: 'Inverted-V bodyweight vertical press targeting the shoulders and upper triceps without weights.',
    instructions: {
      setup: ['Start in a downward-dog inverted V with hips hiked high, hands shoulder-width apart, and head between arms.'],
      execution: ['Bend elbows to lower the crown of your head forward and down toward a point ahead of your hands, then press back up.'],
      breathing: 'Inhale lowering head toward floor and exhale pressing back to pike',
      tempoCue: '2-1-1 vertical path',
    },
    commonMistakes: ['Dropping hips into a standard push-up', 'Letting elbows flare wide sideways'],
    coachingCues: ['Keep hips high', 'Lower head slightly ahead of hands'],
    easierAlternatives: ['push_ups', 'seated_dumbbell_shoulder_press'],
    harderAlternatives: ['barbell_overhead_press'],
  }),

  // ── Shoulders & Arms ──────────────────────────────────────────────────────
  defineGuide({
    id: 'seated_dumbbell_shoulder_press',
    canonicalName: 'Seated Dumbbell Shoulder Press',
    aliases: ['seated dumbbell shoulder press (bench 75° · medium pair)', 'standing dumbbell shoulder press', 'overhead dumbbell press'],
    category: 'strength',
    movementPattern: 'vertical_push',
    primaryMuscles: ['Anterior Deltoids', 'Medial Deltoids'],
    secondaryMuscles: ['Triceps Brachii', 'Core'],
    equipmentRequired: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Vertical pressing compound lift for shoulder strength, triceps lockout, and upper-back stability.',
    instructions: {
      setup: ['Set the bench to 75° (or stand tall), brace your ribs down, and hold dumbbells at ear height with vertical forearms.'],
      execution: ['Press dumbbells smoothly overhead until biceps align beside your ears, then lower under control.'],
      breathing: 'Exhale pressing overhead and inhale lowering to ears',
      tempoCue: '2-0-2 controlled tempo',
    },
    commonMistakes: ['Overarching the lower back', 'Banging dumbbells together at the top'],
    coachingCues: ['Tuck ribs down', 'Forearms vertical'],
    easierAlternatives: ['pike_push_ups'],
    harderAlternatives: ['barbell_overhead_press'],
  }),
  defineGuide({
    id: 'barbell_overhead_press',
    canonicalName: 'Barbell Overhead Press',
    aliases: ['standing barbell overhead press', 'military press', 'overhead press'],
    category: 'strength',
    movementPattern: 'vertical_push',
    primaryMuscles: ['Anterior Deltoids', 'Medial Deltoids'],
    secondaryMuscles: ['Triceps Brachii', 'Upper Chest', 'Core'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'intermediate',
    description: 'Full-body standing barbell press developing overhead stability, shoulder mass, and core bracing.',
    instructions: {
      setup: ['Grip bar just outside shoulders resting on front delts, squeeze glutes, and brace your abs tight.'],
      execution: ['Tuck chin slightly to clear the bar, press vertically overhead, and push head through at lockout.'],
      breathing: 'Brace before pressing and exhale at lockout',
      tempoCue: '2-0-1 crisp drive',
    },
    commonMistakes: ['Leaning back excessively', 'Pressing the bar forward away from center of mass'],
    coachingCues: ['Squeeze glutes', 'Bar travels in a straight vertical line'],
    easierAlternatives: ['seated_dumbbell_shoulder_press'],
    harderAlternatives: ['dumbbell_thrusters'],
  }),
  defineGuide({
    id: 'dumbbell_lateral_raises',
    canonicalName: 'Dumbbell Lateral Raises',
    aliases: ['dumbbell lateral raises (light pair)', 'cable lateral raises', 'lateral raise'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Medial Deltoids'],
    secondaryMuscles: ['Upper Trapezius'],
    equipmentRequired: ['DUMBBELLS'],
    difficulty: 'beginner',
    description: 'Isolates the side deltoid to build shoulder width and scapular control.',
    instructions: {
      setup: ['Stand tall with light dumbbells at your sides, slight torso lean forward, and soft elbow bend.'],
      execution: ['Raise arms out to the sides in the scapular plane—leading with elbows—until hands reach shoulder height.'],
      breathing: 'Exhale raising arms and inhale lowering slowly',
      tempoCue: '1-1-3 slow eccentric',
    },
    commonMistakes: ['Swinging hips for momentum', 'Shrugging traps up toward ears'],
    coachingCues: ['Push weights away toward walls', 'Stop at shoulder level'],
    easierAlternatives: ['face_pulls'],
    harderAlternatives: ['seated_dumbbell_shoulder_press'],
  }),
  defineGuide({
    id: 'face_pulls',
    canonicalName: 'Face Pulls with External Rotation',
    aliases: ['face pulls', 'rear delt fly', 'bent-over rear delt fly (light pair)', 'prone y-t-w raises', 'reverse snow angels'],
    category: 'strength',
    movementPattern: 'horizontal_pull',
    primaryMuscles: ['Posterior Deltoids', 'Rhomboids', 'External Rotators'],
    secondaryMuscles: ['Mid Trapezius'],
    equipmentRequired: ['BARBELL_MACHINES'],
    equipmentOptional: ['DUMBBELLS', 'FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Strengthens the rear deltoids, rhomboids, and rotator cuff for balanced shoulder posture.',
    instructions: {
      setup: ['Set rope at upper-chest/eye height (or hinge 45° for dumbbell rear-delt fly) with neck neutral.'],
      execution: ['Pull toward your forehead while rotating thumbs backward so shoulder blades squeeze together.'],
      breathing: 'Exhale during pull and inhale on controlled return',
      tempoCue: '1-2-2 peak squeeze',
    },
    commonMistakes: ['Shrugging upper traps', 'Pulling with biceps instead of rear shoulders'],
    coachingCues: ['Lead with thumbs back', 'Keep shoulders down'],
    easierAlternatives: ['prone_ytw'],
    harderAlternatives: ['chest_supported_row'],
  }),
  defineGuide({
    id: 'prone_ytw',
    canonicalName: 'Prone Y-T-W & Reverse Snow Angels',
    aliases: ['prone y-t-w', 'reverse snow angels'],
    category: 'mobility',
    movementPattern: 'horizontal_pull',
    primaryMuscles: ['Posterior Deltoids', 'Mid/Lower Trapezius'],
    secondaryMuscles: ['Rhomboids', 'Spinal Erectors'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Zero-equipment upper-back and rotator-cuff activation drill improving posture and scapular control.',
    instructions: {
      setup: ['Lie face-down on the mat with forehead resting lightly and ribs tucked in.'],
      execution: ['Lift arms into Y, T, and W shapes (thumbs pointing up) while squeezing shoulder blades down and together.'],
      breathing: 'Breathe steadily without holding your breath',
      tempoCue: '2s hold at top',
    },
    commonMistakes: ['Hyperextending the neck', 'Arching the lower back excessively'],
    coachingCues: ['Keep neck long', 'Thumbs toward ceiling'],
    easierAlternatives: ['mobility_flow'],
    harderAlternatives: ['face_pulls'],
  }),
  defineGuide({
    id: 'incline_dumbbell_bicep_curl',
    canonicalName: 'Incline Dumbbell Bicep Curl',
    aliases: ['incline dumbbell curls', 'incline bicep curl', 'incline curl'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Biceps Brachii (Long Head)'],
    secondaryMuscles: ['Brachialis', 'Forearms'],
    equipmentRequired: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Arm-isolation curl performed on a 45° incline bench to stretch and load the long head of the biceps.',
    instructions: {
      setup: ['Set the bench to ~45°, sit back with shoulder blades against the pad, and let arms hang straight down beside you.'],
      execution: ['Keep upper arms stationary pointing at the floor and curl dumbbells up while rotating palms upward.'],
      breathing: 'Exhale curling up and inhale lowering to full arm extension',
      tempoCue: '1-1-3 slow stretch',
    },
    commonMistakes: ['Swinging elbows forward during the curl', 'Cutting the bottom stretch short'],
    coachingCues: ['Keep elbows pinned behind torso', 'Full extension at bottom'],
    easierAlternatives: ['dumbbell_hammer_curl'],
    harderAlternatives: ['dumbbell_hammer_curl'],
  }),
  defineGuide({
    id: 'dumbbell_hammer_curl',
    canonicalName: 'Dumbbell Hammer / Bicep Curl',
    aliases: ['hammer curls', 'bicep curls', 'barbell curl', 'cable bicep curl', 'preacher curl'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Biceps Brachii', 'Brachialis'],
    secondaryMuscles: ['Brachioradialis'],
    equipmentRequired: ['DUMBBELLS'],
    equipmentOptional: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Targeted elbow-flexion curl building biceps thickness and forearm strength.',
    instructions: {
      setup: ['Stand tall with elbows pinned beside your ribs and palms facing inward (neutral) or forward (supinated).'],
      execution: ['Curl weights up smoothly without rocking your torso, squeeze biceps at top, and lower to full extension.'],
      breathing: 'Exhale on curl and inhale on 2–3s descent',
      tempoCue: '1-1-2 controlled',
    },
    commonMistakes: ['Using lower-back swing', 'Elbows drifting far forward'],
    coachingCues: ['Pin elbows to ribs', 'Control the lowering phase'],
    easierAlternatives: ['incline_dumbbell_bicep_curl'],
    harderAlternatives: ['incline_dumbbell_bicep_curl'],
  }),
  defineGuide({
    id: 'tricep_extension',
    canonicalName: 'Overhead Tricep Extension / Pushdown',
    aliases: ['overhead dumbbell tricep extension', 'cable tricep rope pushdown', 'skull crusher', 'tricep dips'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Triceps Brachii'],
    secondaryMuscles: ['Anconeus'],
    equipmentRequired: ['DUMBBELLS'],
    equipmentOptional: ['BARBELL_MACHINES', 'ADJUSTABLE_BENCH'],
    difficulty: 'beginner',
    description: 'Isolates the triceps (including the long head) for stronger pressing lockouts and arm definition.',
    instructions: {
      setup: ['Keep upper arms steady—pointed overhead for dumbbell extensions or pinned to ribs for cable pushdowns.'],
      execution: ['Bend only at the elbows to feel a triceps stretch, then extend forearms cleanly to full lockout.'],
      breathing: 'Inhale on bend and exhale extending to lockout',
      tempoCue: '2-1-1 smooth lockout',
    },
    commonMistakes: ['Flaring elbows wide', 'Moving shoulders instead of hinging at elbows'],
    coachingCues: ['Upper arms stay frozen', 'Full triceps squeeze'],
    easierAlternatives: ['push_ups'],
    harderAlternatives: ['flat_dumbbell_press'],
  }),

  // ── Back & Pull ───────────────────────────────────────────────────────────
  defineGuide({
    id: 'chest_supported_row',
    canonicalName: 'Chest-Supported Incline Dumbbell Row',
    aliases: ['chest-supported dumbbell row', 'incline dumbbell row', 'single-arm dumbbell row', 'one-arm dumbbell row', 'seated cable row', 'barbell bent-over row'],
    category: 'strength',
    movementPattern: 'horizontal_pull',
    primaryMuscles: ['Latissimus Dorsi', 'Rhomboids'],
    secondaryMuscles: ['Posterior Deltoids', 'Biceps Brachii'],
    equipmentRequired: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    equipmentOptional: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Horizontal pulling compound lift targeting the lats, mid-back, and rhomboids with minimal lower-back fatigue.',
    instructions: {
      setup: ['Lie chest-down on a 30–45° incline bench (or brace flat spine for bent-over/one-arm rows) with arms hanging long.'],
      execution: ['Drive elbows back toward your hips—not toward your ears—squeezing shoulder blades together for 1 second.'],
      breathing: 'Exhale pulling elbows back and inhale lowering to a full lat stretch',
      tempoCue: '1-1-2 squeeze & stretch',
    },
    commonMistakes: ['Shrugging shoulders up', 'Jerking torso to lift too-heavy weight'],
    coachingCues: ['Pull elbows to hip pockets', 'Pause at the top'],
    easierAlternatives: ['prone_ytw'],
    harderAlternatives: ['pull_ups'],
  }),
  defineGuide({
    id: 'pull_ups',
    canonicalName: 'Pull-Ups / Lat Pulldown',
    aliases: ['neutral-grip weighted / bodyweight pull-ups', 'lat pulldown', 'wide-grip lat pulldown', 'dead hang'],
    category: 'strength',
    movementPattern: 'vertical_pull',
    primaryMuscles: ['Latissimus Dorsi'],
    secondaryMuscles: ['Biceps Brachii', 'Lower Trapezius', 'Forearms'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'intermediate',
    description: 'Vertical pulling movement for upper-back width, lat strength, and shoulder decompression.',
    instructions: {
      setup: ['Grip the bar just outside shoulder width and depress shoulders away from your ears before pulling.'],
      execution: ['Pull elbows down toward your ribcage until chin clears bar (or bar reaches upper chest), then control back to full stretch.'],
      breathing: 'Exhale pulling down/up and inhale returning to full hang',
      tempoCue: '1-1-2 full stretch',
    },
    commonMistakes: ['Half-reps at the bottom', 'Rounding shoulders forward at top'],
    coachingCues: ['Lead with chest to bar', 'Drive elbows down'],
    easierAlternatives: ['chest_supported_row'],
    harderAlternatives: ['pull_ups'],
  }),
  defineGuide({
    id: 'superman_hold',
    canonicalName: 'Superman Posterior-Chain Hold',
    aliases: ['superman', 'superman holds'],
    category: 'core',
    movementPattern: 'hinge',
    primaryMuscles: ['Spinal Erectors', 'Gluteus Maximus'],
    secondaryMuscles: ['Posterior Deltoids', 'Hamstrings'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Bodyweight posterior-chain drill strengthening the lower back, glutes, and upper back.',
    instructions: {
      setup: ['Lie face-down on a mat with arms extended overhead and legs straight.'],
      execution: ['Gently lift chest, arms, and thighs a few inches off the floor while keeping your gaze down at the mat.'],
      breathing: 'Breathe steadily while holding the top squeeze',
      tempoCue: '2–3s isometric hold',
    },
    commonMistakes: ['Cranking neck upward', 'Jerking legs too high causing lower-back pinch'],
    coachingCues: ['Keep neck neutral', 'Squeeze glutes gently'],
    easierAlternatives: ['glute_bridge'],
    harderAlternatives: ['romanian_deadlift'],
  }),

  // ── Legs & Glutes ─────────────────────────────────────────────────────────
  defineGuide({
    id: 'goblet_squat',
    canonicalName: 'Goblet Squat',
    aliases: ['goblet squats (heavy dumbbell)', 'sumo goblet squat', 'dumbbell squat', 'barbell back squat', 'front squat'],
    category: 'strength',
    movementPattern: 'squat',
    primaryMuscles: ['Quadriceps', 'Gluteus Maximus'],
    secondaryMuscles: ['Adductors', 'Core'],
    equipmentRequired: ['DUMBBELLS'],
    equipmentOptional: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Foundational lower-body squat building quad, glute, and upright core strength.',
    instructions: {
      setup: ['Hold one dumbbell vertically against your sternum with feet shoulder-width apart and toes slightly turned out.'],
      execution: ['Sit hips back and down between your knees until thighs reach parallel or deeper, then drive through mid-foot to stand.'],
      breathing: 'Inhale bracing down and exhale driving up',
      tempoCue: '3-1-1 controlled depth',
    },
    commonMistakes: ['Knees caving inward', 'Heels lifting off the floor', 'Rounding lower back at bottom'],
    coachingCues: ['Elbows inside knees at bottom', 'Spread the floor with your feet'],
    easierAlternatives: ['bodyweight_squat'],
    harderAlternatives: ['bulgarian_split_squat', 'dumbbell_thrusters'],
  }),
  defineGuide({
    id: 'bodyweight_squat',
    canonicalName: 'Bodyweight Squat',
    aliases: ['bodyweight squats', 'bodyweight squats (tempo 3-1-1)', 'bodyweight squats (3s eccentric)', 'wide-stance bodyweight squats'],
    category: 'strength',
    movementPattern: 'squat',
    primaryMuscles: ['Quadriceps', 'Gluteus Maximus'],
    secondaryMuscles: ['Core', 'Calves'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Zero-equipment squat pattern developing lower-body endurance, hip mobility, and knee tracking.',
    instructions: {
      setup: ['Stand with feet shoulder-width apart, chest tall, and arms extended forward for balance.'],
      execution: ['Lower slowly for 3 seconds until hips reach knee level, pause briefly, and stand smoothly without locking knees.'],
      breathing: 'Inhale on descent and exhale standing up',
      tempoCue: '3-1-1 tempo',
    },
    commonMistakes: ['Rising onto toes', 'Letting knees collapse inward'],
    coachingCues: ['Weight evenly on whole foot', 'Chest proud'],
    easierAlternatives: ['glute_bridge'],
    harderAlternatives: ['goblet_squat', 'squat_jumps'],
  }),
  defineGuide({
    id: 'squat_jumps',
    canonicalName: 'Bodyweight Squat Jumps',
    aliases: ['squat jumps', 'jump squats'],
    category: 'cardio',
    movementPattern: 'squat',
    primaryMuscles: ['Quadriceps', 'Gluteus Maximus', 'Calves'],
    secondaryMuscles: ['Core'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'intermediate',
    description: 'Explosive plyometric squat variation building lower-body power and elevating heart rate rapidly.',
    instructions: {
      setup: ['Set feet shoulder-width apart on a non-slip mat with knees soft and core braced.'],
      execution: ['Drop into a half-to-parallel squat, explode upward off the balls of your feet, and land softly right into the next rep.'],
      breathing: 'Inhale dropping down and exhale forcefully on jump',
      tempoCue: 'Explosive up, soft silent landing',
    },
    commonMistakes: ['Landing with stiff straight knees', 'Slamming heels loudly'],
    coachingCues: ['Land like a ninja', 'Absorb impact through hips'],
    easierAlternatives: ['bodyweight_squat'],
    harderAlternatives: ['dumbbell_thrusters'],
    lowImpactAlternative: 'bodyweight_squat',
    contraindicationNotes: ['High-impact plyometric movement; swap to Tempo Bodyweight Squats if knees or ankles feel irritated.'],
  }),
  defineGuide({
    id: 'dumbbell_thrusters',
    canonicalName: 'Dumbbell Thrusters (Squat-to-Press)',
    aliases: ['dumbbell thrusters', 'squat-to-press', 'thrusters'],
    category: 'strength',
    movementPattern: 'squat',
    primaryMuscles: ['Quadriceps', 'Glutes', 'Anterior Deltoids'],
    secondaryMuscles: ['Triceps', 'Core'],
    equipmentRequired: ['DUMBBELLS'],
    difficulty: 'intermediate',
    description: 'Full-body compound thruster combining a front-rack squat seamlessly into an overhead press.',
    instructions: {
      setup: ['Rack two dumbbells at shoulder height with elbows slightly forward and feet shoulder-width apart.'],
      execution: ['Squat to parallel, then drive explosively through your legs and use that upward momentum to press both dumbbells overhead in one fluid motion.'],
      breathing: 'Inhale during the squat and exhale powerfully as you press overhead',
      tempoCue: 'Fluid leg-to-overhead drive',
    },
    commonMistakes: ['Pausing completely after standing before pressing', 'Overarching lower back overhead'],
    coachingCues: ['Legs initiate the press', 'Return dumbbells to shoulders before next squat'],
    easierAlternatives: ['goblet_squat', 'seated_dumbbell_shoulder_press'],
    harderAlternatives: ['barbell_overhead_press'],
    lowImpactAlternative: 'goblet_squat',
  }),
  defineGuide({
    id: 'romanian_deadlift',
    canonicalName: 'Dumbbell / Barbell Romanian Deadlift',
    aliases: ['romanian deadlift', 'dumbbell romanian deadlift', 'trap-bar deadlift', 'hip hinge', 'single-leg rdl'],
    category: 'strength',
    movementPattern: 'hinge',
    primaryMuscles: ['Hamstrings', 'Gluteus Maximus'],
    secondaryMuscles: ['Spinal Erectors', 'Forearms'],
    equipmentRequired: ['DUMBBELLS'],
    equipmentOptional: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Posterior-chain hip hinge strengthening the hamstrings, glutes, and lower-back stability.',
    instructions: {
      setup: ['Stand tall with a slight 15° knee bend, lats engaged, and weights held close against your thighs.'],
      execution: ['Push hips straight backward keeping spine flat until you feel a deep hamstring stretch below knees, then drive hips forward.'],
      breathing: 'Inhale hinging back and exhale squeezing glutes upright',
      tempoCue: '3-1-1 hinge control',
    },
    commonMistakes: ['Squatting down instead of hinging hips back', 'Letting weights drift away from shins', 'Rounding the lumbar spine'],
    coachingCues: ['Close a car door with your hips', 'Shave your legs with the weights'],
    easierAlternatives: ['glute_bridge'],
    harderAlternatives: ['bulgarian_split_squat'],
  }),
  defineGuide({
    id: 'bulgarian_split_squat',
    canonicalName: 'Bulgarian Split Squat / Reverse Lunge',
    aliases: ['bulgarian split squats', 'reverse lunges', 'walking lunges', 'step-ups', 'lunge'],
    category: 'strength',
    movementPattern: 'lunge',
    primaryMuscles: ['Quadriceps', 'Gluteus Maximus'],
    secondaryMuscles: ['Adductors', 'Core'],
    equipmentRequired: ['FLOOR_MAT'],
    equipmentOptional: ['DUMBBELLS', 'ADJUSTABLE_BENCH'],
    difficulty: 'intermediate',
    description: 'Unilateral lower-body lift correcting left-right imbalances while building quads, glutes, and hip stability.',
    instructions: {
      setup: ['Place front foot firmly forward and rest rear toes on the bench (or step back into a lunge) with torso tall.'],
      execution: ['Lower your back knee smoothly toward the floor keeping front knee aligned over toes, then drive through front heel to stand.'],
      breathing: 'Inhale descending and exhale driving through the front leg',
      tempoCue: '2-1-1 controlled balance',
    },
    commonMistakes: ['Front foot too close to bench causing heel lift', 'Pushing primarily off the back foot'],
    coachingCues: ['80% weight on front heel', 'Drop back knee down and slightly back'],
    easierAlternatives: ['bodyweight_squat', 'glute_bridge'],
    harderAlternatives: ['goblet_squat'],
  }),
  defineGuide({
    id: 'glute_bridge',
    canonicalName: 'Glute Bridges / Hip Thrusts',
    aliases: ['glute bridges', 'hip thrusts', 'single-leg glute bridge'],
    category: 'strength',
    movementPattern: 'hinge',
    primaryMuscles: ['Gluteus Maximus'],
    secondaryMuscles: ['Hamstrings', 'Core'],
    equipmentRequired: ['FLOOR_MAT'],
    equipmentOptional: ['ADJUSTABLE_BENCH', 'DUMBBELLS'],
    difficulty: 'beginner',
    description: 'Targeted hip-extension exercise strengthening the glutes while keeping the spine supported.',
    instructions: {
      setup: ['Lie on your back (or rest upper back on bench for hip thrusts) with knees bent and heels flat hip-width apart.'],
      execution: ['Drive through your heels to lift hips until torso and thighs align, squeeze glutes for 2 seconds, then lower slowly.'],
      breathing: 'Exhale driving hips up and inhale lowering',
      tempoCue: '1-2-2 glute squeeze',
    },
    commonMistakes: ['Overarching lower back at top', 'Placing feet too far forward (turning it into hamstring cramp)'],
    coachingCues: ['Tuck ribs down', 'Chin tucked slightly forward'],
    easierAlternatives: ['mobility_flow'],
    harderAlternatives: ['romanian_deadlift'],
  }),
  defineGuide({
    id: 'leg_press',
    canonicalName: 'Leg Press (Moderate Stance)',
    aliases: ['leg press', 'hack squat', 'leg extension'],
    category: 'strength',
    movementPattern: 'squat',
    primaryMuscles: ['Quadriceps', 'Gluteus Maximus'],
    secondaryMuscles: ['Hamstrings'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Machine-guided lower-body press allowing heavy quad and glute loading with full back support.',
    instructions: {
      setup: ['Sit firmly against the backrest, place feet shoulder-width apart mid-sled, and release safety catches.'],
      execution: ['Lower the sled until knees reach ~90° without your lower back peeling off the pad, then press smoothly without locking knees hard.'],
      breathing: 'Inhale lowering sled and exhale pressing up',
      tempoCue: '3-1-1 controlled depth',
    },
    commonMistakes: ['Locking knees forcefully at top', 'Allowing tailbone to curl off seat at bottom'],
    coachingCues: ['Keep tailbone glued to seat', 'Drive through whole foot'],
    easierAlternatives: ['bodyweight_squat'],
    harderAlternatives: ['goblet_squat'],
  }),
  defineGuide({
    id: 'seated_hamstring_leg_curl',
    canonicalName: 'Seated / Lying Hamstring Leg Curl',
    aliases: ['seated hamstring leg curls', 'lying leg curl', 'hamstring curl', 'leg curl'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Hamstrings'],
    secondaryMuscles: ['Gastrocnemius (Calves)'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Machine knee-flexion isolation directly targeting the hamstrings without lower-back load.',
    instructions: {
      setup: ['Align your knee joint directly with the machine pivot axis, lock the lap pad snugly over your thighs, and set the ankle pad just above your heels.'],
      execution: ['Curl your heels smoothly underneath the seat squeezing the hamstrings for 1 second, then resist the weight back up over 3 seconds.'],
      breathing: 'Exhale curling heels down and inhale on the slow return',
      tempoCue: '1-1-3 slow eccentric',
    },
    commonMistakes: ['Lifting hips/glutes off the pad', 'Letting the weight stack slam down on the return'],
    coachingCues: ['Align knee with machine pivot', '3-second return'],
    easierAlternatives: ['glute_bridge'],
    harderAlternatives: ['romanian_deadlift'],
  }),
  defineGuide({
    id: 'standing_calf_raises',
    canonicalName: 'Standing Calf Raises',
    aliases: ['standing calf raises', 'seated calf raises', 'calf raise'],
    category: 'strength',
    movementPattern: 'isolation',
    primaryMuscles: ['Gastrocnemius', 'Soleus'],
    secondaryMuscles: ['Foot Intrinsic Stabilizers'],
    equipmentRequired: ['BARBELL_MACHINES'],
    equipmentOptional: ['DUMBBELLS'],
    difficulty: 'beginner',
    description: 'Dedicated ankle plantarflexion isolation building calf strength, Achilles resilience, and ankle stability.',
    instructions: {
      setup: ['Place the balls of your feet securely on the block edge with heels hanging free and knees straight (soft, not hyperextended).'],
      execution: ['Lower your heels into a deep 2-second stretch at the bottom, then press vertically onto your big toes and pause 1–2 seconds at the peak.'],
      breathing: 'Inhale into the bottom stretch and exhale pressing onto toes',
      tempoCue: '2-2-1-1 pause bottom & top',
    },
    commonMistakes: ['Bouncing rapidly off the Achilles tendon', 'Bending knees to cheat weight up'],
    coachingCues: ['Pause 2 seconds at the bottom stretch', 'Press through the big-toe mound'],
    easierAlternatives: ['standing_calf_raises'],
    harderAlternatives: ['standing_calf_raises'],
  }),

  // ── Core ──────────────────────────────────────────────────────────────────
  defineGuide({
    id: 'core_plank',
    canonicalName: 'Core Plank & Isometric Hold',
    aliases: ['plank', 'forearm plank', 'side plank', 'plank shoulder taps', 'core plank & isometric hold'],
    category: 'core',
    movementPattern: 'core_anti_extension',
    primaryMuscles: ['Transverse Abdominis', 'Rectus Abdominis'],
    secondaryMuscles: ['Obliques', 'Glutes', 'Serratus Anterior'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Prone anti-extension core isometric strengthening deep abdominal bracing and spinal stability.',
    instructions: {
      setup: ['Place forearms parallel under your shoulders, step feet back hip-width, and tuck your pelvis slightly under.'],
      execution: ['Pull elbows imaginarily toward your toes while squeezing glutes and quads to hold a rigid plank line without hip sag.'],
      breathing: 'Take slow nasal breaths while keeping your ribcage braced',
      tempoCue: 'Continuous isometric tension',
    },
    commonMistakes: ['Letting hips sag toward the mat', 'Hiking hips high into a pike', 'Holding breath'],
    coachingCues: ['Ribs down, glutes tight', 'Push floor away through forearms'],
    easierAlternatives: ['dead_bug'],
    harderAlternatives: ['hollow_body_hold'],
  }),
  defineGuide({
    id: 'dead_bug',
    canonicalName: 'Dead Bug & Contralateral Core Control',
    aliases: ['dead bug', 'deadbug', 'bird-dog', 'floor plank & deadbug core hold'],
    category: 'core',
    movementPattern: 'core_anti_rotation',
    primaryMuscles: ['Transverse Abdominis', 'Rectus Abdominis'],
    secondaryMuscles: ['Obliques', 'Hip Flexors'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Supine anti-extension and coordination drill teaching lower-back stability while limbs move.',
    instructions: {
      setup: ['Lie on your back with knees bent 90° over hips, arms pointing straight to the ceiling, and lower back pressed gently into the mat.'],
      execution: ['Slowly extend opposite arm and leg toward the floor without letting your lower back arch off the mat, then return and switch sides.'],
      breathing: 'Exhale steadily as arm and leg extend away',
      tempoCue: '3s extend, 1s pause, 2s return',
    },
    commonMistakes: ['Lower back popping off the floor', 'Moving too quickly without core tension'],
    coachingCues: ['Glue lower back to the mat', 'Move opposite arm and leg smoothly'],
    easierAlternatives: ['mobility_flow'],
    harderAlternatives: ['core_plank', 'hollow_body_hold'],
  }),
  defineGuide({
    id: 'hollow_body_hold',
    canonicalName: 'Hollow Body Hold / Leg Raises',
    aliases: ['hollow body hold', 'hanging leg / knee raises', 'leg raises'],
    category: 'core',
    movementPattern: 'core_anti_extension',
    primaryMuscles: ['Rectus Abdominis', 'Hip Flexors'],
    secondaryMuscles: ['Transverse Abdominis', 'Obliques'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'intermediate',
    description: 'High-tension gymnastic core drill challenging full-length anterior trunk stability.',
    instructions: {
      setup: ['Lie supine, press lower back firmly into the floor, and lift shoulder blades slightly off the mat.'],
      execution: ['Extend legs forward and arms overhead only as low as your lower back stays flat against the floor; hold cleanly.'],
      breathing: 'Short, controlled breaths keeping abs braced',
      tempoCue: 'Isometric hold',
    },
    commonMistakes: ['Lower back lifting off the floor', 'Pulling on the neck'],
    coachingCues: ['Tuck knees higher if back arches', 'Hollow banana shape'],
    easierAlternatives: ['dead_bug', 'core_plank'],
    harderAlternatives: ['hollow_body_hold'],
  }),

  // ── Cardio, Conditioning & Carries ────────────────────────────────────────
  defineGuide({
    id: 'stationary_fitness_bike',
    canonicalName: 'Stationary / Fitness Bike',
    aliases: ['fitness bike', 'stationary bike', 'recumbent bike', 'fitness bike warm-up spin', 'stationary bike interval'],
    category: 'cardio',
    movementPattern: 'cardio',
    primaryMuscles: ['Quadriceps', 'Cardiorespiratory System'],
    secondaryMuscles: ['Hamstrings', 'Calves'],
    equipmentRequired: ['FITNESS_BIKE'],
    difficulty: 'beginner',
    description: 'Low-impact cycling conditioning to build aerobic endurance, Zone-2 fat oxidation, or HIIT power.',
    instructions: {
      setup: ['Adjust seat height so your knee retains a slight 15–20° bend at the bottom of the pedal stroke and keep shoulders relaxed.'],
      execution: ['Pedal smoothly at 70–90 RPM for steady Zone-2 aerobic work, or alternate hard sprint resistance with easy recovery spins.'],
      breathing: 'Nasal conversational pace for Zone 2; controlled deep recovery breaths between intervals',
      tempoCue: '70–90 RPM smooth cadence',
    },
    commonMistakes: ['Seat set too low causing knee pressure', 'Bouncing in the saddle at low resistance'],
    coachingCues: ['Relax grip on handlebars', 'Even push-pull pedal stroke'],
    easierAlternatives: ['brisk_walking'],
    harderAlternatives: ['air_bike'],
  }),
  defineGuide({
    id: 'air_bike',
    canonicalName: 'Air / Assault Bike Intervals',
    aliases: ['air-bike', 'air bike', 'assault bike'],
    category: 'cardio',
    movementPattern: 'cardio',
    primaryMuscles: ['Quadriceps', 'Glutes', 'Shoulders', 'Lats'],
    secondaryMuscles: ['Core', 'Cardiorespiratory System'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'intermediate',
    description: 'Full-body dual-action fan bike combining simultaneous leg pedaling and arm push-pull for high metabolic output.',
    instructions: {
      setup: ['Set seat at hip height so both legs and arms reach comfortably without overextending at the handles.'],
      execution: ['Push and pull the handles rhythmically while driving through the pedals—keep your torso upright rather than hunching over.'],
      breathing: 'Rhythmic power breaths on hard intervals; slow deep recovery breaths during easy spins',
      tempoCue: 'Coordinated arm-leg drive',
    },
    commonMistakes: ['Neglecting arm drive and only pedaling', 'Going 100% all-out on interval 1 and burning out early'],
    coachingCues: ['Push-pull with upper back', 'Pace intervals consistently'],
    easierAlternatives: ['stationary_fitness_bike'],
    harderAlternatives: ['air_bike'],
  }),
  defineGuide({
    id: 'rowing_machine',
    canonicalName: 'Rowing Machine (Ergometer)',
    aliases: ['rowing machine', 'rower', 'concept2'],
    category: 'cardio',
    movementPattern: 'cardio',
    primaryMuscles: ['Quadriceps', 'Latissimus Dorsi', 'Glutes'],
    secondaryMuscles: ['Hamstrings', 'Biceps', 'Core'],
    equipmentRequired: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Full-body low-impact ergometer stroke sequencing legs, hip hinge, and upper-back pull.',
    instructions: {
      setup: ['Strap feet securely across the widest part of your shoes, set damper moderate (3–5), and grab handle with a relaxed overhand grip.'],
      execution: ['Drive in sequence: Legs push back first -> Torso hinges slightly back -> Arms pull handle to lower ribs; reverse (Arms -> Torso -> Legs) on recovery.'],
      breathing: 'Exhale on the leg-and-pull drive; inhale gliding forward on recovery',
      tempoCue: '1:2 drive-to-recovery ratio (22–28 spm)',
    },
    commonMistakes: ['Pulling with arms before legs finish driving', 'Hunching lower back at the catch'],
    coachingCues: ['Legs -> Hips -> Arms', 'Arms -> Hips -> Legs on return'],
    easierAlternatives: ['stationary_fitness_bike'],
    harderAlternatives: ['air_bike'],
  }),
  defineGuide({
    id: 'brisk_walking',
    canonicalName: 'Brisk Walking / Incline Treadmill Walk',
    aliases: ['incline treadmill walk', 'brisk walking', 'outdoor jog', 'treadmill', 'march in place'],
    category: 'cardio',
    movementPattern: 'locomotion',
    primaryMuscles: ['Calves', 'Glutes', 'Cardiorespiratory System'],
    secondaryMuscles: ['Quadriceps', 'Hamstrings'],
    equipmentRequired: [],
    equipmentOptional: ['BARBELL_MACHINES'],
    difficulty: 'beginner',
    description: 'Accessible Zone-2 aerobic locomotion supporting cardiovascular health, fat oxidation, and active recovery.',
    instructions: {
      setup: ['Stand tall with eyes forward, shoulders relaxed, and avoid holding treadmill side rails on incline settings.'],
      execution: ['Maintain a brisk, repeatable stride at conversational effort where you can speak in full sentences.'],
      breathing: 'Steady nasal or conversational breathing throughout',
      tempoCue: 'Consistent Zone-2 pace',
    },
    commonMistakes: ['Holding onto treadmill console and leaning back', 'Overstriding ahead of center of mass'],
    coachingCues: ['Swing arms naturally', 'Talk-test pace'],
    easierAlternatives: ['mobility_flow'],
    harderAlternatives: ['stationary_fitness_bike', 'jumping_jacks'],
  }),
  defineGuide({
    id: 'jumping_jacks',
    canonicalName: 'Jumping Jacks',
    aliases: ['jumping jacks', 'star jumps'],
    category: 'cardio',
    movementPattern: 'cardio',
    primaryMuscles: ['Calves', 'Deltoids', 'Cardiorespiratory System'],
    secondaryMuscles: ['Hip Abductors', 'Core'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Classic bodyweight rhythmic cardio drill warming joints and elevating heart rate.',
    instructions: {
      setup: ['Stand tall with feet together, arms at sides, and core lightly braced.'],
      execution: ['Jump feet wide while sweeping arms overhead, then return crisply; for low-impact, step one foot out at a time (Step Jacks).'],
      breathing: 'Exhale every 2 reps in a relaxed rhythm',
      tempoCue: 'Crisp elastic bounce',
    },
    commonMistakes: ['Landing flat-footed with locked knees', 'Rushing arms halfway overhead'],
    coachingCues: ['Stay light on balls of feet', 'Use Step Jacks for zero impact'],
    easierAlternatives: ['brisk_walking'],
    harderAlternatives: ['mountain_climbers'],
    lowImpactAlternative: 'brisk_walking',
  }),
  defineGuide({
    id: 'mountain_climbers',
    canonicalName: 'Mountain Climbers',
    aliases: ['mountain climbers', 'slow mountain climbers'],
    category: 'cardio',
    movementPattern: 'core_anti_extension',
    primaryMuscles: ['Core', 'Hip Flexors', 'Shoulders'],
    secondaryMuscles: ['Quadriceps', 'Cardiorespiratory System'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'intermediate',
    description: 'High-plank dynamic conditioning drill challenging trunk stability while driving knees rapidly.',
    instructions: {
      setup: ['Set a strong high plank with hands stacked directly under shoulders and hips level with shoulders.'],
      execution: ['Alternate driving knees toward your chest smoothly without letting your hips bounce up and down (or march slowly for low-impact).'],
      breathing: 'Steady rhythmic breaths—never hold your breath',
      tempoCue: 'Controlled knee drive, quiet hips',
    },
    commonMistakes: ['Piking hips high into the air', 'Bouncing lower back excessively'],
    coachingCues: ['Keep shoulders over wrists', 'Slow the march if hips bounce'],
    easierAlternatives: ['core_plank', 'brisk_walking'],
    harderAlternatives: ['squat_jumps'],
    lowImpactAlternative: 'core_plank',
  }),
  defineGuide({
    id: 'farmer_walk',
    canonicalName: 'Farmer Walk Carries',
    aliases: ['farmer walk carries', 'dumbbell farmer carry', 'suitcase carry'],
    category: 'strength',
    movementPattern: 'carry',
    primaryMuscles: ['Forearms (Grip)', 'Upper Trapezius', 'Core'],
    secondaryMuscles: ['Glutes', 'Calves'],
    equipmentRequired: ['DUMBBELLS'],
    difficulty: 'beginner',
    description: 'Loaded walking carry building grip strength, upright posture, and anti-lateral-flexion core stability.',
    instructions: {
      setup: ['Pick up heavy dumbbells with a flat back, stand tall, and pull shoulders down away from ears.'],
      execution: ['Walk with short, controlled steps keeping weights slightly off your thighs and torso completely upright without swaying.'],
      breathing: 'Shallow steady breaths behind a braced midsection',
      tempoCue: 'Crisp upright steps',
    },
    commonMistakes: ['Leaning side-to-side', 'Letting shoulders round forward'],
    coachingCues: ['Walk tall like a string pulls your crown up', 'Crush the handles'],
    easierAlternatives: ['core_plank'],
    harderAlternatives: ['farmer_walk'],
  }),
  defineGuide({
    id: 'mobility_flow',
    canonicalName: 'Mobility Flow & Parasympathetic Recovery',
    aliases: ['mobility', 'stretch', 'recovery', 'breathing', 'active recovery'],
    category: 'mobility',
    movementPattern: 'mobility',
    primaryMuscles: ['Thoracic Spine', 'Hips', 'Shoulders'],
    secondaryMuscles: ['Parasympathetic Nervous System'],
    equipmentRequired: ['FLOOR_MAT'],
    difficulty: 'beginner',
    description: 'Gentle, pain-free joint mobility and breathing sequence to ease stiffness and support recovery.',
    instructions: {
      setup: ['Sit or kneel comfortably on a mat in an unhurried space.'],
      execution: ['Flow slowly through cat-cow spinal waves, hip-flexor openers, and thoracic rotations strictly within pain-free ranges.'],
      breathing: 'Inhale 4 seconds through nose, exhale 6 seconds slowly',
      tempoCue: 'Slow, relaxed cadence',
    },
    commonMistakes: ['Forcing deep stretches into sharp discomfort', 'Rushing through positions'],
    coachingCues: ['Stay pain-free', 'Long slow exhales'],
    easierAlternatives: ['mobility_flow'],
    harderAlternatives: ['brisk_walking'],
  }),
];

const BY_ID = new Map<string, StructuredExerciseGuide>(
  EXERCISE_LIBRARY.map((item) => [item.id, item])
);

const ORDERED_MATCH_PAIRS: Array<{ token: string; guide: StructuredExerciseGuide }> = [];
for (const guide of EXERCISE_LIBRARY) {
  ORDERED_MATCH_PAIRS.push({ token: guide.canonicalName.toLowerCase(), guide });
  for (const alias of guide.aliases) {
    ORDERED_MATCH_PAIRS.push({ token: alias.toLowerCase(), guide });
  }
}
// Longest tokens match first so specific names ("incline dumbbell bicep curl",
// "seated hamstring leg curl", "pike push-ups", "air bike", "rowing machine")
// NEVER get hijacked by shorter generic tokens ("incline dumbbell", "curl", "push-up", "bike").
ORDERED_MATCH_PAIRS.sort((a, b) => b.token.length - a.token.length);

export function getExerciseGuideById(id: string): StructuredExerciseGuide | undefined {
  return BY_ID.get(id);
}

export function resolveExerciseGuide(name: string): StructuredExerciseGuide | undefined {
  const lower = name.toLowerCase().trim();
  if (!lower) return undefined;

  // 1. Exact canonical or alias match
  for (const pair of ORDERED_MATCH_PAIRS) {
    if (pair.token === lower) return pair.guide;
  }

  // 2. Explicit disambiguators for common compound/composite strings
  if (lower.includes('thruster') || lower.includes('squat-to-press')) {
    return BY_ID.get('dumbbell_thrusters');
  }
  if (lower.includes('hamstring') || lower.includes('leg curl')) {
    return BY_ID.get('seated_hamstring_leg_curl');
  }
  if (lower.includes('calf')) {
    return BY_ID.get('standing_calf_raises');
  }
  if (lower.includes('incline') && lower.includes('curl')) {
    return BY_ID.get('incline_dumbbell_bicep_curl');
  }
  if (lower.includes('pike') && (lower.includes('push-up') || lower.includes('pushup'))) {
    return BY_ID.get('pike_push_ups');
  }
  if (lower.includes('deadbug') || lower.includes('dead bug') || lower.includes('bird-dog')) {
    return BY_ID.get('dead_bug');
  }
  if (lower.includes('air-bike') || lower.includes('air bike') || lower.includes('assault bike')) {
    return BY_ID.get('air_bike');
  }
  if (lower.includes('rowing machine') || lower.includes('rower') || lower.includes('ergometer')) {
    return BY_ID.get('rowing_machine');
  }
  if (lower.includes('mountain climber')) {
    return BY_ID.get('mountain_climbers');
  }
  if (lower.includes('jumping jack')) {
    return BY_ID.get('jumping_jacks');
  }

  // 3. Longest substring match from sorted registry
  for (const pair of ORDERED_MATCH_PAIRS) {
    if (lower.includes(pair.token)) return pair.guide;
  }

  // 4. Token overlap fallback
  const words = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2);
  let best: { guide: StructuredExerciseGuide; score: number } | null = null;
  for (const guide of EXERCISE_LIBRARY) {
    const target = `${guide.canonicalName} ${guide.aliases.join(' ')}`.toLowerCase();
    const score = words.reduce((acc, w) => (target.includes(w) ? acc + 1 : acc), 0);
    if (score >= 2 && (!best || score > best.score)) {
      best = { guide, score };
    }
  }
  return best?.guide;
}

export function getExerciseGuide(name: string, fallbackNotes?: string): ExerciseGuide {
  const resolved = resolveExerciseGuide(name);
  if (resolved) {
    return {
      id: resolved.id,
      canonicalName: resolved.canonicalName,
      category: resolved.category,
      movementPattern: resolved.movementPattern,
      primaryMuscles: resolved.primaryMuscles,
      secondaryMuscles: resolved.secondaryMuscles,
      equipmentRequired: resolved.equipmentRequired,
      difficulty: resolved.difficulty,
      description: resolved.description,
      howTo: resolved.howTo,
      commonMistakes: resolved.commonMistakes,
      coachingCues: resolved.coachingCues,
      easierAlternatives: resolved.easierAlternatives,
      harderAlternatives: resolved.harderAlternatives,
      lowImpactAlternative: resolved.lowImpactAlternative,
      contraindicationNotes: resolved.contraindicationNotes,
      reviewed: resolved.reviewed,
    };
  }

  return {
    description: fallbackNotes
      ? `Targeted movement focusing on ${fallbackNotes.toLowerCase()}.`
      : 'Controlled strength and conditioning exercise tailored to your weekly split.',
    howTo: [
      'Set your posture with a braced core and neutral spine before starting the first rep.',
      'Perform the working phase smoothly and lower with a 2–3 second controlled tempo.',
      'Exhale during exertion and rest for the prescribed duration between sets.',
    ],
    reviewed: false,
  };
}
