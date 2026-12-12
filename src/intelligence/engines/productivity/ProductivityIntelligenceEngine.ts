import type { FocusSessionItem, TaskItem } from '@/types/lifeos';
import { AdaptiveProfileService } from '../../adaptive/AdaptiveProfileService';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface ProductivityIntelligenceReport {
  hasSufficientData: boolean;
  totalTasks: number;
  completedTasks: number;
  pendingHighPriority: number;
  completionRatePct: number;
  avgFocusMinutes: number;
  recommendations: IntelligenceRecommendation[];
}

export function analyzeProductivityIntelligence(params: {
  tasks: TaskItem[];
  focusSessions: FocusSessionItem[];
}): ProductivityIntelligenceReport {
  const totalTasks = params.tasks.length;
  const completedTasks = params.tasks.filter((t) => t.status === 'COMPLETED').length;
  const pendingHighPriority = params.tasks.filter(
    (t) => t.status !== 'COMPLETED' && t.priority === 'HIGH'
  ).length;
  const completionRatePct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const avgFocusMinutes =
    params.focusSessions.length > 0
      ? Math.round(
          params.focusSessions.reduce((s, f) => s + f.durationMinutes, 0) /
            params.focusSessions.length
        )
      : 0;

  const hasSufficientData = totalTasks >= 3;
  if (hasSufficientData && AdaptiveProfileService.isEnabled()) {
    AdaptiveProfileService.updateNumericBaseline('productivity_completion_rate', completionRatePct);
  }

  const recommendations: IntelligenceRecommendation[] = [];
  if (pendingHighPriority >= 3) {
    const rec = RecommendationManager.upsert({
      id: 'rec_prod_high_priority_load',
      dedupKey: 'prod_high_priority_overload',
      domain: 'productivity',
      title: `${pendingHighPriority} high-priority tasks pending`,
      reason: 'Focusing on the top 1–2 high-priority items first improves daily completion.',
      evidence: params.tasks
        .filter((t) => t.status !== 'COMPLETED' && t.priority === 'HIGH')
        .slice(0, 3)
        .map((t) => t.title),
      confidence: 0.86,
      actionLabel: 'Open Tasks',
      targetSection: 'productivity',
    });
    if (rec) recommendations.push(rec);
  }

  return {
    hasSufficientData,
    totalTasks,
    completedTasks,
    pendingHighPriority,
    completionRatePct,
    avgFocusMinutes,
    recommendations,
  };
}
