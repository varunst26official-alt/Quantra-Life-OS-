import { IntelligenceDomain } from '../events/EventDefinitions';
import { AppEventBus } from '../events/AppEventBus';
import { AdaptiveProfileService } from './AdaptiveProfileService';

export interface RecommendationFeedbackRecord {
  id: string;
  recommendationId: string;
  domain: IntelligenceDomain;
  feedback: 'accepted' | 'rejected' | 'modified';
  note?: string;
  recordedAt: string;
}

const MAX_FEEDBACK_RECORDS = 300;

class FeedbackLearningServiceImpl {
  private records: RecommendationFeedbackRecord[] = [];
  private recordedRecommendationIds = new Set<string>();

  recordFeedback(params: {
    recommendationId: string;
    domain: IntelligenceDomain;
    feedback: 'accepted' | 'rejected' | 'modified';
    note?: string;
  }): RecommendationFeedbackRecord {
    const now = new Date().toISOString();
    const record: RecommendationFeedbackRecord = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      recommendationId: params.recommendationId,
      domain: params.domain,
      feedback: params.feedback,
      note: params.note,
      recordedAt: now,
    };

    // Prevent double-updating adaptive parameters for the exact same recommendation
    const alreadyCounted = this.recordedRecommendationIds.has(params.recommendationId);
    this.recordedRecommendationIds.add(params.recommendationId);

    this.records.push(record);
    if (this.records.length > MAX_FEEDBACK_RECORDS) {
      this.records.shift();
    }

    if (!alreadyCounted && AdaptiveProfileService.isEnabled()) {
      const score = params.feedback === 'accepted' ? 1 : params.feedback === 'modified' ? 0.5 : 0;
      AdaptiveProfileService.updateNumericBaseline(
        `${params.domain}_acceptance_rate`,
        score,
        0.2,
        'verified_feedback'
      );
    }

    AppEventBus.publish({
      type: 'RECOMMENDATION_FEEDBACK',
      eventId: `evt_${record.id}`,
      schemaVersion: 1,
      occurredAt: now,
      idempotencyKey: `fb_${params.recommendationId}_${params.feedback}`,
      payload: {
        recommendationId: params.recommendationId,
        domain: params.domain,
        feedback: params.feedback,
        note: params.note,
      },
    });

    return record;
  }

  getHistory(domain?: IntelligenceDomain): RecommendationFeedbackRecord[] {
    return domain ? this.records.filter((r) => r.domain === domain) : [...this.records];
  }

  exportState(): RecommendationFeedbackRecord[] {
    return [...this.records];
  }

  hydrateState(saved?: RecommendationFeedbackRecord[]): void {
    this.records = Array.isArray(saved) ? saved.slice(-MAX_FEEDBACK_RECORDS) : [];
    this.recordedRecommendationIds = new Set(this.records.map((r) => r.recommendationId));
  }

  clear(): void {
    this.records = [];
    this.recordedRecommendationIds.clear();
  }
}

export const FeedbackLearningService = new FeedbackLearningServiceImpl();
