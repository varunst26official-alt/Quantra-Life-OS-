package app.lifeos.commandcentre;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;

@CapacitorPlugin(name = "ScreenMonitor")
public class ScreenMonitorPlugin extends Plugin {

    private static class AppAggregate {
        String packageName;
        String appName;
        long totalMs = 0L;
        int launchCount = 0;
        long longestSessionMs = 0L;
        long morningMs = 0L;
        long afternoonMs = 0L;
        long eveningMs = 0L;
        long lateNightMs = 0L;
        long lastUsedTs = 0L;

        AppAggregate(String packageName, String appName) {
            this.packageName = packageName;
            this.appName = appName;
        }
    }

    @PluginMethod
    public void isUsageAccessGranted(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageStatsPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            ret.put("opened", true);
        } catch (Exception e) {
            ret.put("opened", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void isOverlayPermissionGranted(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext());
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            ret.put("opened", true);
        } catch (Exception e) {
            ret.put("opened", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getTodayAppUsage(PluginCall call) {
        Context ctx = getContext();
        JSArray appsArray = new JSArray();

        if (!hasUsageStatsPermission(ctx)) {
            JSObject ret = new JSObject();
            ret.put("apps", appsArray);
            call.resolve(ret);
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) {
            JSObject ret = new JSObject();
            ret.put("apps", appsArray);
            call.resolve(ret);
            return;
        }

        long now = System.currentTimeMillis();
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long startOfDay = cal.getTimeInMillis();

        PackageManager pm = ctx.getPackageManager();
        String selfPkg = ctx.getPackageName();

        Map<String, Long> activeStart = new HashMap<>();
        Map<String, AppAggregate> aggregates = new HashMap<>();

        UsageEvents events = usm.queryEvents(startOfDay, now);
        UsageEvents.Event event = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            String pkg = event.getPackageName();
            if (pkg == null || pkg.equals(selfPkg) || pkg.equals("com.android.systemui") || pkg.equals("android")) {
                continue;
            }
            int type = event.getEventType();
            long ts = event.getTimeStamp();

            if (type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                AppAggregate agg = getOrCreate(aggregates, pm, pkg);
                agg.launchCount += 1;
                if (ts > agg.lastUsedTs) agg.lastUsedTs = ts;
                activeStart.put(pkg, ts);
            } else if (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.MOVE_TO_BACKGROUND) {
                Long start = activeStart.remove(pkg);
                if (start != null && ts > start) {
                    AppAggregate agg = getOrCreate(aggregates, pm, pkg);
                    addSession(agg, start, ts);
                }
            }
        }

        for (Map.Entry<String, Long> entry : activeStart.entrySet()) {
            String pkg = entry.getKey();
            Long start = entry.getValue();
            if (start != null && now > start) {
                AppAggregate agg = getOrCreate(aggregates, pm, pkg);
                addSession(agg, start, now);
            }
        }

        for (AppAggregate agg : aggregates.values()) {
            long totalMin = Math.round(agg.totalMs / 60000.0);
            if (totalMin <= 0 && agg.launchCount <= 0) continue;

            JSObject obj = new JSObject();
            obj.put("packageName", agg.packageName);
            obj.put("appName", agg.appName);
            obj.put("totalMinutes", totalMin);
            obj.put("launchCount", Math.max(1, agg.launchCount));
            obj.put("longestSessionMinutes", Math.max(1, Math.round(agg.longestSessionMs / 60000.0)));
            obj.put("morningMinutes", Math.round(agg.morningMs / 60000.0));
            obj.put("afternoonMinutes", Math.round(agg.afternoonMs / 60000.0));
            obj.put("eveningMinutes", Math.round(agg.eveningMs / 60000.0));
            obj.put("lateNightMinutes", Math.round(agg.lateNightMs / 60000.0));
            obj.put("lastUsedTimestamp", agg.lastUsedTs > 0 ? agg.lastUsedTs : now);
            String iconDataUrl = getAppIconDataUrl(pm, agg.packageName);
            if (iconDataUrl != null) {
                obj.put("iconDataUrl", iconDataUrl);
            }
            appsArray.put(obj);
        }

        JSObject ret = new JSObject();
        ret.put("apps", appsArray);
        call.resolve(ret);
    }

    @PluginMethod
    public void syncRehabRules(PluginCall call) {
        String rulesJson = call.getString("rulesJson", "[]");
        boolean serviceEnabled = Boolean.TRUE.equals(call.getBoolean("serviceEnabled", false));

        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(RehabMonitorService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(RehabMonitorService.KEY_RULES_JSON, rulesJson)
            .putBoolean(RehabMonitorService.KEY_SERVICE_ENABLED, serviceEnabled)
            .apply();

        Intent serviceIntent = new Intent(ctx, RehabMonitorService.class);
        if (serviceEnabled) {
            ContextCompat.startForegroundService(ctx, serviceIntent);
        } else {
            ctx.stopService(serviceIntent);
        }

        JSObject ret = new JSObject();
        ret.put("synced", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getOverrideLogs(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(RehabMonitorService.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(RehabMonitorService.KEY_OVERRIDES_JSON, "[]");
        JSArray logs = new JSArray();
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item != null) {
                    JSObject js = new JSObject();
                    js.put("id", item.optString("id"));
                    js.put("packageName", item.optString("packageName"));
                    js.put("appName", item.optString("appName"));
                    js.put("timestamp", item.optLong("timestamp"));
                    js.put("reason", item.optString("reason"));
                    logs.put(js);
                }
            }
        } catch (Exception ignored) {
        }

        JSObject ret = new JSObject();
        ret.put("logs", logs);
        call.resolve(ret);
    }

    private AppAggregate getOrCreate(Map<String, AppAggregate> map, PackageManager pm, String pkg) {
        AppAggregate existing = map.get(pkg);
        if (existing != null) return existing;

        String label = pkg;
        try {
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence cs = pm.getApplicationLabel(info);
            if (cs != null && cs.length() > 0) {
                label = cs.toString();
            }
        } catch (Exception ignored) {
        }
        AppAggregate created = new AppAggregate(pkg, label);
        map.put(pkg, created);
        return created;
    }

    private String getAppIconDataUrl(PackageManager pm, String pkg) {
        try {
            Drawable drawable = pm.getApplicationIcon(pkg);
            Bitmap bitmap;
            if (drawable instanceof BitmapDrawable && ((BitmapDrawable) drawable).getBitmap() != null) {
                Bitmap src = ((BitmapDrawable) drawable).getBitmap();
                bitmap = Bitmap.createScaledBitmap(src, 64, 64, true);
            } else {
                bitmap = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
                drawable.draw(canvas);
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, baos);
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/png;base64," + b64;
        } catch (Exception e) {
            return null;
        }
    }

    private void addSession(AppAggregate agg, long startMs, long endMs) {
        long duration = endMs - startMs;
        if (duration <= 0) return;
        agg.totalMs += duration;
        if (duration > agg.longestSessionMs) {
            agg.longestSessionMs = duration;
        }
        if (endMs > agg.lastUsedTs) {
            agg.lastUsedTs = endMs;
        }

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(startMs);
        int hour = cal.get(Calendar.HOUR_OF_DAY);
        if (hour >= 6 && hour <= 11) {
            agg.morningMs += duration;
        } else if (hour >= 12 && hour <= 16) {
            agg.afternoonMs += duration;
        } else if (hour >= 17 && hour <= 20) {
            agg.eveningMs += duration;
        } else {
            agg.lateNightMs += duration;
        }
    }

    private boolean hasUsageStatsPermission(Context ctx) {
        AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        } else {
            mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }
}
