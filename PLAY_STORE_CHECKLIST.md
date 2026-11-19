# Google Play Store Release Checklist (`app.quantra.standalone`)

## Build Outputs
* **Play Console Bundle (Required):** `Quantra-Standalone.aab` (`android/app/build/outputs/bundle/release/app-release.aab`)
* **Test APK:** `Quantra-Standalone.apk` (`android/app/build/outputs/apk/release/app-release.apk`)
* **Package ID:** `app.quantra.standalone` (`versionCode: 1`, `versionName: 1.0.0`, `targetSdkVersion: 34`)

## Play Console Setup Steps
1. **Store Listing Assets:**
   * App Icon: `512 × 512 px` PNG
   * Feature Graphic: `1024 × 500 px` PNG/JPEG
   * Phone Screenshots: 2–8 screenshots (`16:9` or `9:16`)
2. **Privacy Policy URL:**
   * Host `PRIVACY_POLICY.md` (e.g. on free GitHub Pages) and paste the URL into **Play Console → App Content → Privacy Policy** and **Google Cloud Console → OAuth Consent Screen**.
3. **Data Safety Form (Play Console):**
   * *Does your app collect or share any required user data?* → **No** (all user data stays on-device or in the user's private Google Drive `appDataFolder`).
4. **Google OAuth Client ID (Android):**
   * Register the **release keystore SHA-1** fingerprint of `app.quantra.standalone` in Google Cloud Console for the new `app.quantra.standalone` package ID so Google Drive Sign-In works in the Play Store release build.
5. **Upload `Quantra-Standalone.aab`:**
   * Upload to **Internal Testing** first (verify Google Drive login + local vault on a physical device), then promote to **Production**.
