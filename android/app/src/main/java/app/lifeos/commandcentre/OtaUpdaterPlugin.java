package app.lifeos.commandcentre;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.system.Os;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "OtaUpdater")
public class OtaUpdaterPlugin extends Plugin {
    private static final String TAG = "QuantraOTA";
    public static final String PREFS_NAME = "quantra_ota_prefs";
    public static final String KEY_ACTIVE_VERSION = "ota_active_version";
    public static final String KEY_PENDING_VERSION = "ota_pending_version";
    public static final String KEY_LAST_GOOD_VERSION = "ota_last_good_version";
    public static final String KEY_LAST_CHECKED_AT = "ota_last_checked_at";

    public static final String BUNDLED_VERSION = "1.9.0";
    public static final String DEFAULT_MANIFEST_URL =
        "https://raw.githubusercontent.com/varunst26official-alt/Quantra-Life-OS-/main/ota/manifest.json";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    /**
     * Resolves the active OTA web bundle directory on startup, with automatic rollback
     * if a previously pending OTA version failed to call notifyAppReady().
     */
    public static String resolveActiveOtaPath(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String active = prefs.getString(KEY_ACTIVE_VERSION, null);
        String pending = prefs.getString(KEY_PENDING_VERSION, null);
        String lastGood = prefs.getString(KEY_LAST_GOOD_VERSION, null);

        if (pending != null && !pending.isEmpty()) {
            Log.w(TAG, "Pending OTA version " + pending + " did not confirm ready; rolling back to " + lastGood);
            active = lastGood;
            prefs.edit()
                .putString(KEY_ACTIVE_VERSION, lastGood)
                .remove(KEY_PENDING_VERSION)
                .apply();
        }

        if (active == null || active.isEmpty()) {
            return null;
        }

        File otaDir = new File(new File(ctx.getFilesDir(), "ota_bundles"), active);
        File indexFile = new File(otaDir, "index.html");
        if (indexFile.exists() && indexFile.isFile()) {
            return otaDir.getAbsolutePath();
        }
        return null;
    }

    @PluginMethod
    public void getOtaStatus(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String active = prefs.getString(KEY_ACTIVE_VERSION, null);
        String pending = prefs.getString(KEY_PENDING_VERSION, null);
        long lastCheckedAt = prefs.getLong(KEY_LAST_CHECKED_AT, 0L);

        JSObject ret = new JSObject();
        ret.put("bundledVersion", BUNDLED_VERSION);
        ret.put("activeOtaVersion", active != null ? active : "");
        ret.put("currentVersion", (active != null && !active.isEmpty()) ? active : BUNDLED_VERSION);
        ret.put("pendingVersion", pending != null ? pending : "");
        ret.put("manifestUrl", DEFAULT_MANIFEST_URL);
        ret.put("lastCheckedAt", lastCheckedAt);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyAppReady(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String active = prefs.getString(KEY_ACTIVE_VERSION, null);
        SharedPreferences.Editor editor = prefs.edit().remove(KEY_PENDING_VERSION);
        if (active != null && !active.isEmpty()) {
            editor.putString(KEY_LAST_GOOD_VERSION, active);
        }
        editor.apply();

        JSObject ret = new JSObject();
        ret.put("confirmed", true);
        ret.put("currentVersion", (active != null && !active.isEmpty()) ? active : BUNDLED_VERSION);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkForUpdate(PluginCall call) {
        final String manifestUrl = call.getString("manifestUrl", DEFAULT_MANIFEST_URL);
        executor.execute(() -> {
            try {
                String jsonStr = fetchString(manifestUrl);
                JSONObject manifest = new JSONObject(jsonStr);
                String remoteVersion = manifest.optString("version", "").trim();
                String bundleUrl = manifest.optString("bundleUrl", "").trim();
                String sha256 = manifest.optString("sha256", "").trim();
                String notes = manifest.optString("notes", "");
                long sizeBytes = manifest.optLong("sizeBytes", 0L);

                SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String active = prefs.getString(KEY_ACTIVE_VERSION, null);
                String currentVersion = (active != null && !active.isEmpty()) ? active : BUNDLED_VERSION;
                prefs.edit().putLong(KEY_LAST_CHECKED_AT, System.currentTimeMillis()).apply();

                boolean updateAvailable =
                    !remoteVersion.isEmpty() &&
                    !bundleUrl.isEmpty() &&
                    compareSemver(remoteVersion, currentVersion) > 0;

                JSObject ret = new JSObject();
                ret.put("updateAvailable", updateAvailable);
                ret.put("currentVersion", currentVersion);
                ret.put("remoteVersion", remoteVersion);
                ret.put("bundleUrl", bundleUrl);
                ret.put("sha256", sha256);
                ret.put("notes", notes);
                ret.put("sizeBytes", sizeBytes);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("OTA manifest check failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void downloadAndApplyUpdate(PluginCall call) {
        final String bundleUrl = call.getString("bundleUrl", "");
        final String version = call.getString("version", "");
        final String expectedSha256 = call.getString("sha256", "");

        if (bundleUrl == null || bundleUrl.isEmpty() || version == null || version.isEmpty()) {
            call.reject("bundleUrl and version are required");
            return;
        }

        executor.execute(() -> {
            Context ctx = getContext();
            File zipFile = new File(ctx.getCacheDir(), "quantra_ota_" + version + ".zip");
            File bundlesRoot = new File(ctx.getFilesDir(), "ota_bundles");
            File targetDir = new File(bundlesRoot, version);

            try {
                downloadFile(bundleUrl, zipFile);

                if (expectedSha256 != null && !expectedSha256.isEmpty()) {
                    String actualSha = computeSha256(zipFile);
                    if (!actualSha.equalsIgnoreCase(expectedSha256.trim())) {
                        zipFile.delete();
                        call.reject("OTA checksum mismatch. Expected " + expectedSha256 + " got " + actualSha);
                        return;
                    }
                }

                if (targetDir.exists()) {
                    deleteRecursively(targetDir);
                }
                if (!targetDir.mkdirs() && !targetDir.exists()) {
                    throw new IOException("Could not create OTA directory");
                }

                unzipSafely(zipFile, targetDir);
                zipFile.delete();

                File indexFile = new File(targetDir, "index.html");
                if (!indexFile.exists()) {
                    deleteRecursively(targetDir);
                    throw new IOException("OTA bundle missing index.html");
                }

                // Link static AI models / WASM assets from APK so 160MB AI models aren't re-downloaded
                linkSharedAiAssets(ctx, targetDir);

                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                    .putString(KEY_PENDING_VERSION, version)
                    .putString(KEY_ACTIVE_VERSION, version)
                    .apply();

                JSObject ret = new JSObject();
                ret.put("applied", true);
                ret.put("version", version);
                call.resolve(ret);

                if (getActivity() != null && getBridge() != null) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            getBridge().setServerBasePath(targetDir.getAbsolutePath());
                        } catch (Exception e) {
                            Log.e(TAG, "Failed to switch server base path", e);
                        }
                    });
                }
            } catch (Exception e) {
                if (zipFile.exists()) zipFile.delete();
                call.reject("OTA apply failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void rollbackToBundled(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .remove(KEY_ACTIVE_VERSION)
            .remove(KEY_PENDING_VERSION)
            .remove(KEY_LAST_GOOD_VERSION)
            .apply();

        JSObject ret = new JSObject();
        ret.put("rolledBack", true);
        call.resolve(ret);

        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().recreate());
        }
    }

    private void linkSharedAiAssets(Context ctx, File targetDir) {
        try {
            File sharedDir = new File(ctx.getFilesDir(), "ota_shared");
            AssetManager am = ctx.getAssets();
            String[] staticDirs = new String[]{"ort", "models", "tesseract"};

            for (String dirName : staticDirs) {
                File sharedSub = new File(sharedDir, dirName);
                if (!sharedSub.exists()) {
                    copyAssetTree(am, "public/" + dirName, sharedSub);
                }
                File linkTarget = new File(targetDir, dirName);
                if (!linkTarget.exists() && sharedSub.exists()) {
                    try {
                        Os.symlink(sharedSub.getAbsolutePath(), linkTarget.getAbsolutePath());
                    } catch (Exception ignored) {
                    }
                }
            }

            // Also symlink any *.wasm files inside assets/public/assets/
            File sharedAssets = new File(sharedDir, "assets");
            if (!sharedAssets.exists()) sharedAssets.mkdirs();
            String[] bundledAssets = am.list("public/assets");
            if (bundledAssets != null) {
                File targetAssets = new File(targetDir, "assets");
                if (!targetAssets.exists()) targetAssets.mkdirs();
                for (String name : bundledAssets) {
                    if (name.endsWith(".wasm")) {
                        File sharedWasm = new File(sharedAssets, name);
                        if (!sharedWasm.exists()) {
                            copyAssetFile(am, "public/assets/" + name, sharedWasm);
                        }
                        File targetWasm = new File(targetAssets, name);
                        if (!targetWasm.exists() && sharedWasm.exists()) {
                            try {
                                Os.symlink(sharedWasm.getAbsolutePath(), targetWasm.getAbsolutePath());
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Non-fatal warning linking shared AI assets: " + e.getMessage());
        }
    }

    private void copyAssetTree(AssetManager am, String assetPath, File dest) throws IOException {
        String[] children = am.list(assetPath);
        if (children == null || children.length == 0) {
            copyAssetFile(am, assetPath, dest);
            return;
        }
        if (!dest.exists()) dest.mkdirs();
        for (String child : children) {
            copyAssetTree(am, assetPath + "/" + child, new File(dest, child));
        }
    }

    private void copyAssetFile(AssetManager am, String assetPath, File dest) throws IOException {
        if (dest.getParentFile() != null && !dest.getParentFile().exists()) {
            dest.getParentFile().mkdirs();
        }
        try (InputStream in = am.open(assetPath);
             FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[16384];
            int len;
            while ((len = in.read(buf)) > 0) {
                out.write(buf, 0, len);
            }
        }
    }

    private String fetchString(String urlStr) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(10000);
        conn.setRequestProperty("Cache-Control", "no-cache");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new IOException("HTTP " + code);
        }
        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) != -1) {
                baos.write(buf, 0, len);
            }
            return baos.toString(StandardCharsets.UTF_8.name());
        } finally {
            conn.disconnect();
        }
    }

    private void downloadFile(String urlStr, File dest) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new IOException("HTTP " + code);
        }
        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[16384];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
        } finally {
            conn.disconnect();
        }
    }

    private String computeSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[16384];
            int len;
            while ((len = in.read(buf)) != -1) {
                digest.update(buf, 0, len);
            }
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : digest.digest()) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }

    private void unzipSafely(File zipFile, File targetDir) throws IOException {
        String canonicalRoot = targetDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buf = new byte[16384];
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(targetDir, entry.getName());
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalRoot)) {
                    throw new SecurityException("Blocked unsafe zip path: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    outFile.mkdirs();
                } else {
                    if (outFile.getParentFile() != null && !outFile.getParentFile().exists()) {
                        outFile.getParentFile().mkdirs();
                    }
                    try (BufferedOutputStream bos = new BufferedOutputStream(new FileOutputStream(outFile))) {
                        int len;
                        while ((len = zis.read(buf)) > 0) {
                            bos.write(buf, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private void deleteRecursively(File file) {
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursively(c);
            }
        }
        file.delete();
    }

    private int compareSemver(String a, String b) {
        String[] pa = a.replaceAll("[^0-9.]", "").split("\\.");
        String[] pb = b.replaceAll("[^0-9.]", "").split("\\.");
        int max = Math.max(pa.length, pb.length);
        for (int i = 0; i < max; i++) {
            int na = i < pa.length && !pa[i].isEmpty() ? Integer.parseInt(pa[i]) : 0;
            int nb = i < pb.length && !pb[i].isEmpty() ? Integer.parseInt(pb[i]) : 0;
            if (na != nb) return Integer.compare(na, nb);
        }
        return 0;
    }
}
