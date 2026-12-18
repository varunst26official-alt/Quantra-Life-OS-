import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useScreenTimeStore } from '@/stores/screenTimeStore';
import {
  analyzeProductivityImpact,
  classifyAppUsageHealth,
  evaluateRehabLockStatus,
} from '@/services/screenTimeClassifier';
import { nativeScreenMonitor } from '@/services/nativeScreenMonitor';
import { AppUsageRecord, RehabRule, UsageHealthStatus } from '@/types/screenTime';

function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  if (rem === 0) return `${h}h`;
  return `${h}h ${rem}m`;
}

function HealthBadge({ status }: { status: UsageHealthStatus }) {
  if (status === 'HEALTHY') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" />
        HEALTHY
      </span>
    );
  }
  if (status === 'OVER_USAGE') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3 h-3" />
        OVER USAGE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
      <Flame className="w-3 h-3" />
      ADDICTION
    </span>
  );
}

function getAppBrandStyle(app: AppUsageRecord): { gradient: string; glyph: string } {
  const pkg = (app.packageName || '').toLowerCase();
  const name = (app.appName || '').toLowerCase();
  if (pkg.includes('instagram') || name.includes('instagram')) {
    return { gradient: 'from-fuchsia-500 via-rose-500 to-amber-400 text-white', glyph: 'IG' };
  }
  if (pkg.includes('youtube') || name.includes('youtube')) {
    return { gradient: 'from-red-600 to-rose-500 text-white', glyph: '▶' };
  }
  if (pkg.includes('whatsapp') || name.includes('whatsapp')) {
    return { gradient: 'from-emerald-500 to-green-600 text-white', glyph: 'WA' };
  }
  if (pkg.includes('chrome') || name.includes('chrome')) {
    return { gradient: 'from-sky-500 via-blue-500 to-indigo-500 text-white', glyph: 'Cr' };
  }
  if (pkg.includes('settings') || name.includes('settings')) {
    return { gradient: 'from-slate-600 to-slate-800 text-white', glyph: '⚙' };
  }
  if (pkg.includes('twitter') || pkg.includes('x.android') || name === 'x') {
    return { gradient: 'from-slate-800 to-slate-950 text-white', glyph: '𝕏' };
  }
  if (pkg.includes('notion') || pkg.includes('docs') || pkg.includes('vscode')) {
    return { gradient: 'from-indigo-600 to-violet-600 text-white', glyph: (app.appName || 'A').slice(0, 2) };
  }
  if (app.category === 'GAMING') {
    return { gradient: 'from-purple-600 to-fuchsia-600 text-white', glyph: '🎮' };
  }
  if (app.category === 'SHOPPING') {
    return { gradient: 'from-orange-500 to-amber-500 text-white', glyph: '🛍' };
  }
  return {
    gradient: 'from-[#5574d9] to-indigo-600 text-white',
    glyph: (app.appName || '?').slice(0, 1).toUpperCase(),
  };
}

function AppLogoBadge({
  app,
  size = 'md',
}: {
  app: AppUsageRecord;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'w-9 h-9 rounded-xl text-xs' : 'w-11 h-11 rounded-2xl text-sm';
  if (app.iconDataUrl) {
    return (
      <div className={`${dim} bg-white border border-[#e4e9f1] shadow-xs overflow-hidden shrink-0 flex items-center justify-center p-0.5`}>
        <img
          src={app.iconDataUrl}
          alt={app.appName}
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    );
  }
  const brand = getAppBrandStyle(app);
  return (
    <div
      className={`${dim} bg-gradient-to-br ${brand.gradient} shadow-xs shrink-0 flex items-center justify-center font-black tracking-tight`}
    >
      {brand.glyph}
    </div>
  );
}

export const ScreenTimeMonitorPanel: React.FC = () => {
  const { tasks, focusSessions } = useLifeOSStore();
  const {
    apps,
    rehabRules,
    overrideLogs,
    activeOverrides,
    thresholds,
    rehabServiceEnabled,
    lastSyncedAt,
    isDemoData,
    upsertRehabRule,
    toggleRehabRule,
    deleteRehabRule,
    grantEmergencyOverride,
    setRehabServiceEnabled,
    syncFromAndroid,
    loadSampleData,
  } = useScreenTimeStore();

  const isNativeAndroid = nativeScreenMonitor.isSupported();
  const [usageGranted, setUsageGranted] = useState<boolean>(false);
  const [overlayGranted, setOverlayGranted] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [healthFilter, setHealthFilter] = useState<'ALL' | UsageHealthStatus>('ALL');
  const [simulatedLockRule, setSimulatedLockRule] = useState<{
    rule: RehabRule;
    reason: string;
  } | null>(null);

  // Rehab rule builder state (multi-selectable used apps + optional custom fallback)
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [appPickerSearch, setAppPickerSearch] = useState<string>('');
  const [showCustomPackage, setShowCustomPackage] = useState<boolean>(false);
  const [newAppName, setNewAppName] = useState<string>('');
  const [newPackageName, setNewPackageName] = useState<string>('');
  const [newStartHHMM, setNewStartHHMM] = useState<string>('19:00');
  const [newEndHHMM, setNewEndHHMM] = useState<string>('20:00');
  const [newDailyLimit, setNewDailyLimit] = useState<number>(30);
  const [newStrictMode, setNewStrictMode] = useState<boolean>(false);

  const checkNativePermissions = async () => {
    if (!isNativeAndroid) return;
    const [u, o] = await Promise.all([
      nativeScreenMonitor.isUsageAccessGranted(),
      nativeScreenMonitor.isOverlayPermissionGranted(),
    ]);
    setUsageGranted(u);
    setOverlayGranted(o);
  };

  useEffect(() => {
    void checkNativePermissions();
    if (isNativeAndroid) {
      void syncFromAndroid();
    }
  }, [isNativeAndroid]);

  const pendingTasksCount = useMemo(
    () => tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'SKIPPED').length,
    [tasks]
  );

  const focusMinutesToday = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return focusSessions
      .filter((s) => (s.date || '').startsWith(todayStr))
      .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
  }, [focusSessions]);

  const report = useMemo(
    () =>
      analyzeProductivityImpact(
        apps,
        pendingTasksCount,
        focusMinutesToday,
        thresholds
      ),
    [apps, pendingTasksCount, focusMinutesToday, thresholds]
  );

  const classifiedApps = useMemo(() => {
    return apps
      .map((app) => {
        const cls = classifyAppUsageHealth(app, thresholds);
        return {
          ...app,
          healthStatus: cls.status,
          healthReason: cls.reason,
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes);
  }, [apps, thresholds]);

  const filteredApps = useMemo(() => {
    if (healthFilter === 'ALL') return classifiedApps;
    return classifiedApps.filter((a) => a.healthStatus === healthFilter);
  }, [classifiedApps, healthFilter]);

  const healthCounts = useMemo(() => {
    return classifiedApps.reduce(
      (acc, app) => {
        acc[app.healthStatus] += 1;
        return acc;
      },
      { HEALTHY: 0, OVER_USAGE: 0, ADDICTION: 0 }
    );
  }, [classifiedApps]);

  const maxBucketMinutes = Math.max(
    1,
    report.bucketTotals.MORNING,
    report.bucketTotals.AFTERNOON,
    report.bucketTotals.EVENING,
    report.bucketTotals.LATE_NIGHT
  );

  const handleSync = async () => {
    setSyncing(true);
    try {
      await checkNativePermissions();
      await syncFromAndroid();
    } finally {
      setSyncing(false);
    }
  };

  const pickerApps = useMemo(() => {
    const q = appPickerSearch.trim().toLowerCase();
    if (!q) return classifiedApps;
    return classifiedApps.filter(
      (a) =>
        a.appName.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q)
    );
  }, [classifiedApps, appPickerSearch]);

  const togglePackageSelection = (pkg: string) => {
    setSelectedPackages((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg]
    );
  };

  const selectAllDistracting = () => {
    const distracting = classifiedApps
      .filter((a) => a.healthStatus === 'ADDICTION' || a.healthStatus === 'OVER_USAGE')
      .map((a) => a.packageName);
    setSelectedPackages(distracting);
  };

  const handlePrefillRehab = (app: AppUsageRecord) => {
    setSelectedPackages((prev) =>
      prev.includes(app.packageName) ? prev : [...prev, app.packageName]
    );
    setNewStartHHMM('20:00');
    setNewEndHHMM('20:30');
    setNewDailyLimit(app.category === 'SOCIAL_MEDIA' ? 25 : 35);
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Math.max(0, Number(newDailyLimit) || 0);
    let createdCount = 0;

    for (const pkg of selectedPackages) {
      const app = classifiedApps.find((a) => a.packageName === pkg);
      if (!app) continue;
      upsertRehabRule({
        packageName: app.packageName,
        appName: app.appName,
        enabled: true,
        allowedWindows: [{ startHHMM: newStartHHMM, endHHMM: newEndHHMM }],
        dailyLimitMinutes: limit,
        strictMode: newStrictMode,
      });
      createdCount += 1;
    }

    if (showCustomPackage && newAppName.trim() && newPackageName.trim()) {
      upsertRehabRule({
        packageName: newPackageName.trim(),
        appName: newAppName.trim(),
        enabled: true,
        allowedWindows: [{ startHHMM: newStartHHMM, endHHMM: newEndHHMM }],
        dailyLimitMinutes: limit,
        strictMode: newStrictMode,
      });
      createdCount += 1;
    }

    if (createdCount > 0) {
      setSelectedPackages([]);
      setNewAppName('');
      setNewPackageName('');
      setShowCustomPackage(false);
    }
  };

  const now = new Date();

  return (
    <section id="screen-monitor" className="space-y-6">
      {/* 1. Header & Sync / Permission Control */}
      <div className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-base sm:text-lg text-[#243047] flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#5574d9]" />
                <span>Screen Time Monitor & Rehab</span>
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isNativeAndroid && !isDemoData
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                }`}
              >
                {isNativeAndroid && !isDemoData
                  ? 'Android UsageStats Live'
                  : 'Sample Telemetry Mode'}
              </span>
            </div>
            <p className="text-xs text-[#6f7c91] mt-1">
              Tracks app usage across morning, afternoon, evening, and late night — classifying habits and enforcing Rehab lock windows.
              {lastSyncedAt && (
                <span className="ml-2 text-slate-400">
                  Last synced {new Date(lastSyncedAt).toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadSampleData}
              className="px-3 py-2 rounded-xl border border-[#e4e9f1] bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#243047] cursor-pointer transition-all"
            >
              Load Sample Day
            </button>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="px-3.5 py-2 rounded-xl bg-[#5574d9] hover:bg-[#4663c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{isNativeAndroid ? 'Sync Android Usage' : 'Refresh Metrics'}</span>
            </button>
          </div>
        </div>

        {/* Native Android Permission Banner */}
        {isNativeAndroid && (!usageGranted || !overlayGranted) && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <div className="font-extrabold">Android Permissions Needed for Live Lock & Telemetry</div>
                <p className="text-amber-800 mt-0.5">
                  Quantra uses Play-safe on-device APIs only (no Accessibility or SMS). Grant Usage Access to read app times and Display Over Other Apps to show the Rehab Lock Shield.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {!usageGranted && (
                <button
                  type="button"
                  onClick={() => void nativeScreenMonitor.openUsageAccessSettings()}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer hover:bg-amber-700"
                >
                  Grant Usage Access
                </button>
              )}
              {!overlayGranted && (
                <button
                  type="button"
                  onClick={() => void nativeScreenMonitor.openOverlaySettings()}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer hover:bg-slate-900"
                >
                  Allow Lock Overlay
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Top Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-[#6f7c91]">
            <span>Total Screen Time</span>
            <Clock className="w-4 h-4 text-[#5574d9]" />
          </div>
          <div className="text-2xl font-black text-[#243047] mt-1">
            {formatDuration(report.totalMinutes)}
          </div>
          <div className="text-[11px] text-[#6f7c91] mt-1">
            {report.totalPickups} pickups • {apps.length} apps
          </div>
        </div>

        <div className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>Healthy Usage</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1">
            {formatDuration(report.healthyMinutes)}
          </div>
          <div className="text-[11px] text-[#6f7c91] mt-1">
            {healthCounts.HEALTHY} healthy apps
          </div>
        </div>

        <div className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700">
            <span>Over Usage</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {formatDuration(report.overUsageMinutes)}
          </div>
          <div className="text-[11px] text-[#6f7c91] mt-1">
            {healthCounts.OVER_USAGE} apps above target
          </div>
        </div>

        <div className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700">
            <span>Addiction & Impact</span>
            <Flame className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-1">
            {formatDuration(report.addictionMinutes)}
          </div>
          <div className="text-[11px] text-[#6f7c91] mt-1">
            Focus Score: <strong className="text-[#243047]">{report.productivityScore}/100</strong>
          </div>
        </div>
      </div>

      {/* 3. Time-of-Day Breakdown & Productivity Impact Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Time-of-day usage bars */}
        <div className="bg-white border border-[#e4e9f1] rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-sm text-[#243047] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#5574d9]" />
              <span>Usage by Time of Day</span>
            </h4>
            <span className="text-[11px] font-bold text-[#6f7c91]">
              Work distraction: {formatDuration(report.workHoursDistractionMinutes)}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {[
              {
                key: 'MORNING' as const,
                label: 'Morning (06:00–11:59)',
                minutes: report.bucketTotals.MORNING,
                icon: <Sunrise className="w-4 h-4 text-amber-500" />,
                barClass: 'bg-amber-400',
              },
              {
                key: 'AFTERNOON' as const,
                label: 'Afternoon (12:00–16:59)',
                minutes: report.bucketTotals.AFTERNOON,
                icon: <Sun className="w-4 h-4 text-sky-500" />,
                barClass: 'bg-sky-500',
              },
              {
                key: 'EVENING' as const,
                label: 'Evening (17:00–20:59)',
                minutes: report.bucketTotals.EVENING,
                icon: <Sunset className="w-4 h-4 text-indigo-500" />,
                barClass: 'bg-indigo-500',
              },
              {
                key: 'LATE_NIGHT' as const,
                label: 'Late Night (21:00–05:59)',
                minutes: report.bucketTotals.LATE_NIGHT,
                icon: <Moon className="w-4 h-4 text-rose-500" />,
                barClass: 'bg-rose-500',
              },
            ].map((b) => {
              const pct = Math.min(100, Math.round((b.minutes / maxBucketMinutes) * 100));
              return (
                <div key={b.key} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-bold text-[#243047]">
                      {b.icon}
                      <span>{b.label}</span>
                    </span>
                    <span className="font-mono font-extrabold text-[#243047]">
                      {formatDuration(b.minutes)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${b.barClass} transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Productivity Impact & Recommendations */}
        <div className="bg-white border border-[#e4e9f1] rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-sm text-[#243047] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#5574d9]" />
              <span>Productivity Impact & Suggestions</span>
            </h4>
            <span className="text-[11px] font-bold text-[#6f7c91]">
              {pendingTasksCount} pending tasks • {focusMinutesToday}m focus
            </span>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {report.suggestions.map((sug) => (
              <div
                key={sug.id}
                className="p-3.5 rounded-2xl border border-[#e4e9f1] bg-slate-50/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                          sug.severity === 'HIGH'
                            ? 'bg-rose-100 text-rose-700'
                            : sug.severity === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {sug.severity}
                      </span>
                      <span className="text-xs font-extrabold text-[#243047]">
                        {sug.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6f7c91] leading-relaxed">
                      {sug.detail}
                    </p>
                  </div>
                  {sug.impactMinutesSaved > 0 && (
                    <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg shrink-0">
                      Save ~{sug.impactMinutesSaved}m/d
                    </span>
                  )}
                </div>

                {sug.suggestedRule && (
                  <button
                    type="button"
                    onClick={() => upsertRehabRule(sug.suggestedRule!)}
                    className="px-3 py-1.5 rounded-xl bg-[#5574d9] hover:bg-[#4663c7] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shield className="w-3 h-3" />
                    <span>Apply to Rehab</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. App-by-App Usage Classification */}
      <div className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="font-extrabold text-sm sm:text-base text-[#243047]">
            App Usage Breakdown & Habit Classification
          </h4>
          <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold">
            {(['ALL', 'ADDICTION', 'OVER_USAGE', 'HEALTHY'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setHealthFilter(tab)}
                className={`px-3 py-1.5 rounded-xl cursor-pointer transition-all ${
                  healthFilter === tab
                    ? 'bg-[#5574d9] text-white'
                    : 'bg-slate-100 text-[#6f7c91] hover:bg-slate-200'
                }`}
              >
                {tab === 'ALL' ? `All (${classifiedApps.length})` : tab.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {filteredApps.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#6f7c91]">
            No apps match this filter. Click &ldquo;Load Sample Day&rdquo; or sync Android Usage Access.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredApps.map((app) => {
              const cardAccent =
                app.healthStatus === 'ADDICTION'
                  ? 'border-rose-200 bg-rose-50/25'
                  : app.healthStatus === 'OVER_USAGE'
                  ? 'border-amber-200 bg-amber-50/25'
                  : 'border-[#e4e9f1] bg-slate-50/40';

              return (
                <div
                  key={app.packageName}
                  className={`rounded-2xl border p-4 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between gap-3 ${cardAccent}`}
                >
                  {/* Top Row: App Logo + Name + Usage Pill */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AppLogoBadge app={app} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm text-[#243047] truncate">
                            {app.appName}
                          </span>
                          <HealthBadge status={app.healthStatus} />
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#e4e9f1] text-slate-600 text-[10px] font-bold">
                            {app.category.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-[#6f7c91] font-medium">
                            {app.launchCount} pickups • Max {app.longestSessionMinutes}m
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-3 py-1.5 rounded-xl bg-white border border-[#e4e9f1] text-right shrink-0 shadow-2xs">
                      <div className="text-sm font-black text-[#243047] leading-tight">
                        {formatDuration(app.totalMinutes)}
                      </div>
                      <div className="text-[9px] font-bold text-[#6f7c91] uppercase tracking-wider">
                        today
                      </div>
                    </div>
                  </div>

                  {/* Health Reason */}
                  <div className="text-[11px] text-[#6f7c91] leading-snug">
                    {app.healthReason}
                  </div>

                  {/* Time-of-Day Mini Grid + Rehab Action */}
                  <div className="flex items-end justify-between gap-2 pt-2 border-t border-[#e4e9f1]/80">
                    <div className="grid grid-cols-4 gap-1.5 flex-1">
                      {[
                        { label: 'Morn', val: app.buckets.MORNING, warn: false },
                        { label: 'Aft', val: app.buckets.AFTERNOON, warn: false },
                        { label: 'Eve', val: app.buckets.EVENING, warn: false },
                        { label: 'Night', val: app.buckets.LATE_NIGHT, warn: app.buckets.LATE_NIGHT >= 20 },
                      ].map((slot) => (
                        <div
                          key={slot.label}
                          className={`rounded-lg px-2 py-1 text-center border ${
                            slot.warn
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-white border-[#e4e9f1] text-[#243047]'
                          }`}
                        >
                          <div className="text-[9px] font-bold text-[#6f7c91]">{slot.label}</div>
                          <div className="text-[11px] font-extrabold">{slot.val}m</div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePrefillRehab(app)}
                      className="px-3 py-2 rounded-xl bg-white border border-[#e4e9f1] hover:border-[#5574d9] hover:text-[#5574d9] text-xs font-bold text-[#243047] cursor-pointer flex items-center gap-1 shrink-0 transition-all"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Set Rehab</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Rehab Mode — App Window Locker */}
      <div className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#e4e9f1]">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#5574d9]" />
              <span>Rehab Mode — Scheduled App Lock Shield</span>
            </h4>
            <p className="text-xs text-[#6f7c91] mt-0.5">
              Apps stay unlocked only during your allowed daily time windows (and under your daily minute cap). Outside those times, Quantra shows a full-screen Rehab Lock Shield.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRehabServiceEnabled(!rehabServiceEnabled)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
              rehabServiceEnabled
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>{rehabServiceEnabled ? 'Rehab Guard: ON' : 'Rehab Guard: OFF'}</span>
          </button>
        </div>

        {/* Add Rehab Rule Form — Multi-Select Used Apps */}
        <form
          onSubmit={handleCreateRule}
          className="space-y-4 bg-slate-50 border border-[#e4e9f1] rounded-2xl p-4 text-xs"
        >
          {/* Multi-Selectable Used Apps Grid */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-[#243047]">
                  Select Used Apps to Lock
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-[#5574d9] text-[10px] font-extrabold">
                  {selectedPackages.length} selected
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  placeholder="Filter apps..."
                  value={appPickerSearch}
                  onChange={(e) => setAppPickerSearch(e.target.value)}
                  className="px-2.5 py-1 rounded-xl border border-[#e4e9f1] bg-white text-[11px] font-semibold w-36"
                />
                <button
                  type="button"
                  onClick={selectAllDistracting}
                  className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                >
                  Select Distracting
                </button>
                {selectedPackages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPackages([])}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-[#e4e9f1] text-[11px] font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {pickerApps.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-[#6f7c91] bg-white rounded-xl border border-dashed border-[#e4e9f1]">
                No used apps detected yet. Tap &ldquo;Sync Android Usage&rdquo; or &ldquo;Load Sample Day&rdquo; above, or use custom package entry below.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                {pickerApps.map((app) => {
                  const isSelected = selectedPackages.includes(app.packageName);

                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => togglePackageSelection(app.packageName)}
                      aria-pressed={isSelected}
                      className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 border-[#5574d9] ring-2 ring-[#5574d9]/25 shadow-xs'
                          : 'bg-white border-[#e4e9f1] hover:border-slate-300'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <AppLogoBadge app={app} size="sm" />
                        {isSelected && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#5574d9] text-white flex items-center justify-center text-[9px] shadow-xs">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-xs text-[#243047] truncate">
                          {app.appName}
                        </div>
                        <div className="text-[10px] text-[#6f7c91] font-semibold truncate">
                          {formatDuration(app.totalMinutes)} • {app.healthStatus.replace('_', ' ')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() => setShowCustomPackage((v) => !v)}
                className="text-[11px] font-bold text-[#5574d9] hover:underline cursor-pointer"
              >
                {showCustomPackage
                  ? 'Hide custom package entry'
                  : '+ Or enter custom Android package ID'}
              </button>
            </div>

            {showCustomPackage && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-[#243047] mb-1">Custom App Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Instagram"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#243047] mb-1">Custom Package ID</label>
                  <input
                    type="text"
                    placeholder="com.instagram.android"
                    value={newPackageName}
                    onChange={(e) => setNewPackageName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white font-mono text-[11px]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Schedule Window, Daily Cap & Submit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#e4e9f1]">
            <div>
              <label className="block font-bold text-[#243047] mb-1">Allowed From</label>
              <input
                type="time"
                value={newStartHHMM}
                onChange={(e) => setNewStartHHMM(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#243047] mb-1">Allowed Until</label>
              <input
                type="time"
                value={newEndHHMM}
                onChange={(e) => setNewEndHHMM(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#243047] mb-1">Daily Cap (min)</label>
              <input
                type="number"
                min={0}
                max={600}
                value={newDailyLimit}
                onChange={(e) => setNewDailyLimit(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white font-mono"
              />
            </div>
            <div className="flex flex-col justify-between gap-2">
              <label className="flex items-center gap-1.5 font-bold text-[#243047] cursor-pointer mt-1">
                <input
                  type="checkbox"
                  checked={newStrictMode}
                  onChange={(e) => setNewStrictMode(e.target.checked)}
                  className="rounded"
                />
                <span>Strict Mode</span>
              </label>
              <button
                type="submit"
                disabled={
                  selectedPackages.length === 0 &&
                  !(showCustomPackage && newAppName.trim() && newPackageName.trim())
                }
                className="w-full py-2 px-3 rounded-xl bg-[#5574d9] hover:bg-[#4663c7] disabled:opacity-50 text-white font-extrabold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {selectedPackages.length > 1
                    ? `Lock ${selectedPackages.length} Selected Apps`
                    : 'Add Rehab Rule'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* Active Rehab Rules List */}
        <div className="space-y-3">
          {rehabRules.length === 0 ? (
            <div className="text-center py-6 text-xs text-[#6f7c91]">
              No Rehab rules yet. Click &ldquo;Set Rehab&rdquo; on any app above or add a rule using the form.
            </div>
          ) : (
            rehabRules.map((rule) => {
              const matchedUsage = apps.find((a) => a.packageName === rule.packageName);
              const usedToday = matchedUsage?.totalMinutes || 0;
              const status = evaluateRehabLockStatus(
                rule,
                usedToday,
                now,
                activeOverrides[rule.packageName]
              );
              return (
                <div
                  key={rule.id}
                  className="p-4 rounded-2xl border border-[#e4e9f1] bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-[#243047]">
                        {rule.appName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {rule.packageName}
                      </span>
                      {rule.strictMode && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-extrabold border border-rose-200">
                          STRICT
                        </span>
                      )}
                      {status.locked ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                          <Lock className="w-3 h-3" />
                          LOCKED NOW
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold border border-emerald-200">
                          <Unlock className="w-3 h-3" />
                          UNLOCKED
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6f7c91]">
                      Allowed:{' '}
                      <strong>
                        {rule.allowedWindows
                          .map((w) => `${w.startHHMM}–${w.endHHMM}`)
                          .join(', ')}
                      </strong>
                      {rule.dailyLimitMinutes > 0 && (
                        <span>
                          {' '}
                          • Daily Cap: <strong>{usedToday}m / {rule.dailyLimitMinutes}m</strong>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{status.reason}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setSimulatedLockRule({
                          rule,
                          reason: status.reason,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl border border-[#e4e9f1] bg-white hover:bg-slate-100 text-xs font-bold text-[#243047] cursor-pointer flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview Shield</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRehabRule(rule.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        rule.enabled
                          ? 'bg-indigo-50 text-[#5574d9] border border-indigo-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRehabRule(rule.id)}
                      aria-label={`Delete Rehab rule for ${rule.appName}`}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Override Audit Trail */}
        {overrideLogs.length > 0 && (
          <div className="pt-3 border-t border-[#e4e9f1] space-y-2">
            <h5 className="text-xs font-extrabold text-[#243047]">
              Emergency Override Log ({overrideLogs.length})
            </h5>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {overrideLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="text-[11px] flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-[#e4e9f1]"
                >
                  <span>
                    <strong>{log.appName}</strong> — {log.reason}
                  </span>
                  <span className="text-slate-400 font-mono">
                    {new Date(log.timestamp).toLocaleTimeString()} (+{log.durationMinutes}m)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Simulated Rehab Lock Shield Modal (for Web Preview & E2E verification) */}
      {simulatedLockRule && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div className="max-w-sm w-full rounded-3xl bg-slate-900 border border-sky-400/50 p-6 text-center space-y-4 shadow-2xl text-white">
            <div className="text-[11px] font-extrabold tracking-widest text-sky-400 uppercase">
              Quantra Rehab Shield
            </div>
            <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/20 flex items-center justify-center">
              <Lock className="w-7 h-7 text-sky-400" />
            </div>
            <h3 className="text-xl font-black">
              {simulatedLockRule.rule.appName} is Locked
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {simulatedLockRule.reason}. Stay focused on your goals — this app unlocks during your scheduled Rehab window.
            </p>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => setSimulatedLockRule(null)}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-extrabold text-white cursor-pointer"
              >
                Back to Quantra
              </button>
              {!simulatedLockRule.rule.strictMode ? (
                <button
                  type="button"
                  onClick={() => {
                    grantEmergencyOverride(
                      simulatedLockRule.rule.packageName,
                      simulatedLockRule.rule.appName,
                      simulatedLockRule.reason
                    );
                    setSimulatedLockRule(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-amber-900/60 hover:bg-amber-900 text-amber-200 text-xs font-extrabold cursor-pointer"
                >
                  5-Min Emergency Unlock
                </button>
              ) : (
                <div className="text-[11px] text-rose-400 font-bold pt-1">
                  Strict Mode enabled — Emergency override disabled.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
