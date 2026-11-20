package app.lifeos.commandcentre;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.UserRecoverableAuthException;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "GoogleDriveAuth")
public class GoogleDriveAuthPlugin extends Plugin {
    private static final String TAG = "GoogleDriveAuthPlugin";
    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
    private static final String OAUTH_SCOPE_STRING = "oauth2:" + DRIVE_SCOPE;

    private Account lastSelectedAccount = null;

    @PluginMethod
    public void checkEnvironment(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            boolean hasPlayServices = false;
            try {
                pm.getPackageInfo("com.google.android.gms", 0);
                hasPlayServices = true;
            } catch (PackageManager.NameNotFoundException ignored) {
                hasPlayServices = false;
            }

            int accountCount = 0;
            String suggestedEmail = null;
            try {
                AccountManager am = AccountManager.get(getContext());
                Account[] accounts = am.getAccountsByType("com.google");
                accountCount = accounts != null ? accounts.length : 0;
                if (accountCount > 0 && accounts[0].name != null) {
                    suggestedEmail = accounts[0].name;
                }
            } catch (SecurityException se) {
                Log.w(TAG, "AccountManager read skipped", se);
            }

            JSObject ret = new JSObject();
            ret.put("hasGooglePlayServices", hasPlayServices);
            ret.put("deviceAccountCount", accountCount);
            if (suggestedEmail != null) {
                ret.put("suggestedEmail", suggestedEmail);
            }
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "checkEnvironment failed", e);
            call.reject("Failed to inspect Google environment: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void signInWithGoogle(PluginCall call) {
        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
                .requestScopes(new Scope(DRIVE_SCOPE))
                .build();

            GoogleSignInClient client = GoogleSignIn.getClient(getActivity(), gso);
            // Sign out first only if needed to always let user pick their preferred Google account
            client.signOut().addOnCompleteListener(task -> {
                Intent signInIntent = client.getSignInIntent();
                startActivityForResult(call, signInIntent, "handleGoogleSignInResult");
            });
        } catch (Exception e) {
            Log.e(TAG, "signInWithGoogle failed", e);
            call.reject("Failed to start Google Sign-In: " + e.getMessage(), e);
        }
    }

    @ActivityCallback
    private void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getData() == null) {
            Log.w(TAG, "GoogleSignIn returned null data (resultCode=" + result.getResultCode() + "), falling back to system Google account picker");
            launchSystemAccountPicker(call);
            return;
        }

        try {
            GoogleSignInAccount account = GoogleSignIn
                .getSignedInAccountFromIntent(result.getData())
                .getResult(ApiException.class);

            if (account == null || account.getAccount() == null) {
                launchSystemAccountPicker(call);
                return;
            }

            lastSelectedAccount = account.getAccount();
            fetchAccessTokenAsync(call, account.getAccount(), account.getEmail(), account.getDisplayName());
        } catch (ApiException e) {
            Log.w(TAG, "GoogleSignIn ApiException status=" + e.getStatusCode() + ", falling back to system Google account picker", e);
            launchSystemAccountPicker(call);
        }
    }

    private void launchSystemAccountPicker(PluginCall call) {
        try {
            Intent pickerIntent = AccountManager.newChooseAccountIntent(
                null,
                null,
                new String[]{"com.google"},
                null,
                null,
                null,
                null
            );
            startActivityForResult(call, pickerIntent, "handleAccountPickerResult");
        } catch (Exception e) {
            Log.e(TAG, "System Google account picker failed", e);
            call.reject("Google Sign-In was cancelled or unavailable: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleAccountPickerResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Google Sign-In was cancelled.");
            return;
        }
        String accountName = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        String accountType = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_TYPE);
        if (accountName == null || accountName.isEmpty()) {
            call.reject("No Google account selected.");
            return;
        }
        Account account = new Account(accountName, accountType != null && !accountType.isEmpty() ? accountType : "com.google");
        lastSelectedAccount = account;
        fetchAccessTokenAsync(call, account, accountName, null);
    }

    @ActivityCallback
    private void handleConsentResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.reject("Google Drive permission was denied.");
            return;
        }
        if (lastSelectedAccount == null) {
            call.reject("No Google account selected.");
            return;
        }
        fetchAccessTokenAsync(call, lastSelectedAccount, lastSelectedAccount.name, null);
    }

    private void fetchAccessTokenAsync(
        PluginCall call,
        Account account,
        String email,
        String displayName
    ) {
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                String token = GoogleAuthUtil.getToken(getContext(), account, OAUTH_SCOPE_STRING);
                JSObject ret = new JSObject();
                ret.put("accessToken", token);
                ret.put("expiresIn", 3300);
                ret.put("refreshToken", account.name); // Account name used for silent re-fetch via GoogleAuthUtil
                if (email != null) ret.put("email", email);
                if (displayName != null) ret.put("displayName", displayName);
                call.resolve(ret);
            } catch (UserRecoverableAuthException recoverable) {
                Intent consentIntent = recoverable.getIntent();
                if (consentIntent != null) {
                    getActivity().runOnUiThread(() ->
                        startActivityForResult(call, consentIntent, "handleConsentResult")
                    );
                } else {
                    call.reject("Google Drive consent required.");
                }
            } catch (Exception e) {
                Log.e(TAG, "GoogleAuthUtil.getToken failed", e);
                call.reject("Failed to get Google Drive token: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void refreshAccessToken(PluginCall call) {
        String accountEmail = call.getString("refreshToken");
        if (accountEmail == null || accountEmail.isEmpty()) {
            call.reject("Account email is required to refresh token.");
            return;
        }
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                Account account = new Account(accountEmail, "com.google");
                String token = GoogleAuthUtil.getToken(getContext(), account, OAUTH_SCOPE_STRING);
                JSObject ret = new JSObject();
                ret.put("accessToken", token);
                ret.put("expiresIn", 3300);
                call.resolve(ret);
            } catch (Exception e) {
                Log.e(TAG, "Token refresh failed", e);
                call.reject("Failed to refresh Google token: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void openOAuthBrowser(PluginCall call) {
        String authUrl = call.getString("authUrl");
        if (authUrl == null || authUrl.isEmpty()) {
            call.reject("authUrl is required");
            return;
        }
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(authUrl));
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(browserIntent);

            JSObject ret = new JSObject();
            ret.put("launched", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to launch browser: " + e.getMessage(), e);
        }
    }
}
