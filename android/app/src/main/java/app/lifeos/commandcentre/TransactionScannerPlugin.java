package app.lifeos.commandcentre;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

@CapacitorPlugin(name = "TransactionScanner")
public class TransactionScannerPlugin extends Plugin {
    private BroadcastReceiver txnReceiver;

    @Override
    public void load() {
        super.load();
        txnReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                JSObject payload = new JSObject();
                payload.put("rawText", intent.getStringExtra("rawText"));
                payload.put("sender", intent.getStringExtra("sender"));
                payload.put("source", intent.getStringExtra("source"));
                payload.put("timestamp", intent.getLongExtra("timestamp", System.currentTimeMillis()));
                notifyListeners("onTransactionDetected", payload);
            }
        };
        IntentFilter filter = new IntentFilter(QuantraNotificationListenerService.ACTION_TXN_DETECTED);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(txnReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(txnReceiver, filter);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (txnReceiver != null) {
            try {
                getContext().unregisterReceiver(txnReceiver);
            } catch (Exception ignored) {
            }
            txnReceiver = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isNotificationAccessGranted(PluginCall call) {
        String pkgName = getContext().getPackageName();
        String flat = Settings.Secure.getString(
                getContext().getContentResolver(),
                "enabled_notification_listeners"
        );
        boolean granted = false;
        if (!TextUtils.isEmpty(flat)) {
            String[] names = flat.split(":");
            for (String name : names) {
                ComponentName cn = ComponentName.unflattenFromString(name);
                if (cn != null && TextUtils.equals(pkgName, cn.getPackageName())) {
                    granted = true;
                    break;
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open Notification Access settings", e);
        }
    }

    @PluginMethod
    public void checkSmsPermission(PluginCall call) {
        // Play-Protect-safe: we intentionally never request READ_SMS
        JSObject ret = new JSObject();
        ret.put("granted", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestSmsPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPendingTransactions(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                    QuantraNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );
            String raw = prefs.getString(QuantraNotificationListenerService.KEY_PENDING, "[]");
            JSONArray jsonArr = new JSONArray(raw);
            JSArray jsArr = JSArray.from(jsonArr);
            JSObject ret = new JSObject();
            ret.put("transactions", jsArr);
            ret.put("count", jsonArr.length());
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("transactions", new JSArray());
            ret.put("count", 0);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void clearPendingTransactions(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(
                QuantraNotificationListenerService.PREFS_NAME,
                Context.MODE_PRIVATE
        );
        prefs.edit().putString(QuantraNotificationListenerService.KEY_PENDING, "[]").apply();
        JSObject ret = new JSObject();
        ret.put("cleared", true);
        call.resolve(ret);
    }
}
