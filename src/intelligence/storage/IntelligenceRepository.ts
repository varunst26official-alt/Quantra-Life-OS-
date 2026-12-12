import { AppEventBus } from '../events/AppEventBus';
import { AdaptiveProfileService, AdaptiveProfileState } from '../adaptive/AdaptiveProfileService';
import { FeedbackLearningService, RecommendationFeedbackRecord } from '../adaptive/FeedbackLearningService';
import { RecommendationManager, IntelligenceRecommendation } from '../core/RecommendationManager';

export interface IntelligenceVaultSnapshot {
  schemaVersion: 1;
  adaptiveProfile: AdaptiveProfileState;
  feedbackHistory: RecommendationFeedbackRecord[];
  recommendations: IntelligenceRecommendation[];
  eventBus: {
    processedKeys: string[];
    recentEvents: any[];
  };
}

export const IntelligenceRepository = {
  exportSnapshot(): IntelligenceVaultSnapshot {
    return {
      schemaVersion: 1,
      adaptiveProfile: AdaptiveProfileService.getProfile(),
      feedbackHistory: FeedbackLearningService.exportState(),
      recommendations: RecommendationManager.exportState(),
      eventBus: AppEventBus.exportState(),
    };
  },

  hydrateSnapshot(snapshot?: Partial<IntelligenceVaultSnapshot> | null): void {
    if (!snapshot) {
      this.clearAll();
      return;
    }
    AdaptiveProfileService.hydrateState(snapshot.adaptiveProfile);
    FeedbackLearningService.hydrateState(snapshot.feedbackHistory);
    RecommendationManager.hydrateState(snapshot.recommendations);
    AppEventBus.hydrateState(snapshot.eventBus);
  },

  clearAll(): void {
    AdaptiveProfileService.resetProfile();
    FeedbackLearningService.clear();
    RecommendationManager.clear();
    AppEventBus.clear();
  },
};
