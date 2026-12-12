import type { WorkoutSession, WellnessState } from '@/types/lifeos';
import type { WorkoutFeedback } from '@/services/workoutCoachEngine';
import { AdaptiveProfileService } from '../../adaptive/AdaptiveProfileService';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface FitnessIntelligenceReport {
  hasSufficientData: boolean;
  totalSessions: number;
  avgDurationMin: number;
  lastFeedbackEffort: WorkoutFeedback['effort'] | null;
  painFlagged: boolean;
  progressionStatus: 'learning' | 'progress_ready' | 'hold_steady' | 'deload_recommended';
  recommendations: IntelligenceRecommendation[];
}

export function analyzeFitnessIntelligence(params: {
  workoutSessions: WorkoutSession[];
  wellness: WellnessState;
  lastWorkoutFeedback?: WorkoutFeedback | null;
}): FitnessIntelligenceReport {
  const totalSessions = params.workoutSessions.length;
  const hasSufficientData = totalSessions >= 2;
  const avgDurationMin =
    totalSessions > 0
      ? Math.round(
          params.workoutSessions.reduce((s, w) => s + (w.durationMinutes || 0), 0) / totalSessions
        )
      : 0;

  if (hasSufficientData && AdaptiveProfileService.isEnabled()) {
    AdaptiveProfileService.updateNumericBaseline('fitness_avg_duration_min', avgDurationMin);
  }

  const effort = params.lastWorkoutFeedback?.effort ?? null;
  const painFlagged = Boolean(params.lastWorkoutFeedback?.painFlag);
  let progressionStatus: FitnessIntelligenceReport['progressionStatus'] = 'learning';
  const recommendations: IntelligenceRecommendation[] = [];

  if (painFlagged) {
    progressionStatus = 'deload_recommended';
    const rec = RecommendationManager.upsert({
      id: 'rec_fit_pain_deload',
      dedupKey: 'fit_pain_safety',
      domain: 'fitness',
      title: 'Conservative recovery recommended',
      reason: 'Your last workout feedback reported pain or discomfort. Volume should be reduced and painful movements avoided.',
      evidence: [
        'Reported painFlag: true',
        'Safety rule: never progress load when pain is reported; consult a qualified professional if pain persists.',
      ],
      confidence: 0.95,
      actionLabel: 'Adapt Workout',
      targetSection: 'wellness',
    });
    if (rec) recommendations.push(rec);
  } else if (!hasSufficientData) {
    progressionStatus = 'learning';
  } else if (effort === 'easy') {
    progressionStatus = 'progress_ready';
    const rec = RecommendationManager.upsert({
      id: 'rec_fit_progress_ready',
      dedupKey: 'fit_progress_ready',
      domain: 'fitness',
      title: 'Ready for gradual workout progression',
      reason: `You completed ${totalSessions} sessions (avg ${avgDurationMin} min) and rated recent effort as easy.`,
      evidence: [`Completed sessions: ${totalSessions}`, `Average duration: ${avgDurationMin} min`, 'Last effort: easy'],
      confidence: 0.85,
      actionLabel: 'View Workout Plan',
      targetSection: 'wellness',
    });
    if (rec) recommendations.push(rec);
  } else if (effort === 'too_hard') {
    progressionStatus = 'hold_steady';
  } else {
    progressionStatus = 'progress_ready';
  }

  return {
    hasSufficientData,
    totalSessions,
    avgDurationMin,
    lastFeedbackEffort: effort,
    painFlagged,
    progressionStatus,
    recommendations,
  };
}
