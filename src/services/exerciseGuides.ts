export interface ExerciseGuide {
  description: string;
  howTo: string[];
}

interface GuideRule {
  keywords: string[];
  guide: ExerciseGuide;
}

const GUIDE_RULES: GuideRule[] = [
  // Chest & Push
  {
    keywords: ['flat dumbbell press', 'floor dumbbell chest press', 'barbell flat bench press'],
    guide: {
      description: 'Primary horizontal chest press targeting the mid-pectorals, anterior deltoids, and triceps.',
      howTo: [
        'Lie flat with shoulder blades pinched down and back, feet planted firmly on the floor.',
        'Lower weights with elbows at a 45° angle from your torso for 2–3 seconds until wrists stack over elbows.',
        'Press up smoothly without bouncing at the bottom or locking elbows hard at the top.',
      ],
    },
  },
  {
    keywords: ['incline dumbbell', 'incline press'],
    guide: {
      description: 'Targets the clavicular (upper) chest fibers and front shoulders with reduced shoulder joint stress.',
      howTo: [
        'Set the bench to a 30° incline and brace your upper back firmly against the pad.',
        'Lower the dumbbells slowly to the sides of your upper chest with elbows angled ~45°.',
        'Drive the weights up and slightly inward while keeping your chest lifted.',
      ],
    },
  },
  {
    keywords: ['cable chest fly', 'hex press'],
    guide: {
      description: 'Chest isolation movement emphasizing continuous pectoral tension and deep stretch.',
      howTo: [
        'Keep a slight, fixed bend in your elbows and chest lifted throughout the rep.',
        'Open your arms wide until you feel a controlled stretch across the chest.',
        'Squeeze your pectorals to bring your hands together in front of your sternum.',
      ],
    },
  },
  {
    keywords: ['push-up', 'pushup', 'pike'],
    guide: {
      description: 'Bodyweight pressing movement building chest, shoulder, triceps, and core bracing strength.',
      howTo: [
        'Place hands slightly wider than shoulder-width (or hips high in an inverted V for pike push-ups).',
        'Brace your glutes and abs so your body forms a straight line from head to heels.',
        'Lower your chest under control with elbows at ~45°, then push the floor away forcefully.',
      ],
    },
  },

  // Shoulders & Arms
  {
    keywords: ['shoulder press', 'overhead press', 'military press'],
    guide: {
      description: 'Vertical pressing compound lift for anterior and lateral deltoids, triceps, and upper-back stability.',
      howTo: [
        'Set torso upright (or bench at 75°), brace your abs, and squeeze glutes to prevent lower-back arching.',
        'Start weights at ear/chin level with forearms vertical.',
        'Press straight overhead until biceps align near your ears, then lower under control.',
      ],
    },
  },
  {
    keywords: ['lateral raise'],
    guide: {
      description: 'Isolates the medial (side) deltoid to build shoulder width and joint stability.',
      howTo: [
        'Stand tall with a slight lean forward and soft bend in the elbows.',
        'Raise arms out to your sides—leading with your elbows—until hands reach shoulder height.',
        'Pause briefly at the top and lower slowly for 2–3 seconds without swinging your torso.',
      ],
    },
  },
  {
    keywords: ['rear delt', 'face pull', 'y-t-w', 'reverse snow angel'],
    guide: {
      description: 'Strengthens the rear deltoids, rhomboids, and rotator cuff for healthy posture and shoulder balance.',
      howTo: [
        'Keep your neck neutral and ribs tucked down to avoid shrugging your traps.',
        'Pull or raise arms outward/backward while squeezing your shoulder blades together.',
        'Hold the peak contraction for 1–2 seconds before returning slowly.',
      ],
    },
  },
  {
    keywords: ['bicep', 'hammer curl', 'curl'],
    guide: {
      description: 'Targeted elbow-flexion exercise building bicep peak, brachialis thickness, and forearm strength.',
      howTo: [
        'Pin your elbows beside your ribs and keep your torso still without swinging.',
        'Curl the weights up while squeezing the biceps (palms up for standard curls, neutral for hammer curls).',
        'Lower slowly over 2–3 seconds to full arm extension.',
      ],
    },
  },
  {
    keywords: ['tricep', 'skull crusher'],
    guide: {
      description: 'Isolates the triceps (especially the long head) for stronger pressing lockouts and arm definition.',
      howTo: [
        'Keep upper arms steady and elbows pointed forward or pinned to your sides.',
        'Bend only at the elbows to stretch the triceps cleanly.',
        'Extend your forearms smoothly until the triceps contract fully at lockout.',
      ],
    },
  },

  // Back & Pull
  {
    keywords: ['chest-supported', 'bent-over', 'barbell bent-over row', 'one-arm', 'single-arm dumbbell row', 'row'],
    guide: {
      description: 'Horizontal pulling movement targeting the lats, mid-back, rhomboids, and biceps.',
      howTo: [
        'Maintain a flat, braced spine (hinged ~45° or chest-supported on an incline bench).',
        'Initiate the pull by driving your elbows back toward your hips, not your hands toward your chest.',
        'Squeeze your shoulder blades together for 1 second, then lower to a full lat stretch.',
      ],
    },
  },
  {
    keywords: ['pulldown', 'pull-up', 'pullup', 'dead hang'],
    guide: {
      description: 'Vertical pulling / decompression movement for lat width, upper-back strength, and grip endurance.',
      howTo: [
        'Grip the bar just outside shoulder width and depress your shoulders away from your ears.',
        'Pull your elbows down toward your ribcage until your chin/chest clears the bar level.',
        'Control the return all the way up to a full overhead stretch.',
      ],
    },
  },
  {
    keywords: ['superman'],
    guide: {
      description: 'Bodyweight posterior-chain exercise strengthening the spinal erectors, glutes, and upper back.',
      howTo: [
        'Lie face-down on a mat with arms extended overhead and legs straight.',
        'Gently lift your chest, arms, and thighs a few inches off the floor while keeping your neck neutral.',
        'Hold for 2 seconds squeezing your glutes and mid-back, then lower smoothly.',
      ],
    },
  },

  // Legs & Glutes
  {
    keywords: ['goblet squat', 'back squat', 'front squat', 'bodyweight squat', 'sumo goblet', 'squat jump', 'squat-to-press'],
    guide: {
      description: 'Foundational lower-body compound movement building quad, glute, and core strength.',
      howTo: [
        'Set feet shoulder-width apart (wider with toes out 30° for sumo), chest proud, and core braced.',
        'Sit hips back and down while tracking knees over your toes until thighs reach parallel or deeper.',
        'Drive evenly through your mid-foot and heels to stand tall without knees caving inward.',
      ],
    },
  },
  {
    keywords: ['romanian deadlift', 'trap-bar deadlift', 'hip hinge'],
    guide: {
      description: 'Posterior-chain hinge strengthening the hamstrings, glutes, and lower-back stability.',
      howTo: [
        'Stand tall with a soft bend in the knees and weights held close to your thighs.',
        'Push your hips straight backward while keeping your spine flat until you feel a deep hamstring stretch.',
        'Drive your hips forward by squeezing your glutes to return upright.',
      ],
    },
  },
  {
    keywords: ['bulgarian split', 'lunge', 'step-up'],
    guide: {
      description: 'Unilateral leg exercise correcting left-right imbalances while building quads, glutes, and balance.',
      howTo: [
        'Keep your torso tall and front foot planted flat with weight over the mid-foot/heel.',
        'Lower your back knee smoothly toward the floor (or step down slowly from the bench).',
        'Push through the front heel to stand up without bouncing off the back foot.',
      ],
    },
  },
  {
    keywords: ['glute bridge', 'hip thrust'],
    guide: {
      description: 'Targeted glute-extension exercise that strengthens hips and protects the lower back.',
      howTo: [
        'Lie on your back with knees bent, feet hip-width apart, and heels close to your glutes.',
        'Drive through your heels to lift your hips until torso and thighs form a straight line.',
        'Squeeze your glutes hard for 2 seconds at the top without overarching your lower back.',
      ],
    },
  },
  {
    keywords: ['leg press', 'leg extension', 'leg curl', 'calf raise'],
    guide: {
      description: 'Controlled lower-body isolation/machine work for targeted quad, hamstring, or calf hypertrophy.',
      howTo: [
        'Adjust seat/stance so joints track smoothly without discomfort or lower-back rounding.',
        'Move through a full range of motion with a 2–3 second controlled lowering phase.',
        'Pause briefly at peak contraction or full stretch on every rep.',
      ],
    },
  },

  // Core
  {
    keywords: ['plank', 'deadbug', 'hollow', 'bird-dog', 'leg / knee raise'],
    guide: {
      description: 'Anti-extension / anti-rotation core stability exercise protecting the spine and tightening the midsection.',
      howTo: [
        'Tuck your ribs down toward your pelvis and lightly squeeze your glutes to keep your lower back neutral.',
        'Breathe steadily through your nose without letting your hips sag or pike up.',
        'Hold tension cleanly for the prescribed seconds or controlled reps.',
      ],
    },
  },

  // Cardio & Conditioning
  {
    keywords: ['fitness bike', 'stationary bike', 'recumbent bike', 'air-bike', 'assault bike', 'rowing machine'],
    guide: {
      description: 'Low-impact cardiovascular conditioning to boost aerobic capacity, fat oxidation, and leg endurance.',
      howTo: [
        'Adjust seat height so your knee has a slight 15–20° bend at the bottom of each pedal stroke.',
        'Keep shoulders relaxed, chest upright, and maintain steady cadence (70–90 RPM for Zone 2; max effort for HIIT).',
        'Breathe rhythmically—conversational nasal pace for Zone 2, or controlled recovery breaths between sprints.',
      ],
    },
  },
  {
    keywords: ['treadmill', 'walking', 'jog', 'march'],
    guide: {
      description: 'Accessible steady-state aerobic movement supporting fat loss, heart health, and active recovery.',
      howTo: [
        'Stand tall with eyes forward, relaxed shoulders, and natural arm swing (avoid gripping rails on incline walks).',
        'Maintain a brisk, repeatable stride at conversational Zone-2 intensity.',
        'Land softly under your center of mass and breathe steadily.',
      ],
    },
  },
  {
    keywords: ['jumping jack', 'jump rope', 'mountain climber', 'shadow boxing', 'kettlebell swing', 'farmer walk', 'sled'],
    guide: {
      description: 'High-energy conditioning drill elevating heart rate, coordination, and full-body calorie burn.',
      howTo: [
        'Keep your core braced and stay light on the balls of your feet to absorb impact smoothly.',
        'Maintain crisp form and steady breathing rather than rushing into sloppy reps.',
        'Use the prescribed rest intervals to bring your heart rate down before the next round.',
      ],
    },
  },

  // Recovery & Mobility
  {
    keywords: ['mobility', 'stretch', 'recovery', 'breathing'],
    guide: {
      description: 'Restorative mobility & parasympathetic recovery session to reduce soreness and improve joint range.',
      howTo: [
        'Move slowly through pain-free ranges of motion (cat-cow, hip flexor openers, thoracic rotations).',
        'Inhale deeply through your nose for 4 seconds and exhale slowly for 6 seconds in each stretch.',
        'Focus on relaxing tight muscles rather than forcing deep positions.',
      ],
    },
  },
];

export function getExerciseGuide(name: string, fallbackNotes?: string): ExerciseGuide {
  const lower = name.toLowerCase();
  for (const rule of GUIDE_RULES) {
    if (
      rule.keywords.some((kw) => {
        if (kw === 'row') return /\brows?\b/.test(lower);
        return lower.includes(kw);
      })
    ) {
      return rule.guide;
    }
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
  };
}
