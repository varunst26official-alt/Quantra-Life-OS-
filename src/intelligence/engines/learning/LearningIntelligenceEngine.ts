import type { LearningBookItem, LearningItem } from '@/types/lifeos';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface LearningIntelligenceReport {
  hasSufficientData: boolean;
  totalItems: number;
  avgProgressPct: number;
  inProgressItems: number;
  booksCount: number;
  recommendations: IntelligenceRecommendation[];
}

export function analyzeLearningIntelligence(params: {
  learningItems: LearningItem[];
  learningBooks: LearningBookItem[];
}): LearningIntelligenceReport {
  const totalItems = params.learningItems.length;
  const hasSufficientData = totalItems >= 1;
  const avgProgressPct =
    totalItems > 0
      ? Math.round(
          params.learningItems.reduce((s, item) => s + (item.progressPercent || 0), 0) / totalItems
        )
      : 0;
  const inProgressItems = params.learningItems.filter(
    (item) => (item.progressPercent || 0) > 0 && (item.progressPercent || 0) < 100
  ).length;

  const recommendations: IntelligenceRecommendation[] = [];
  const stalled = params.learningItems.find(
    (item) => (item.progressPercent || 0) > 0 && (item.progressPercent || 0) < 100
  );
  if (stalled) {
    const rec = RecommendationManager.upsert({
      id: `rec_learn_resume_${stalled.id}`,
      dedupKey: `learn_resume_${stalled.id}`,
      domain: 'learning',
      title: `Continue "${stalled.title}" (${stalled.progressPercent}%)`,
      reason: 'Short spaced-repetition review sessions prevent forgetting active study topics.',
      evidence: [`Current progress: ${stalled.progressPercent}%`, `Status: ${stalled.status}`],
      confidence: 0.8,
      actionLabel: 'Open Learning',
      targetSection: 'learning',
    });
    if (rec) recommendations.push(rec);
  }

  return {
    hasSufficientData,
    totalItems,
    avgProgressPct,
    inProgressItems,
    booksCount: params.learningBooks.length,
    recommendations,
  };
}
