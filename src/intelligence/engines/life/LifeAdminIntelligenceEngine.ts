import type { AdminChecklistItem, DocumentItem } from '@/types/lifeos';
import type { Bill } from '@/types/finance';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface LifeAdminIntelligenceReport {
  hasSufficientData: boolean;
  pendingChecklists: number;
  expiringDocuments: number;
  upcomingBills: number;
  recommendations: IntelligenceRecommendation[];
}

export function analyzeLifeAdminIntelligence(params: {
  adminChecklists: AdminChecklistItem[];
  documents: DocumentItem[];
  bills: Bill[];
}): LifeAdminIntelligenceReport {
  const pendingChecklists = params.adminChecklists.filter((c) => !c.isCompleted).length;
  const now = Date.now();
  const in30Days = now + 30 * 86400000;
  const expiringDocs = params.documents.filter((d) => {
    if (!d.expiryDate) return false;
    const t = new Date(d.expiryDate).getTime();
    return Number.isFinite(t) && t <= in30Days;
  });
  const upcomingBills = params.bills.filter(
    (b) => b.status === 'UPCOMING' || b.status === 'OVERDUE'
  ).length;

  const hasSufficientData =
    params.adminChecklists.length + params.documents.length + params.bills.length > 0;

  const recommendations: IntelligenceRecommendation[] = [];
  if (expiringDocs.length > 0) {
    const rec = RecommendationManager.upsert({
      id: 'rec_life_expiring_docs',
      dedupKey: 'life_expiring_docs',
      domain: 'lifeadmin',
      title: `${expiringDocs.length} document(s) expiring within 30 days`,
      reason: 'Renewing critical documents ahead of expiry prevents compliance or service interruptions.',
      evidence: expiringDocs.slice(0, 3).map((d) => `${d.title} (expires ${d.expiryDate})`),
      confidence: 0.94,
      actionLabel: 'Review Documents',
      targetSection: 'lifeadmin',
    });
    if (rec) recommendations.push(rec);
  }

  return {
    hasSufficientData,
    pendingChecklists,
    expiringDocuments: expiringDocs.length,
    upcomingBills,
    recommendations,
  };
}
