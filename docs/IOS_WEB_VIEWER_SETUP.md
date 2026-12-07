# Quantra iOS Web-Viewer Setup (Zero-Rebuild Web Updates)

## How It Works
- **Android Standalone (`capacitor.config.ts` default):** Uses `webDir: 'dist'` with `appId: 'app.quantra.standalone'` (unchanged).
- **iOS Web-Viewer (`CAPACITOR_WEB_VIEWER=true`):** Configures Capacitor's `server.url` to load **`https://lifeos-command-centre.vercel.app`** inside iOS `WKWebView` (`appId: 'app.quantra.webviewer'`).
- **Zero-Rebuild Updates:** Whenever you push React/UI/API changes to `main` and Vercel deploys, the iOS app reflects those changes automatically on next open/refresh without rebuilding in Xcode.

## Option A — Build on a Mac with Xcode
```bash
npm install
npm run build
CAPACITOR_WEB_VIEWER=true npx cap add ios
CAPACITOR_WEB_VIEWER=true npx cap sync ios
npx cap open ios
```
Then select your Apple Developer Team in Xcode → **Signing & Capabilities** and run on your iPhone or archive for TestFlight.

## Option B — Generate the iOS Project from Windows via GitHub Actions
1. Go to GitHub → **Actions** → **iOS Web-Viewer Build (macOS)** → **Run workflow**.
2. Download the `quantra-ios-webviewer-project` artifact (contains the ready-to-sign `ios/` Xcode project).
