import {
  AppUsageRecord,
  ProductivityImpactReport,
  ProductivitySuggestion,
  RehabRule,
  ScreenAppCategory,
  TimeBucketMinutes,
  UsageHealthStatus,
  UsageThresholds,
} from '@/types/screenTime';

export const DEFAULT_USAGE_THRESHOLDS: UsageThresholds = {
  overUsageMinutes: 30,
  addictionMinutes: 90,
  lateNightAddictionMinutes: 30,
  addictionPickups: 25,
};

const PACKAGE_CATEGORY_MAP: Array<{ pattern: RegExp; category: ScreenAppCategory; label?: string }> = [
  { pattern: /instagram|facebook|katana|snapchat|twitter|android\.apps\.threads|reddit|sharechat|moj/i, category: 'SOCIAL_MEDIA' },
  { pattern: /youtube|netflix|hotstar|primevideo|jio\.media|jiocinema|spotify|mxplayer|vlc|twitch/i, category: 'VIDEO_ENTERTAINMENT' },
  { pattern: /pubg|bgmi|freefire|clash|ludo|candycrush|roblox|genshin|mobile\.legends|game/i, category: 'GAMING' },
  { pattern: /whatsapp|telegram|discord|slack|teams|zoom|meet|signal/i, category: 'COMMUNICATION' },
  { pattern: /amazon|flipkart|myntra|zepto|blinkit|swiggy|zomato|meesho|nykaa/i, category: 'SHOPPING' },
  { pattern: /quantra|lifeos|docs|sheets|notion|keep|calendar|gmail|outlook|anki|duolingo|udemy|coursera|kindle|chatgpt|claude/i, category: 'PRODUCTIVE' },
  { pattern: /chrome|browser|settings|camera|clock|calculator|dialer|contacts|files|gpay|phonepe|paytm/i, category: 'UTILITY' },
];

export function categorizeAndroidPackage(packageName: string, appName = ''): ScreenAppCategory {
  const combined = `${packageName} ${appName}`;
  for (const rule of PACKAGE_CATEGORY_MAP) {
    if (rule.pattern.test(combined)) return rule.category;
  }
  return 'OTHER';
}

export function isDistractingCategory(cat: ScreenAppCategory): boolean {
  return cat === 'SOCIAL_MEDIA' || cat === 'VIDEO_ENTERTAINMENT' || cat === 'GAMING' || cat === 'SHOPPING';
}

export function classifyAppUsageHealth(
  app: AppUsageRecord,
  thresholds: UsageThresholds = DEFAULT_USAGE_THRESHOLDS
): { status: UsageHealthStatus; reason: string } {
  if (app.category === 'PRODUCTIVE' || app.category === 'UTILITY') {
    if (app.buckets.LATE_NIGHT >= thresholds.lateNightAddictionMinutes * 2) {
      return {
        status: 'OVER_USAGE',
        reason: `Heavy late-night screen time (${app.buckets.LATE_NIGHT}m after 9 PM)`,
      };
    }
    return {
      status: 'HEALTHY',
      reason: app.category === 'PRODUCTIVE' ? 'Productive / learning tool' : 'Essential utility usage',
    };
  }

  const distracting = isDistractingCategory(app.category);
  const multiplier = distracting ? 1 : 1.5;

  if (
    app.totalMinutes >= thresholds.addictionMinutes * multiplier ||
    app.buckets.LATE_NIGHT >= thresholds.lateNightAddictionMinutes * multiplier ||
    app.launchCount >= thresholds.addictionPickups * multiplier
  ) {
    const triggers: string[] = [];
    if (app.totalMinutes >= thresholds.addictionMinutes * multiplier) {
      triggers.push(`${app.totalMinutes}m total today`);
    }
    if (app.buckets.LATE_NIGHT >= thresholds.lateNightAddictionMinutes * multiplier) {
      triggers.push(`${app.buckets.LATE_NIGHT}m late-night`);
    }
    if (app.launchCount >= thresholds.addictionPickups * multiplier) {
      triggers.push(`${app.launchCount} pickups`);
    }
    return {
      status: 'ADDICTION',
      reason: `High dependency pattern (${triggers.join(' • ')})`,
    };
  }

  if (app.totalMinutes >= thresholds.overUsageMinutes * multiplier || app.launchCount >= 12) {
    return {
      status: 'OVER_USAGE',
      reason: `Exceeds healthy ${Math.round(thresholds.overUsageMinutes * multiplier)}m leisure target (${app.totalMinutes}m, ${app.launchCount} opens)`,
    };
  }

  return {
    status: 'HEALTHY',
    reason: `Within balanced limit (${app.totalMinutes}m today)`,
  };
}

function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function isTimeInWindow(nowMinutes: number, startHHMM: string, endHHMM: string): boolean {
  const start = hhmmToMinutes(startHHMM);
  const end = hhmmToMinutes(endHHMM);
  if (start === end) return true;
  if (start < end) {
    return nowMinutes >= start && nowMinutes < end;
  }
  // Overnight window e.g. 22:00 -> 06:00
  return nowMinutes >= start || nowMinutes < end;
}

export function evaluateRehabLockStatus(
  rule: RehabRule,
  usedMinutesToday: number,
  now: Date = new Date(),
  overrideExpiresAtMs?: number
): { locked: boolean; reason: string; nextUnlockLabel: string } {
  if (!rule.enabled) {
    return { locked: false, reason: 'Rehab rule paused', nextUnlockLabel: 'Unlocked' };
  }

  if (overrideExpiresAtMs && overrideExpiresAtMs > now.getTime()) {
    const minsLeft = Math.max(1, Math.ceil((overrideExpiresAtMs - now.getTime()) / 60000));
    return {
      locked: false,
      reason: `Emergency pass active (${minsLeft}m left)`,
      nextUnlockLabel: `${minsLeft}m pass`,
    };
  }

  if (rule.dailyLimitMinutes > 0 && usedMinutesToday >= rule.dailyLimitMinutes) {
    return {
      locked: true,
      reason: `Daily budget of ${rule.dailyLimitMinutes}m exhausted (${usedMinutesToday}m used)`,
      nextUnlockLabel: 'Tomorrow 06:00',
    };
  }

  if (rule.allowedWindows.length > 0) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const insideAny = rule.allowedWindows.some((w) => isTimeInWindow(nowMinutes, w.startHHMM, w.endHHMM));
    if (!insideAny) {
      const sorted = [...rule.allowedWindows].sort((a, b) => hhmmToMinutes(a.startHHMM) - hhmmToMinutes(b.startHHMM));
      const upcoming = sorted.find((w) => hhmmToMinutes(w.startHHMM) > nowMinutes) || sorted[0];
      return {
        locked: true,
        reason: `Locked outside allowed hours (${rule.allowedWindows.map((w) => `${w.startHHMM}-${w.endHHMM}`).join(', ')})`,
        nextUnlockLabel: `Unlocks at ${upcoming.startHHMM}`,
      };
    }
  }

  return {
    locked: false,
    reason: 'Inside allowed Rehab window',
    nextUnlockLabel: 'Allowed now',
  };
}

export function analyzeProductivityImpact(
  rawApps: AppUsageRecord[],
  pendingTasksCount: number,
  focusMinutesToday: number,
  thresholds: UsageThresholds = DEFAULT_USAGE_THRESHOLDS
): ProductivityImpactReport {
  const enriched = rawApps.map((app) => {
    const { status, reason } = classifyAppUsageHealth(app, thresholds);
    return { ...app, healthStatus: status, healthReason: reason };
  });

  const bucketTotals: TimeBucketMinutes = {
    MORNING: 0,
    AFTERNOON: 0,
    EVENING: 0,
    LATE_NIGHT: 0,
  };

  let totalMinutes = 0;
  let healthyMinutes = 0;
  let overUsageMinutes = 0;
  let addictionMinutes = 0;
  let workHoursDistractionMinutes = 0;
  let lateNightMinutes = 0;
  let totalPickups = 0;

  for (const app of enriched) {
    totalMinutes += app.totalMinutes;
    totalPickups += app.launchCount;
    bucketTotals.MORNING += app.buckets.MORNING;
    bucketTotals.AFTERNOON += app.buckets.AFTERNOON;
    bucketTotals.EVENING += app.buckets.EVENING;
    bucketTotals.LATE_NIGHT += app.buckets.LATE_NIGHT;
    lateNightMinutes += app.buckets.LATE_NIGHT;

    if (app.healthStatus === 'HEALTHY') healthyMinutes += app.totalMinutes;
    else if (app.healthStatus === 'OVER_USAGE') overUsageMinutes += app.totalMinutes;
    else addictionMinutes += app.totalMinutes;

    if (isDistractingCategory(app.category)) {
      workHoursDistractionMinutes += app.buckets.MORNING + app.buckets.AFTERNOON;
    }
  }

  const topDistractors = enriched
    .filter((a) => a.healthStatus === 'ADDICTION' || a.healthStatus === 'OVER_USAGE')
    .sort((a, b) => b.totalMinutes - a.totalMinutes)
    .slice(0, 5);

  const distractingRatio = totalMinutes > 0 ? (overUsageMinutes + addictionMinutes * 1.4) / totalMinutes : 0;
  const baseScore = Math.round(100 - Math.min(70, distractingRatio * 65) - Math.min(15, lateNightMinutes / 10));
  const focusBonus = Math.min(15, Math.round(focusMinutesToday / 10));
  const productivityScore = Math.max(10, Math.min(100, baseScore + focusBonus));

  const suggestions: ProductivitySuggestion[] = [];

  for (const distractor of topDistractors.slice(0, 3)) {
    const isAddiction = distractor.healthStatus === 'ADDICTION';
    suggestions.push({
      id: `sug-${distractor.packageName}`,
      severity: isAddiction ? 'HIGH' : 'MEDIUM',
      title: isAddiction
        ? `Put ${distractor.appName} into Rehab Mode`
        : `Cap ${distractor.appName} during work hours`,
      detail: `${distractor.appName} consumed ${distractor.totalMinutes}m (${distractor.launchCount} opens) today${
        pendingTasksCount > 0 ? ` while ${pendingTasksCount} Quantra tasks are pending` : ''
      }. Restrict it to 20:00–20:30 with a 25m daily cap.`,
      impactMinutesSaved: Math.max(15, distractor.totalMinutes - 25),
      suggestedRule: {
        packageName: distractor.packageName,
        appName: distractor.appName,
        enabled: true,
        allowedWindows: [{ startHHMM: '20:00', endHHMM: '20:30' }],
        dailyLimitMinutes: 25,
        strictMode: isAddiction,
      },
    });
  }

  if (lateNightMinutes >= 35) {
    suggestions.push({
      id: 'sug-late-night',
      severity: 'HIGH',
      title: 'Enable Late-Night Wind-Down Lock (after 22:00)',
      detail: `${lateNightMinutes}m of screen time occurred after 9 PM, which reduces deep sleep and next-day focus.`,
      impactMinutesSaved: Math.round(lateNightMinutes * 0.7),
    });
  }

  if (totalPickups >= 50) {
    suggestions.push({
      id: 'sug-pickups',
      severity: 'MEDIUM',
      title: 'Batch Notifications & Reduce Micro-Pickups',
      detail: `You unlocked/switched distracting apps ${totalPickups} times today. Batching checks into 2 fixed windows can recover ~45m of deep focus.`,
      impactMinutesSaved: 45,
    });
  }

  if (suggestions.length === 0 && totalMinutes > 0) {
    suggestions.push({
      id: 'sug-healthy',
      severity: 'LOW',
      title: 'Balanced Screen Diet Today',
      detail: 'Your distracting app usage is within healthy limits. Keep protecting your morning deep-work block!',
      impactMinutesSaved: 0,
    });
  }

  return {
    totalMinutes,
    healthyMinutes,
    overUsageMinutes,
    addictionMinutes,
    workHoursDistractionMinutes,
    lateNightMinutes,
    totalPickups,
    bucketTotals,
    productivityScore,
    topDistractors,
    suggestions,
  };
}
