# Privacy Policy — Quantra Standalone

**Effective Date:** November 19, 2026  
**Package ID:** `app.quantra.standalone`

## 1. Zero-Server Privacy Architecture
Quantra Standalone is an offline-first personal finance, workout, and wellness command centre. **We do not operate a central user database and we do not collect, sell, or share your personal, financial, or health data on any developer server.**

## 2. Where Your Data Lives
* **On This Device (`LOCAL_ONLY`):** Your financial records, workouts, hydration, nutrition logs, and preferences are stored privately inside the app's sandboxed Android storage (`quantra_vaults/`).
* **Google Drive (`GOOGLE_DRIVE`, Optional):** If you choose to connect your Google account, Quantra uses the restricted `https://www.googleapis.com/auth/drive.appdata` scope to store an encrypted backup solely inside your own Google Drive's hidden App Data folder. Quantra cannot see, read, or access any other files in your Google Drive.

## 3. Permissions Used
* **Internet (`INTERNET`):** Used only when you explicitly sign in with Google Drive to sync your private `appDataFolder`, or fetch public market/exchange rates.
* **Notifications & Foreground Service (`POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `WAKE_LOCK`, `VIBRATE`):** Used solely for active workout rest timers and hydration/workout reminders.

## 4. Data Deletion
* Uninstalling the app deletes all on-device vault data immediately.
* You can delete any Google Drive App Data backup anytime from your Google Account → *Manage Apps* → *Quantra* → *Delete hidden app data*.
