package app.lifeos.commandcentre;

import android.os.Environment;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "LocalVault")
public class LocalVaultPlugin extends Plugin {
    private static final String TAG = "LocalVaultPlugin";
    private static final String VAULT_DIR = "quantra_vaults";

    private File getVaultFile(String key) {
        String safeKey = key.replaceAll("[^a-zA-Z0-9_-]", "_");
        File dir = new File(getContext().getFilesDir(), VAULT_DIR);
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return new File(dir, safeKey + ".json");
    }

    @PluginMethod
    public void writeVault(PluginCall call) {
        String key = call.getString("key");
        String data = call.getString("data");
        if (key == null || data == null) {
            call.reject("key and data are required");
            return;
        }
        try {
            File file = getVaultFile(key);
            try (FileOutputStream fos = new FileOutputStream(file, false)) {
                fos.write(data.getBytes(StandardCharsets.UTF_8));
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", file.getAbsolutePath());
            ret.put("sizeBytes", file.length());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "writeVault failed", e);
            call.reject("Failed to write vault: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void readVault(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            File file = getVaultFile(key);
            if (!file.exists()) {
                JSObject ret = new JSObject();
                ret.put("exists", false);
                call.resolve(ret);
                return;
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8)
            )) {
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line).append('\n');
                }
            }
            JSObject ret = new JSObject();
            ret.put("exists", true);
            ret.put("data", sb.toString().trim());
            ret.put("sizeBytes", file.length());
            ret.put("updatedAt", file.lastModified());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "readVault failed", e);
            call.reject("Failed to read vault: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void deleteVault(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            File file = getVaultFile(key);
            boolean deleted = !file.exists() || file.delete();
            JSObject ret = new JSObject();
            ret.put("deleted", deleted);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "deleteVault failed", e);
            call.reject("Failed to delete vault: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void statVault(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            File file = getVaultFile(key);
            JSObject ret = new JSObject();
            ret.put("exists", file.exists());
            ret.put("path", file.getAbsolutePath());
            ret.put("sizeBytes", file.exists() ? file.length() : 0);
            ret.put("updatedAt", file.exists() ? file.lastModified() : 0);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to stat vault: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void exportBackup(PluginCall call) {
        String fileName = call.getString("fileName");
        String data = call.getString("data");
        if (fileName == null || data == null) {
            call.reject("fileName and data are required");
            return;
        }
        try {
            File baseDir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
            if (baseDir == null) {
                baseDir = getContext().getFilesDir();
            }
            File backupDir = new File(baseDir, "QuantraBackups");
            if (!backupDir.exists()) {
                backupDir.mkdirs();
            }
            File outFile = new File(backupDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                fos.write(data.getBytes(StandardCharsets.UTF_8));
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", outFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "exportBackup failed", e);
            call.reject("Failed to export backup: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void listVaults(PluginCall call) {
        try {
            File dir = new File(getContext().getFilesDir(), VAULT_DIR);
            JSArray vaults = new JSArray();
            if (dir.exists() && dir.isDirectory()) {
                File[] files = dir.listFiles((d, name) -> name.endsWith(".json"));
                if (files != null) {
                    for (File f : files) {
                        JSObject item = new JSObject();
                        String rawName = f.getName();
                        String key = rawName.substring(0, rawName.length() - 5);
                        item.put("key", key);
                        item.put("sizeBytes", f.length());
                        item.put("updatedAt", f.lastModified());

                        // Peek lightweight metadata (folderName, displayName) from file
                        try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8)
                        )) {
                            StringBuilder sb = new StringBuilder();
                            char[] buf = new char[1024];
                            int read = reader.read(buf);
                            if (read > 0) {
                                sb.append(buf, 0, read);
                                String head = sb.toString();
                                String folderMatch = extractJsonField(head, "folderName");
                                String userMatch = extractJsonField(head, "userDisplayName");
                                String emailMatch = extractJsonField(head, "userEmail");
                                if (folderMatch != null) item.put("folderName", folderMatch);
                                if (userMatch != null) item.put("displayName", userMatch);
                                if (emailMatch != null) item.put("userEmail", emailMatch);
                            }
                        } catch (Exception ignored) {}

                        vaults.put(item);
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("vaults", vaults);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "listVaults failed", e);
            call.reject("Failed to list vaults: " + e.getMessage(), e);
        }
    }

    private String extractJsonField(String jsonHead, String fieldName) {
        String token = "\"" + fieldName + "\":\"";
        int idx = jsonHead.indexOf(token);
        if (idx < 0) return null;
        int start = idx + token.length();
        int end = jsonHead.indexOf("\"", start);
        if (end < 0) return null;
        return jsonHead.substring(start, end);
    }
}
