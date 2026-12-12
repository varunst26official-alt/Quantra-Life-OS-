import { IntelligenceDomain } from '../events/EventDefinitions';
import { FeedbackLearningService } from '../adaptive/FeedbackLearningService';

export interface IntelligenceRecommendation {
  id: string;
  dedupKey: string;
  domain: IntelligenceDomain;
  title: string;
  reason: string;
  evidence: string[];
  confidence: number; // 0 - 1
  status: 'active' | 'accepted' | 'rejected' | 'dismissed';
  actionLabel?: string;
  targetSection?: string;
  createdAt: string;
  updatedAt: string;
}

class RecommendationManagerImpl {
  private recommendations = new Map<string, IntelligenceRecommendation>();

  upsert(rec: Omit<IntelligenceRecommendation, 'status' | 'createdAt' | 'updatedAt'>): IntelligenceRecommendation | null {
    // Safety & explainability validation: never surface a recommendation without reason + evidence
    if (!rec.title.trim() || !rec.reason.trim() || rec.evidence.length === 0) {
      return null;
    }

    const now = new Date().toISOString();
    const existing = Array.from(this.recommendations.values()).find(
      (r) => r.dedupKey === rec.dedupKey
    );

    if (existing) {
      const updated: IntelligenceRecommendation = {
        ...existing,
        title: rec.title,
        reason: rec.reason,
        evidence: rec.evidence,
        confidence: Math.max(0, Math.min(1, rec.confidence)),
        actionLabel: rec.actionLabel,
        targetSection: rec.targetSection,
        updatedAt: now,
      };
      this.recommendations.set(existing.id, updated);
      return updated;
    }

    const created: IntelligenceRecommendation = {
      ...rec,
      confidence: Math.max(0, Math.min(1, rec.confidence)),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.recommendations.set(created.id, created);
    return created;
  }

  getActive(domain?: IntelligenceDomain): IntelligenceRecommendation[] {
    const all = Array.from(this.recommendations.values()).filter((r) => r.status === 'active');
    return domain ? all.filter((r) => r.domain === domain) : all;
  }

  respond(
    recommendationId: string,
    decision: 'accepted' | 'rejected' | 'dismissed',
    note?: string
  ): IntelligenceRecommendation | null {
    const rec = this.recommendations.get(recommendationId);
    if (!rec) return null;

    rec.status = decision;
    rec.updatedAt = new Date().toISOString();
    this.recommendations.set(rec.id, rec);

    if (decision === 'accepted' || decision === 'rejected') {
      FeedbackLearningService.recordFeedback({
        recommendationId: rec.id,
        domain: rec.domain,
        feedback: decision,
        note,
      });
    }

    return rec;
  }

  exportState(): IntelligenceRecommendation[] {
    return Array.from(this.recommendations.values());
  }

  hydrateState(saved?: IntelligenceRecommendation[]): void {
    this.recommendations.clear();
    if (!Array.isArray(saved)) return;
    for (const r of saved) {
      this.recommendations.set(r.id, r);
    }
  }

  clear(): void {
    this.recommendations.clear();
  }
}

export const RecommendationManager = new RecommendationManagerImpl();
