package app.lifeos.commandcentre;

import android.app.Notification;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Play-Protect-safe NotificationListenerService for Quantra.
 * Reads financial/UPI payment notifications locally on-device without requesting READ_SMS.
 * Strictly ignores OTP / verification code notifications.
 */
public class QuantraNotificationListenerService extends NotificationListenerService {
    public static final String PREFS_NAME = "quantra_txn_scanner";
    public static final String KEY_PENDING = "pending_txns";
    public static final String ACTION_TXN_DETECTED = "app.lifeos.commandcentre.TXN_DETECTED";

    private static final Set<String> FINANCE_PACKAGES = new HashSet<>(Arrays.asList(
            "com.google.android.apps.nbu.paisa.user", // Google Pay
            "com.phonepe.app",                        // PhonePe
            "net.one97.paytm",                        // Paytm
            "in.org.npci.upiapp",                     // BHIM
            "com.dreamplug.androidapp",               // CRED
            "in.amazon.mShop.android.shopping",       // Amazon Pay
            "com.snapwork.hdfc",                      // HDFC
            "com.sbi.lotusintouch",                   // SBI YONO
            "com.csam.icici.bank.imobile",            // ICICI iMobile
            "com.axis.mobile",                        // Axis Mobile
            "com.msf.kbank.mobile",                   // Kotak
            "com.google.android.apps.messaging",      // Google Messages
            "com.android.messaging",                  // AOSP Messages
            "com.samsung.android.messaging"           // Samsung Messages
    ));

    private static final Pattern OTP_PATTERN = Pattern.compile(
            "\\b(otp|one\\s*time\\s*password|verification\\s*code|do\\s*not\\s*share)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern FINANCE_TEXT_PATTERN = Pattern.compile(
            "(?:₹|rs\\.?|inr)\\s*[\\d,]+.*\\b(debited|credited|paid|received|spent|withdrawn|sent|upi|utr|emi|sip)\\b" +
            "|\\b(debited|credited|paid|received|spent|withdrawn|sent)\\b.*(?:₹|rs\\.?|inr)\\s*[\\d,]+",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL
    );

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;
        String pkg = sbn.getPackageName() != null ? sbn.getPackageName() : "";

        Bundle extras = sbn.getNotification().extras;
        if (extras == null) return;

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null || textCs.length() == 0) {
            textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        }

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String body = textCs != null ? textCs.toString().trim() : "";
        String combined = (title.isEmpty() ? body : title + ": " + body).trim();

        if (combined.length() < 15) return;
        if (OTP_PATTERN.matcher(combined).find()) return;

        boolean isKnownPkg = FINANCE_PACKAGES.contains(pkg);
        boolean hasFinancialPattern = FINANCE_TEXT_PATTERN.matcher(combined).find();
        if (!hasFinancialPattern && !isKnownPkg) return;
        if (!hasFinancialPattern) return;

        enqueueAlert(getApplicationContext(), "NOTIFICATION", title.isEmpty() ? pkg : title, combined);
    }

    public static synchronized void enqueueAlert(Context ctx, String source, String sender, String rawText) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String existingStr = prefs.getString(KEY_PENDING, "[]");
            JSONArray arr = new JSONArray(existingStr);

            long now = System.currentTimeMillis();
            // Deduplicate identical alerts within 60 seconds
            for (int i = Math.max(0, arr.length() - 10); i < arr.length(); i++) {
                JSONObject prev = arr.optJSONObject(i);
                if (prev != null && rawText.equals(prev.optString("rawText"))
                        && (now - prev.optLong("timestamp", 0)) < 60_000L) {
                    return;
                }
            }

            JSONObject item = new JSONObject();
            item.put("id", source.toLowerCase() + "_" + now + "_" + (int) (Math.random() * 1000));
            item.put("source", source);
            item.put("sender", sender);
            item.put("rawText", rawText);
            item.put("timestamp", now);
            arr.put(item);

            // Cap stored queue at 100 entries
            if (arr.length() > 100) {
                JSONArray trimmed = new JSONArray();
                for (int i = arr.length() - 100; i < arr.length(); i++) {
                    trimmed.put(arr.get(i));
                }
                arr = trimmed;
            }

            prefs.edit().putString(KEY_PENDING, arr.toString()).apply();

            Intent broadcast = new Intent(ACTION_TXN_DETECTED);
            broadcast.setPackage(ctx.getPackageName());
            broadcast.putExtra("rawText", rawText);
            broadcast.putExtra("sender", sender);
            broadcast.putExtra("source", source);
            broadcast.putExtra("timestamp", now);
            ctx.sendBroadcast(broadcast);
        } catch (Exception ignored) {
        }
    }
}
