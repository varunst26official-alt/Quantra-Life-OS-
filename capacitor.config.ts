import type { CapacitorConfig } from '@capacitor/cli';

const isWebViewer = (process.env.CAPACITOR_WEB_VIEWER || '').trim() === 'true';
const liveWebUrl = process.env.QUANTRA_WEB_URL || 'https://lifeos-command-centre.vercel.app';

const config: CapacitorConfig = {
  appId: isWebViewer ? 'app.quantra.webviewer' : 'app.quantra.standalone',
  appName: 'Quantra',
  webDir: 'dist',
  ...(isWebViewer
    ? {
        server: {
          url: liveWebUrl,
          cleartext: false,
          allowNavigation: [
            'lifeos-command-centre.vercel.app',
            '*.vercel.app',
            'accounts.google.com',
            '*.google.com',
            '*.googleapis.com',
          ],
        },
      }
    : {}),
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
};

export default config;
