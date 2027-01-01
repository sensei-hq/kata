import type { CapacitorConfig } from '@capacitor/cli';

// The companion wraps the same PWA core as the browser build.
// Default: bundle apps/web's production build (webDir). Set
// KATA_PWA_URL to load the hosted PWA instead (hosted-first
// builds update without an app-store release).
const url = process.env.KATA_PWA_URL;

const config: CapacitorConfig = {
  appId: 'com.senseihq.kata',
  appName: 'Kata',
  webDir: '../web/build',
  server: url ? { url, cleartext: url.startsWith('http://') } : undefined
};

export default config;
