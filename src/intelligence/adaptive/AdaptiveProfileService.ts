import type { ExpenseCategory } from '@/types/finance';

export interface AdaptiveParameter {
  key: string;
  value: number | string | boolean | number[];
  source: 'user_preference' | 'observed_history' | 'verified_feedback';
  sampleCount: number;
  confidence?: number;
  updatedAt: string;
}

export interface AdaptiveProfileMetadata {
  profileId: string;
  schemaVersion: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastLearningEventAt?: string;
}

export interface AdaptiveProfileState {
  metadata: AdaptiveProfileMetadata;
  parameters: Record<string, AdaptiveParameter>;
  foodCorrections: Record<string, string>;
  merchantOverrides: Record<string, ExpenseCategory>;
}

function createDefaultProfile(profileId = 'local_default'): AdaptiveProfileState {
  const now = new Date().toISOString();
  return {
    metadata: {
      profileId,
      schemaVersion: 1,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    parameters: {},
    foodCorrections: {},
    merchantOverrides: {},
  };
}

class AdaptiveProfileServiceImpl {
  private state: AdaptiveProfileState = createDefaultProfile();

  getProfile(): AdaptiveProfileState {
    return this.state;
  }

  isEnabled(): boolean {
    return this.state.metadata.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.state.metadata.enabled = enabled;
    this.state.metadata.updatedAt = new Date().toISOString();
  }

  getParameter(key: string): AdaptiveParameter | undefined {
    return this.state.parameters[key];
  }

  upsertParameter(
    key: string,
    value: AdaptiveParameter['value'],
    source: AdaptiveParameter['source'],
    confidence?: number
  ): AdaptiveParameter {
    const now = new Date().toISOString();
    const existing = this.state.parameters[key];
    const next: AdaptiveParameter = {
      key,
      value,
      source,
      sampleCount: (existing?.sampleCount ?? 0) + 1,
      confidence,
      updatedAt: now,
    };
    this.state.parameters[key] = next;
    this.state.metadata.updatedAt = now;
    this.state.metadata.lastLearningEventAt = now;
    return next;
  }

  /**
   * Exponentially weighted moving average update for numeric baselines.
   * Respects adaptive enabled flag.
   */
  updateNumericBaseline(
    key: string,
    observedValue: number,
    alpha = 0.25,
    source: AdaptiveParameter['source'] = 'observed_history'
  ): AdaptiveParameter | null {
    if (!this.state.metadata.enabled || !Number.isFinite(observedValue)) return null;
    const existing = this.state.parameters[key];
    const prevVal = typeof existing?.value === 'number' ? existing.value : observedValue;
    const sampleCount = (existing?.sampleCount ?? 0) + 1;
    const ewma = sampleCount === 1 ? observedValue : alpha * observedValue + (1 - alpha) * prevVal;
    const confidence = Math.min(0.95, 0.35 + sampleCount * 0.1);
    return this.upsertParameter(key, Math.round(ewma * 100) / 100, source, confidence);
  }

  recordFoodCorrection(predictedLabel: string, correctedLabel: string): void {
    if (!this.state.metadata.enabled) return;
    const key = predictedLabel.trim().toLowerCase();
    if (!key || !correctedLabel.trim()) return;
    this.state.foodCorrections[key] = correctedLabel.trim();
    this.state.metadata.updatedAt = new Date().toISOString();
    this.state.metadata.lastLearningEventAt = this.state.metadata.updatedAt;
  }

  getFoodCorrection(predictedLabel: string): string | undefined {
    return this.state.foodCorrections[predictedLabel.trim().toLowerCase()];
  }

  recordMerchantOverride(merchant: string, category: ExpenseCategory): void {
    if (!this.state.metadata.enabled) return;
    const key = merchant.trim().toUpperCase();
    if (!key) return;
    this.state.merchantOverrides[key] = category;
    this.state.metadata.updatedAt = new Date().toISOString();
    this.state.metadata.lastLearningEventAt = this.state.metadata.updatedAt;
  }

  getMerchantOverride(merchant: string): ExpenseCategory | undefined {
    return this.state.merchantOverrides[merchant.trim().toUpperCase()];
  }

  resetProfile(profileId?: string): void {
    this.state = createDefaultProfile(profileId || this.state.metadata.profileId);
  }

  hydrateState(saved?: Partial<AdaptiveProfileState>): void {
    if (!saved || !saved.metadata) {
      this.state = createDefaultProfile();
      return;
    }
    this.state = {
      metadata: { ...createDefaultProfile().metadata, ...saved.metadata },
      parameters: saved.parameters ? { ...saved.parameters } : {},
      foodCorrections: saved.foodCorrections ? { ...saved.foodCorrections } : {},
      merchantOverrides: saved.merchantOverrides ? { ...saved.merchantOverrides } : {},
    };
  }
}

export const AdaptiveProfileService = new AdaptiveProfileServiceImpl();
