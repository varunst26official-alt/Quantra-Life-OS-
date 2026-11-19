# Google OAuth setup for web and Android

Quantra's Google Drive connection does not use Supabase Auth. The web app
redirects directly to Google's OAuth endpoint with the configured Google Web
client ID (`VITE_GOOGLE_CLIENT_ID`, or the app's built-in default if unset).
The Android APK uses its native Google Play Services sign-in plugin instead,
so successful APK sign-in does not confirm that the Web client is configured
for the deployed website.

## Production web client

In Google Cloud Console, configure the OAuth client used by the Vercel
deployment as a **Web application** and register:

- **Authorized JavaScript origin:** `https://lifeos-command-centre.vercel.app`
- **Authorized redirect URI:** `https://lifeos-command-centre.vercel.app`

The redirect URI intentionally has no trailing slash. Google compares OAuth
redirect URIs exactly. Quantra's hash-based route, such as `/#/finance`, is
browser-only state and is not part of the OAuth redirect URI. The app always
redirects OAuth to the origin root.

If `VITE_GOOGLE_CLIENT_ID` is set in Vercel, make these registrations on that
client. If a custom client ID is selected in app settings, that client must
also authorize the production origin and redirect URI.

Enable the Google Drive API for the Google Cloud project. The consent screen
must be configured for the app's audience and include the scopes requested by
the app (`drive.appdata`, email, and profile). While the consent screen is in
testing mode, add the signing-in account as a test user; publish/complete
Google's verification requirements before offering the connection generally.

For local development, also register the actual development origin and its
matching root redirect URI on the Web client used locally (for example,
`http://localhost:5173` for both the origin and redirect URI).
