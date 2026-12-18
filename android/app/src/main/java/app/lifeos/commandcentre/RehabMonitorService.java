package app.lifeos.commandcentre;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class RehabMonitorService extends Service {
    public static final String PREFS_NAME = "quantra_rehab_prefs";
    public static final String KEY_RULES_JSON = "rehab_rules_json";
    public static final String KEY_SERVICE_ENABLED = "rehab_service_enabled";
    public static final String KEY_OVERRIDES_JSON = "rehab_overrides_json";
    public static final String KEY_ACTIVE_OVERRIDES_JSON = "rehab_active_overrides_json";

    private static final String CHANNEL_ID = "quantra_rehab_channel";
    private static final int NOTIFICATION_ID = 2049;
    private static final long POLL_INTERVAL_MS = 1500L;
    private static final long USAGE_REFRESH_INTERVAL_MS = 10000L;

    private Handler handler;
    private WindowManager windowManager;
    private View overlayView;
    private String currentOverlayPkg = null;
    private String lastForegroundPkg = null;
    private long lastUsageRefreshMs = 0L;
    private final Map<String, Integer> todayMinutesCache = new HashMap<>();
    private boolean emergencyConfirmPending = false;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            try {
                checkForegroundApp();
            } catch (Exception ignored) {
            }
            if (handler != null) {
                handler.postDelayed(this, POLL_INTERVAL_MS);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        handler = new Handler(Looper.getMainLooper());
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean enabled = prefs.getBoolean(KEY_SERVICE_ENABLED, false);
        if (!enabled) {
            dismissOverlay();
            stopSelf();
            return START_NOT_STICKY;
        }

        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        handler.removeCallbacks(pollRunnable);
        handler.post(pollRunnable);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (handler != null) {
            handler.removeCallbacks(pollRunnable);
        }
        dismissOverlay();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Quantra Rehab Guard",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Monitors app usage windows and enforces Quantra Rehab Mode.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Quantra Rehab Guard Active")
            .setContentText("Protecting your focus windows & screen-time limits")
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build();
    }

    private void checkForegroundApp() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_SERVICE_ENABLED, false)) {
            dismissOverlay();
            stopSelf();
            return;
        }

        String fgPkg = detectForegroundPackage();
        if (fgPkg == null || fgPkg.isEmpty()) {
            return;
        }

        // Never lock Quantra itself or system UI
        if (fgPkg.equals(getPackageName()) || fgPkg.equals("com.android.systemui")) {
            dismissOverlay();
            return;
        }

        String rulesJson = prefs.getString(KEY_RULES_JSON, "[]");
        JSONArray rules;
        try {
            rules = new JSONArray(rulesJson);
        } catch (Exception e) {
            dismissOverlay();
            return;
        }

        JSONObject matchedRule = null;
        for (int i = 0; i < rules.length(); i++) {
            JSONObject rule = rules.optJSONObject(i);
            if (rule != null && rule.optBoolean("enabled", false)) {
                if (fgPkg.equals(rule.optString("packageName", ""))) {
                    matchedRule = rule;
                    break;
                }
            }
        }

        if (matchedRule == null) {
            dismissOverlay();
            return;
        }

        long now = System.currentTimeMillis();
        if (hasActiveOverride(prefs, fgPkg, now)) {
            dismissOverlay();
            return;
        }

        refreshTodayMinutesIfNeeded(now);
        int usedMinutes = todayMinutesCache.containsKey(fgPkg) ? todayMinutesCache.get(fgPkg) : 0;

        String lockReason = evaluateLockReason(matchedRule, usedMinutes);
        if (lockReason == null) {
            dismissOverlay();
            return;
        }

        String appName = matchedRule.optString("appName", fgPkg);
        boolean strictMode = matchedRule.optBoolean("strictMode", false);
        showOverlay(fgPkg, appName, lockReason, strictMode);
    }

    private String detectForegroundPackage() {
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return lastForegroundPkg;

        long now = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(now - 12_000L, now);
        UsageEvents.Event event = new UsageEvents.Event();
        String latestPkg = null;
        long latestTs = 0L;

        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            int type = event.getEventType();
            if ((type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND)
                && event.getTimeStamp() >= latestTs) {
                latestTs = event.getTimeStamp();
                latestPkg = event.getPackageName();
            }
        }

        if (latestPkg != null) {
            lastForegroundPkg = latestPkg;
            return latestPkg;
        }

        if (lastForegroundPkg != null) {
            return lastForegroundPkg;
        }

        List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 60_000L, now);
        if (stats != null) {
            long maxUsed = 0L;
            for (UsageStats s : stats) {
                if (s.getLastTimeUsed() > maxUsed) {
                    maxUsed = s.getLastTimeUsed();
                    lastForegroundPkg = s.getPackageName();
                }
            }
        }
        return lastForegroundPkg;
    }

    private void refreshTodayMinutesIfNeeded(long now) {
        if (now - lastUsageRefreshMs < USAGE_REFRESH_INTERVAL_MS) {
            return;
        }
        lastUsageRefreshMs = now;
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return;

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long startOfDay = cal.getTimeInMillis();

        Map<String, Long> activeStart = new HashMap<>();
        Map<String, Long> totalMs = new HashMap<>();

        UsageEvents events = usm.queryEvents(startOfDay, now);
        UsageEvents.Event event = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            String pkg = event.getPackageName();
            if (pkg == null) continue;
            int type = event.getEventType();
            if (type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                activeStart.put(pkg, event.getTimeStamp());
            } else if (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.MOVE_TO_BACKGROUND) {
                Long start = activeStart.remove(pkg);
                if (start != null && event.getTimeStamp() > start) {
                    long prev = totalMs.containsKey(pkg) ? totalMs.get(pkg) : 0L;
                    totalMs.put(pkg, prev + (event.getTimeStamp() - start));
                }
            }
        }

        for (Map.Entry<String, Long> entry : activeStart.entrySet()) {
            long prev = totalMs.containsKey(entry.getKey()) ? totalMs.get(entry.getKey()) : 0L;
            if (now > entry.getValue()) {
                totalMs.put(entry.getKey(), prev + (now - entry.getValue()));
            }
        }

        todayMinutesCache.clear();
        for (Map.Entry<String, Long> entry : totalMs.entrySet()) {
            todayMinutesCache.put(entry.getKey(), (int) Math.round(entry.getValue() / 60000.0));
        }
    }

    private boolean hasActiveOverride(SharedPreferences prefs, String pkg, long now) {
        try {
            JSONObject obj = new JSONObject(prefs.getString(KEY_ACTIVE_OVERRIDES_JSON, "{}"));
            long expiresAt = obj.optLong(pkg, 0L);
            return expiresAt > now;
        } catch (Exception e) {
            return false;
        }
    }

    @Nullable
    private String evaluateLockReason(JSONObject rule, int usedMinutes) {
        int dailyLimit = rule.optInt("dailyLimitMinutes", 0);
        if (dailyLimit > 0 && usedMinutes >= dailyLimit) {
            return String.format(Locale.US, "Daily Rehab limit reached (%dm / %dm)", usedMinutes, dailyLimit);
        }

        JSONArray windows = rule.optJSONArray("allowedWindows");
        if (windows == null || windows.length() == 0) {
            return null;
        }

        Calendar cal = Calendar.getInstance();
        int currentMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);

        StringBuilder summary = new StringBuilder();
        boolean inWindow = false;
        for (int i = 0; i < windows.length(); i++) {
            JSONObject w = windows.optJSONObject(i);
            if (w == null) continue;
            String s = w.optString("startHHMM", "00:00");
            String e = w.optString("endHHMM", "00:00");
            if (summary.length() > 0) summary.append(", ");
            summary.append(s).append("–").append(e);

            int startMin = parseHHMM(s);
            int endMin = parseHHMM(e);
            if (startMin == endMin) {
                inWindow = true;
            } else if (startMin < endMin) {
                if (currentMin >= startMin && currentMin < endMin) inWindow = true;
            } else {
                if (currentMin >= startMin || currentMin < endMin) inWindow = true;
            }
        }

        if (!inWindow) {
            return "Outside allowed Rehab window (" + summary + ")";
        }
        return null;
    }

    private int parseHHMM(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            int h = Integer.parseInt(parts[0].trim());
            int m = Integer.parseInt(parts[1].trim());
            return h * 60 + m;
        } catch (Exception e) {
            return 0;
        }
    }

    private void showOverlay(final String pkg, final String appName, final String reason, final boolean strictMode) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            return;
        }
        if (overlayView != null && pkg.equals(currentOverlayPkg)) {
            return;
        }
        dismissOverlay();

        emergencyConfirmPending = false;
        currentOverlayPkg = pkg;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#EC0F172A"));
        root.setPadding(64, 64, 64, 64);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(56, 64, 56, 64);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#1E293B"));
        cardBg.setCornerRadius(44f);
        cardBg.setStroke(3, Color.parseColor("#38BDF8"));
        card.setBackground(cardBg);

        TextView badge = new TextView(this);
        badge.setText("QUANTRA REHAB SHIELD");
        badge.setTextColor(Color.parseColor("#38BDF8"));
        badge.setTextSize(12f);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        badge.setPadding(0, 0, 0, 20);
        card.addView(badge);

        TextView title = new TextView(this);
        title.setText(appName + " is Locked");
        title.setTextColor(Color.WHITE);
        title.setTextSize(24f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, 0, 0, 16);
        card.addView(title);

        TextView desc = new TextView(this);
        desc.setText(reason + "\n\nStay focused on your goals — this app will unlock during your scheduled Rehab window.");
        desc.setTextColor(Color.parseColor("#CBD5E1"));
        desc.setTextSize(14f);
        desc.setGravity(Gravity.CENTER);
        desc.setPadding(0, 0, 0, 40);
        card.addView(desc);

        Button backBtn = createStyledButton("Back to Quantra", "#4F46E5", Color.WHITE);
        backBtn.setOnClickListener(v -> {
            dismissOverlay();
            Intent intent = new Intent(RehabMonitorService.this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(intent);
        });
        card.addView(backBtn);

        Button homeBtn = createStyledButton("Go to Home Screen", "#334155", Color.parseColor("#E2E8F0"));
        LinearLayout.LayoutParams homeParams = (LinearLayout.LayoutParams) homeBtn.getLayoutParams();
        homeParams.topMargin = 20;
        homeBtn.setLayoutParams(homeParams);
        homeBtn.setOnClickListener(v -> {
            dismissOverlay();
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(home);
        });
        card.addView(homeBtn);

        if (!strictMode) {
            final Button overrideBtn = createStyledButton("5-Min Emergency Unlock", "#7C2D12", Color.parseColor("#FED7AA"));
            LinearLayout.LayoutParams overParams = (LinearLayout.LayoutParams) overrideBtn.getLayoutParams();
            overParams.topMargin = 28;
            overrideBtn.setLayoutParams(overParams);
            overrideBtn.setOnClickListener(v -> {
                if (!emergencyConfirmPending) {
                    emergencyConfirmPending = true;
                    overrideBtn.setText("Tap Again to Confirm 5-Min Unlock");
                    return;
                }
                grantOverride(pkg, appName, reason);
                dismissOverlay();
            });
            card.addView(overrideBtn);
        } else {
            TextView strictNote = new TextView(this);
            strictNote.setText("Strict Mode enabled — Emergency override disabled.");
            strictNote.setTextColor(Color.parseColor("#F87171"));
            strictNote.setTextSize(12f);
            strictNote.setGravity(Gravity.CENTER);
            strictNote.setPadding(0, 28, 0, 0);
            card.addView(strictNote);
        }

        root.addView(card, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            layoutType,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.CENTER;

        try {
            windowManager.addView(root, params);
            overlayView = root;
        } catch (Exception ignored) {
            overlayView = null;
            currentOverlayPkg = null;
        }
    }

    private Button createStyledButton(String text, String bgHex, int textColor) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setTextColor(textColor);
        btn.setTextSize(14f);
        btn.setAllCaps(false);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setPadding(36, 28, 36, 28);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgHex));
        bg.setCornerRadius(24f);
        btn.setBackground(bg);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btn.setLayoutParams(lp);
        return btn;
    }

    private void grantOverride(String pkg, String appName, String reason) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long expiresAt = now + 5 * 60_000L;

        try {
            JSONObject active = new JSONObject(prefs.getString(KEY_ACTIVE_OVERRIDES_JSON, "{}"));
            active.put(pkg, expiresAt);

            JSONArray logs = new JSONArray(prefs.getString(KEY_OVERRIDES_JSON, "[]"));
            JSONObject entry = new JSONObject();
            entry.put("id", "ovr_" + now);
            entry.put("packageName", pkg);
            entry.put("appName", appName);
            entry.put("timestamp", now);
            entry.put("reason", reason);
            logs.put(entry);

            prefs.edit()
                .putString(KEY_ACTIVE_OVERRIDES_JSON, active.toString())
                .putString(KEY_OVERRIDES_JSON, logs.toString())
                .apply();
        } catch (Exception ignored) {
        }
    }

    private void dismissOverlay() {
        if (overlayView != null && windowManager != null) {
            try {
                windowManager.removeView(overlayView);
            } catch (Exception ignored) {
            }
        }
        overlayView = null;
        currentOverlayPkg = null;
        emergencyConfirmPending = false;
    }
}
