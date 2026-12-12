import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, X } from 'lucide-react';
import { useModalDismiss } from '@/hooks/useModalDismiss';

export type ExercisePoseKey =
  | 'bench_press'
  | 'shoulder_press'
  | 'lateral_raise'
  | 'face_pull'
  | 'row'
  | 'pulldown'
  | 'squat'
  | 'leg_press'
  | 'calf_raise'
  | 'glute_bridge'
  | 'split_squat'
  | 'rdl'
  | 'farmer_carry'
  | 'curl'
  | 'tricep'
  | 'pushup'
  | 'plank'
  | 'bike'
  | 'walk_run'
  | 'hiit_floor'
  | 'mountain_climber'
  | 'rowing'
  | 'swimming'
  | 'boxing';

export function resolveExercisePoseKey(exerciseName: string): ExercisePoseKey {
  const n = exerciseName.toLowerCase();
  if (n.includes('rowing')) return 'rowing';
  if (n.includes('bike') || n.includes('cycling')) return 'bike';
  if (n.includes('swim')) return 'swimming';
  if (n.includes('box')) return 'boxing';
  if (n.includes('mountain climber')) return 'mountain_climber';
  if (n.includes('jumping jack') || n.includes('jump rope') || n.includes('hiit') || n.includes('sprint') || n.includes('sled')) return 'hiit_floor';
  if (n.includes('farmer') || n.includes('carry') || n.includes('carries')) return 'farmer_carry';
  if (n.includes('bulgarian') || n.includes('lunge') || n.includes('step-up') || n.includes('step up')) return 'split_squat';
  if (n.includes('walk') || n.includes('treadmill') || n.includes('run') || n.includes('jog') || n.includes('stair') || n.includes('elliptical') || n.includes('march')) return 'walk_run';
  if (n.includes('bridge') || n.includes('hip thrust')) return 'glute_bridge';
  if (n.includes('leg press') || n.includes('leg extension')) return 'leg_press';
  if (n.includes('calf')) return 'calf_raise';
  if (n.includes('mobility') || n.includes('stretch')) return 'plank';
  if (n.includes('leg curl') || n.includes('hamstring') || n.includes('rdl') || n.includes('romanian') || n.includes('deadlift') || n.includes('swing')) return 'rdl';
  if (n.includes('squat') || n.includes('thruster')) return 'squat';
  if (n.includes('tricep') || n.includes('skull') || n.includes('pushdown')) return 'tricep';
  if (n.includes('curl')) return 'curl';
  if (n.includes('face pull') || n.includes('rear delt') || n.includes('y-t-w') || n.includes('snow angel')) return 'face_pull';
  if (n.includes('superman') || /\brows?\b/.test(n)) return 'row';
  if (n.includes('lateral raise')) return 'lateral_raise';
  if (n.includes('pulldown') || n.includes('pull-up') || n.includes('pullup') || n.includes('dead hang')) return 'pulldown';
  if (n.includes('shoulder press') || n.includes('overhead') || n.includes('military press')) return 'shoulder_press';
  if (n.includes('push-up') || n.includes('pushup')) return 'pushup';
  if (n.includes('bench press') || n.includes('chest press') || n.includes('hex press') || n.includes('fly') || n.includes('dumbbell press')) return 'bench_press';
  if (n.includes('plank') || n.includes('core') || n.includes('deadbug') || n.includes('hollow') || n.includes('bird-dog') || n.includes('leg / knee raise')) return 'plank';
  return 'bench_press';
}

const POSE_LABELS: Record<ExercisePoseKey, { title: string; cue: string; bg: string }> = {
  bench_press: { title: 'Bench Press Form', cue: 'Retract shoulder blades, lower 3s to chest, press evenly.', bg: 'from-rose-50 to-amber-50' },
  shoulder_press: { title: 'Overhead Press Form', cue: 'Brace core, keep ribs down, press vertically overhead.', bg: 'from-indigo-50 to-sky-50' },
  lateral_raise: { title: 'Lateral Raise Form', cue: 'Soft elbow bend, raise dumbbells to shoulder height.', bg: 'from-amber-50 to-orange-50' },
  face_pull: { title: 'Face Pull & External Rotation', cue: 'Pull rope toward forehead, thumbs back, squeeze rear delts.', bg: 'from-rose-50 to-amber-50' },
  row: { title: 'Dumbbell Row Form', cue: 'Neutral spine, drive elbows back toward hip pocket.', bg: 'from-emerald-50 to-teal-50' },
  pulldown: { title: 'Vertical Pull Form', cue: 'Depress shoulders first, pull to upper chest.', bg: 'from-teal-50 to-cyan-50' },
  squat: { title: 'Squat Form', cue: 'Chest proud, knees track over toes, sit hips deep.', bg: 'from-rose-50 to-pink-50' },
  leg_press: { title: 'Leg Press Form', cue: 'Keep lower back flat on pad, press through heels without locking knees.', bg: 'from-rose-50 to-amber-50' },
  calf_raise: { title: 'Standing Calf Raise Form', cue: 'Full stretch at bottom, pause 1s on peak tiptoe contraction.', bg: 'from-amber-50 to-emerald-50' },
  glute_bridge: { title: 'Glute Bridge / Hip Thrust', cue: 'Drive through heels, squeeze glutes at top without arching lower back.', bg: 'from-rose-50 to-purple-50' },
  split_squat: { title: 'Split Squat / Lunge Form', cue: 'Upright torso, lower back knee softly, drive front heel.', bg: 'from-violet-50 to-purple-50' },
  rdl: { title: 'Hip Hinge (RDL) Form', cue: 'Soft knees, push hips back, keep weights close to shins.', bg: 'from-amber-50 to-yellow-50' },
  farmer_carry: { title: 'Farmer Walk Carry Form', cue: 'Tall posture, shoulders packed down, brace core as you walk.', bg: 'from-emerald-50 to-teal-50' },
  curl: { title: 'Bicep Curl Form', cue: 'Pin elbows to sides, curl smoothly without swinging.', bg: 'from-sky-50 to-blue-50' },
  tricep: { title: 'Tricep Extension Form', cue: 'Lock upper arms in place, extend forearms fully.', bg: 'from-indigo-50 to-blue-50' },
  pushup: { title: 'Push-Up Form', cue: 'Straight plank line, elbows at 45°, full chest range.', bg: 'from-rose-50 to-orange-50' },
  plank: { title: 'Core & Mat Form', cue: 'Tight glutes and abs, neutral neck, steady breathing.', bg: 'from-emerald-50 to-sky-50' },
  mountain_climber: { title: 'Mountain Climbers Form', cue: 'Plank shoulders stacked over wrists, drive knees swiftly toward chest.', bg: 'from-orange-50 to-rose-50' },
  bike: { title: 'Fitness Bike Posture', cue: 'Relaxed shoulders, smooth 75–90 RPM pedal stroke.', bg: 'from-sky-50 to-indigo-50' },
  walk_run: { title: 'Stride & Pace Form', cue: 'Tall posture, rhythmic arm swing, midfoot landing.', bg: 'from-amber-50 to-emerald-50' },
  hiit_floor: { title: 'Floor Cardio Form', cue: 'Light balls-of-feet landing, tight core, steady rhythm.', bg: 'from-orange-50 to-rose-50' },
  rowing: { title: 'Rowing Stroke Form', cue: 'Drive with legs first, then lean back and pull handle.', bg: 'from-cyan-50 to-blue-50' },
  swimming: { title: 'Freestyle Stroke Form', cue: 'Long bodyline, high elbow catch, steady kick.', bg: 'from-sky-50 to-cyan-50' },
  boxing: { title: 'Shadow Boxing Stance', cue: 'Hands high by chin, rotate hips with each punch.', bg: 'from-rose-50 to-slate-100' },
};

const PoseSvg: React.FC<{ pose: ExercisePoseKey; className?: string }> = ({ pose, className = 'w-14 h-14' }) => {
  const navy = '#17365d';
  const rose = '#d45b73';
  const gold = '#a47b3c';
  const slate = '#64748b';

  switch (pose) {
    case 'bench_press':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Adjustable Bench */}
          <line x1="16" y1="54" x2="64" y2="54" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          <line x1="24" y1="54" x2="22" y2="66" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="54" x2="58" y2="66" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          {/* Lifter */}
          <circle cx="23" cy="46" r="5" fill={navy} />
          <line x1="28" y1="48" x2="52" y2="48" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="52" y1="48" x2="62" y2="64" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Arms pressing dumbbells */}
          <line x1="36" y1="46" x2="36" y2="25" stroke={rose} strokeWidth="4" strokeLinecap="round" />
          <rect x="29" y="21" width="14" height="5" rx="2" fill={gold} />
          {/* Motion arrows */}
          <path d="M48 34 L48 20 M45 23 L48 19 L51 23" stroke={rose} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'shoulder_press':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Bench backrest */}
          <line x1="32" y1="36" x2="32" y2="60" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          <line x1="32" y1="60" x2="52" y2="60" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          {/* Lifter */}
          <circle cx="40" cy="30" r="5" fill={navy} />
          <line x1="40" y1="35" x2="40" y2="56" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="40" y1="56" x2="56" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Arms overhead */}
          <path d="M35 38 L27 28 L27 16" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M45 38 L53 28 L53 16" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="22" y="13" width="10" height="4" rx="1.5" fill={gold} />
          <rect x="48" y="13" width="10" height="4" rx="1.5" fill={gold} />
          <path d="M40 22 L40 10 M37 13 L40 9 L43 13" stroke={rose} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'lateral_raise':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="40" cy="18" r="5.5" fill={navy} />
          <line x1="40" y1="24" x2="40" y2="46" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="37" y1="46" x2="33" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="43" y1="46" x2="47" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="38" y1="28" x2="15" y2="28" stroke={rose} strokeWidth="3.8" strokeLinecap="round" />
          <line x1="42" y1="28" x2="65" y2="28" stroke={rose} strokeWidth="3.8" strokeLinecap="round" />
          <rect x="10" y="25" width="7" height="6" rx="1.5" fill={gold} />
          <rect x="63" y="25" width="7" height="6" rx="1.5" fill={gold} />
          <path d="M18 42 Q14 35 16 32" stroke={rose} strokeWidth="2" strokeLinecap="round" />
          <path d="M62 42 Q66 35 64 32" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'face_pull':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Cable column & rope anchor */}
          <line x1="12" y1="14" x2="12" y2="68" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          <circle cx="14" cy="24" r="2.5" fill={gold} />
          <line x1="16" y1="24" x2="36" y2="26" stroke={gold} strokeWidth="2.5" strokeDasharray="3 2" />
          {/* Standing lifter pulling toward face */}
          <circle cx="50" cy="22" r="5" fill={navy} />
          <line x1="50" y1="27" x2="52" y2="48" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="50" y1="48" x2="45" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="54" y1="48" x2="60" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* High elbows + external rotation */}
          <path d="M48 31 L36 26 L42 18" stroke={rose} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32 32 L42 32 M39 29 L43 32 L39 35" stroke={rose} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'row':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Incline bench support */}
          <line x1="22" y1="62" x2="54" y2="40" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          <line x1="46" y1="46" x2="50" y2="66" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          {/* Lifter chest supported */}
          <circle cx="52" cy="28" r="5" fill={navy} />
          <line x1="48" y1="33" x2="28" y2="49" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="28" y1="49" x2="18" y2="66" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Pulling arm */}
          <path d="M44 38 L36 52 L44 58" stroke={rose} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="38" y="57" width="12" height="5" rx="2" fill={gold} />
          <path d="M56 54 L56 42 M53 45 L56 41 L59 45" stroke={rose} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'pulldown':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <line x1="18" y1="16" x2="62" y2="16" stroke={gold} strokeWidth="4" strokeLinecap="round" />
          <line x1="40" y1="8" x2="40" y2="16" stroke={slate} strokeWidth="2.5" />
          <circle cx="40" cy="30" r="5" fill={navy} />
          <line x1="40" y1="36" x2="40" y2="56" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="40" y1="56" x2="54" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M36 38 L24 26 L22 17" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M44 38 L56 26 L58 17" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 20 L40 28 M37 25 L40 29 L43 25" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'squat':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="44" cy="22" r="5.5" fill={navy} />
          {/* Torso */}
          <line x1="43" y1="28" x2="32" y2="46" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          {/* Thighs & Shins */}
          <line x1="32" y1="46" x2="49" y2="48" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="49" y1="48" x2="44" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Arms holding goblet dumbbell */}
          <line x1="42" y1="30" x2="52" y2="34" stroke={rose} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="50" y="30" width="7" height="10" rx="2" fill={gold} />
          {/* Up/Down arrow */}
          <path d="M18 32 L18 52 M15 49 L18 53 L21 49" stroke={rose} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'split_squat':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Bench behind */}
          <rect x="10" y="48" width="18" height="6" rx="2" fill={slate} />
          <line x1="14" y1="54" x2="14" y2="68" stroke={slate} strokeWidth="3" />
          <circle cx="46" cy="20" r="5" fill={navy} />
          <line x1="46" y1="26" x2="44" y2="44" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          {/* Front leg 90 deg */}
          <line x1="44" y1="44" x2="60" y2="46" stroke={navy} strokeWidth="5" strokeLinecap="round" />
          <line x1="60" y1="46" x2="60" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Back leg on bench */}
          <line x1="44" y1="44" x2="34" y2="58" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="34" y1="58" x2="22" y2="49" stroke={navy} strokeWidth="4" strokeLinecap="round" />
          {/* Dumbbell */}
          <line x1="46" y1="29" x2="48" y2="46" stroke={rose} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="44" y="45" width="9" height="5" rx="1.5" fill={gold} />
        </svg>
      );
    case 'rdl':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="56" cy="30" r="5" fill={navy} />
          {/* Hinged torso */}
          <line x1="52" y1="34" x2="28" y2="40" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          {/* Soft knee legs */}
          <line x1="28" y1="40" x2="32" y2="54" stroke={navy} strokeWidth="5" strokeLinecap="round" />
          <line x1="32" y1="54" x2="30" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Arms hanging down with DB */}
          <line x1="47" y1="36" x2="45" y2="56" stroke={rose} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="39" y="55" width="12" height="5" rx="2" fill={gold} />
          <path d="M22 36 L14 36 M17 33 L13 36 L17 39" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'curl':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="38" cy="18" r="5.5" fill={navy} />
          <line x1="38" y1="24" x2="38" y2="46" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="36" y1="46" x2="34" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="40" y1="46" x2="44" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          {/* Curling arm */}
          <path d="M38 28 L38 42 L52 34" stroke={rose} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="49" y="29" width="9" height="5" rx="1.5" fill={gold} />
          <path d="M58 46 Q62 38 56 32" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'tricep':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="36" cy="18" r="5.5" fill={navy} />
          <line x1="36" y1="24" x2="36" y2="46" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="36" y1="46" x2="36" y2="68" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M36 28 L42 38 L52 48" stroke={rose} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="49" y="46" width="8" height="5" rx="1.5" fill={gold} />
          <path d="M56 36 L56 46 M53 43 L56 47 L59 43" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'pushup':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <line x1="10" y1="62" x2="70" y2="62" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          <circle cx="58" cy="36" r="5" fill={navy} />
          <line x1="54" y1="40" x2="18" y2="58" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="52" y1="42" x2="54" y2="60" stroke={rose} strokeWidth="4" strokeLinecap="round" />
          <path d="M66 40 L66 52 M63 49 L66 53 L69 49" stroke={rose} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'plank':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <line x1="10" y1="60" x2="70" y2="60" stroke={gold} strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="42" r="5" fill={navy} />
          <line x1="55" y1="45" x2="18" y2="54" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M54 46 L54 57 L61 57" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bike':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          {/* Stationary bike frame & flywheel */}
          <circle cx="54" cy="54" r="11" stroke={slate} strokeWidth="3.5" />
          <circle cx="54" cy="54" r="3" fill={gold} />
          <line x1="18" y1="65" x2="64" y2="65" stroke={slate} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="28" y1="65" x2="32" y2="44" stroke={slate} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="54" y1="54" x2="48" y2="30" stroke={slate} strokeWidth="3.5" strokeLinecap="round" />
          {/* Rider */}
          <circle cx="40" cy="20" r="5" fill={navy} />
          <line x1="39" y1="25" x2="32" y2="41" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="39" y1="27" x2="48" y2="31" stroke={rose} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M32 41 L42 49 L38 58" stroke={navy} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'walk_run':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <line x1="12" y1="66" x2="68" y2="62" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          <circle cx="44" cy="18" r="5.5" fill={navy} />
          <line x1="43" y1="24" x2="38" y2="44" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M38 44 L52 52 L56 62" stroke={navy} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M38 44 L28 54 L22 64" stroke={navy} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M42 27 L52 34 L56 28" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 27 L30 34 L26 40" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'hiit_floor':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="40" cy="17" r="5.5" fill={navy} />
          <line x1="40" y1="23" x2="40" y2="44" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="40" y1="44" x2="24" y2="65" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="40" y1="44" x2="56" y2="65" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="38" y1="26" x2="20" y2="14" stroke={rose} strokeWidth="3.8" strokeLinecap="round" />
          <line x1="42" y1="26" x2="60" y2="14" stroke={rose} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M16 32 L12 24 M64 32 L68 24" stroke={gold} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'rowing':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <line x1="12" y1="60" x2="68" y2="60" stroke={slate} strokeWidth="4" strokeLinecap="round" />
          <circle cx="32" cy="28" r="5" fill={navy} />
          <line x1="34" y1="33" x2="42" y2="52" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M42 52 L54 46 L62 56" stroke={navy} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="35" y1="36" x2="52" y2="40" stroke={rose} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="52" y1="40" x2="64" y2="40" stroke={gold} strokeWidth="2.5" strokeDasharray="3 2" />
        </svg>
      );
    case 'swimming':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M10 52 Q20 46 30 52 T50 52 T70 52" stroke="#0284c7" strokeWidth="3" strokeLinecap="round" />
          <circle cx="56" cy="36" r="5" fill={navy} />
          <line x1="50" y1="39" x2="22" y2="44" stroke={navy} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M46 38 L58 24 L68 30" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'boxing':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="38" cy="18" r="5.5" fill={navy} />
          <line x1="38" y1="24" x2="36" y2="46" stroke={navy} strokeWidth="6" strokeLinecap="round" />
          <line x1="36" y1="46" x2="26" y2="66" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="36" y1="46" x2="48" y2="66" stroke={navy} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="40" y1="28" x2="64" y2="26" stroke={rose} strokeWidth="4" strokeLinecap="round" />
          <circle cx="65" cy="26" r="4" fill={gold} />
          <path d="M35 28 L44 30 L42 22" stroke={rose} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

interface ExerciseDemoVisualProps {
  exerciseName: string;
  size?: 'sm' | 'md' | 'lg';
  cues?: string[];
  allowZoom?: boolean;
}

const REALISTIC_EXERCISE_IMAGES: Partial<Record<ExercisePoseKey, string>> = {
  bench_press: '/exercises/bench_press.jpg',
  shoulder_press: '/exercises/shoulder_press.jpg',
  lateral_raise: '/exercises/lateral_raise.jpg',
  face_pull: '/exercises/face_pull.jpg',
  row: '/exercises/row.jpg',
  pulldown: '/exercises/pulldown.jpg',
  squat: '/exercises/squat.jpg',
  leg_press: '/exercises/leg_press.jpg',
  calf_raise: '/exercises/calf_raise.jpg',
  glute_bridge: '/exercises/glute_bridge.jpg',
  split_squat: '/exercises/split_squat.jpg',
  rdl: '/exercises/rdl.jpg',
  farmer_carry: '/exercises/farmer_carry.jpg',
  curl: '/exercises/curl.jpg',
  tricep: '/exercises/tricep.jpg',
  pushup: '/exercises/pushup.jpg',
  plank: '/exercises/plank.jpg',
  bike: '/exercises/bike.jpg',
  walk_run: '/exercises/walk_run.jpg',
  hiit_floor: '/exercises/hiit_floor.jpg',
  mountain_climber: '/exercises/mountain_climber.jpg',
  rowing: '/exercises/rowing.jpg',
  swimming: '/exercises/swimming.jpg',
  boxing: '/exercises/boxing.jpg',
};

export const ExerciseDemoVisual: React.FC<ExerciseDemoVisualProps> = ({
  exerciseName,
  size = 'md',
  cues,
  allowZoom = true,
}) => {
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useModalDismiss(
    allowZoom && isZoomOpen,
    () => setIsZoomOpen(false),
    'exercise-form-guide'
  );
  const pose = resolveExercisePoseKey(exerciseName);
  const meta = POSE_LABELS[pose];
  const realisticImg = !imgFailed ? REALISTIC_EXERCISE_IMAGES[pose] : undefined;

  const boxSize =
    size === 'sm' ? 'w-14 h-10 rounded-xl' : size === 'lg' ? 'w-24 h-16 rounded-2xl' : 'w-16 h-11 rounded-xl';
  const svgSize = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          if (!allowZoom) return;
          e.stopPropagation();
          setIsZoomOpen(true);
        }}
        title={allowZoom ? `View form guide: ${exerciseName}` : meta.title}
        className={`relative shrink-0 ${boxSize} ${
          realisticImg ? 'bg-white' : `bg-gradient-to-br ${meta.bg}`
        } border border-[#e4e9f1] flex items-center justify-center overflow-hidden group ${
          allowZoom ? 'cursor-pointer hover:border-[#d45b73] transition-all' : 'cursor-default'
        }`}
      >
        {realisticImg ? (
          <img
            src={realisticImg}
            alt={exerciseName}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain p-0.5"
          />
        ) : (
          <PoseSvg pose={pose} className={svgSize} />
        )}
        {allowZoom && (
          <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-white/95 text-[#17365d] flex items-center justify-center shadow-2xs opacity-85 group-hover:opacity-100">
            <Eye className="w-2.5 h-2.5" />
          </span>
        )}
      </button>

      {allowZoom &&
        isZoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsZoomOpen(false)}
            className="fixed inset-0 z-[10050] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl border border-[#e4e9f1] shadow-2xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#17365d] text-white flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    {meta.title}
                  </div>
                  <h4 className="text-sm font-extrabold text-white">{exerciseName}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsZoomOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {realisticImg ? (
                <div className="bg-white p-3 border-b border-[#e4e9f1]">
                  <img
                    src={realisticImg}
                    alt={`${exerciseName} form guide`}
                    onError={() => setImgFailed(true)}
                    className="w-full h-52 object-contain rounded-2xl bg-white"
                  />
                  <div className="mt-2 flex items-center justify-around text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100">1. Start Position</span>
                    <span className="text-rose-600">→ Target Muscles</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700">2. Peak / Finish</span>
                  </div>
                </div>
              ) : (
                <div className={`p-6 bg-gradient-to-br ${meta.bg} flex items-center justify-center`}>
                  <PoseSvg pose={pose} className="w-40 h-40" />
                </div>
              )}

              <div className="p-4 space-y-2 text-xs">
                <div className="font-extrabold text-[#243047]">Key Form Cues:</div>
                <p className="text-slate-600 font-medium">{meta.cue}</p>
                {cues && cues.length > 0 && (
                  <ul className="list-disc list-inside text-slate-600 space-y-0.5 pt-1">
                    {cues.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
