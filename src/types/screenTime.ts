export type TimeOfDayBucket = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'LATE_NIGHT';

export type UsageHealthStatus = 'HEALTHY' | 'OVER_USAGE' | 'ADDICTION';

export type ScreenAppCategory =
  | 'PRODUCTIVE'
  | 'UTILITY'
  | 'COMMUNICATION'
  | 'SOCIAL_MEDIA'
  | 'VIDEO_ENTERTAINMENT'
  | 'GAMING'
  | 'SHOPPING'
  | 'OTHER';

export interface TimeBucketMinutes {
  MORNING: number;     // 06:00 - 11:59
  AFTERNOON: number;   // 12:00 - 16:59
  EVENING: number;     // 17:00 - 20:59
  LATE_NIGHT: number;  // 21:00 - 05:59
}

export interface AppUsageRecord {
  packageName: string;
  appName: string;
  category: ScreenAppCategory;
  totalMinutes: number;
  launchCount: number;
  longestSessionMinutes: number;
  buckets: TimeBucketMinutes;
  lastUsedTimestamp: number;
  iconDataUrl?: string;
  healthStatus?: UsageHealthStatus;
  healthReason?: string;
}

export interface RehabWindow {
  startHHMM: string; // e.g. "20:00"
  endHHMM: string;   // e.g. "20:30"
}

export interface RehabRule {
  id: string;
  packageName: string;
  appName: string;
  enabled: boolean;
  allowedWindows: RehabWindow[]; // App is UNLOCKED only inside these windows; locked all other times
  dailyLimitMinutes: number;     // 0 = window-only, > 0 = also lock after N minutes/day
  strictMode: boolean;           // true = no 5-min emergency unlock allowed
  createdAt: string;
}

export interface RehabOverrideLog {
  id: string;
  packageName: string;
  appName: string;
  reason: string;
  timestamp: number;
  durationMinutes: number;
}

export interface UsageThresholds {
  overUsageMinutes: number;          // default 30m/day for distracting apps
  addictionMinutes: number;          // default 90m/day for distracting apps
  lateNightAddictionMinutes: number; // default 30m after 21:00
  addictionPickups: number;          // default 25 launches/day
}

export interface ProductivitySuggestion {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  detail: string;
  impactMinutesSaved: number;
  suggestedRule?: Omit<RehabRule, 'id' | 'createdAt'>;
}

export interface ProductivityImpactReport {
  totalMinutes: number;
  healthyMinutes: number;
  overUsageMinutes: number;
  addictionMinutes: number;
  workHoursDistractionMinutes: number;
  lateNightMinutes: number;
  totalPickups: number;
  bucketTotals: TimeBucketMinutes;
  productivityScore: number; // 0-100
  topDistractors: AppUsageRecord[];
  suggestions: ProductivitySuggestion[];
}
