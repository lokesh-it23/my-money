// ── App configuration ──────────────────────────────────────────────
// Paste the OAuth "Client ID" from Google Cloud here (see SETUP.md).
// Until it is set, the app only offers Demo mode.
export const GOOGLE_CLIENT_ID = '846923114987-mhhmjs30q0e5ulou3gikabh2mddnotu3.apps.googleusercontent.com';

export const APP_NAME = 'Finora';
/** Must match CACHE in sw.js — bumped with every release, so open pages notice an update. */
export const APP_VERSION = 'finora-v26';
export const SHEET_TITLE = 'Finora – Data';

// The app tags its sheet with this Drive property so it can find it again
// on any device. With the drive.file permission it can only ever see files it created.
export const SHEET_TAG = { key: 'mymoney_app', value: 'data_v1' };

// Smallest permission that works: only files this app creates or the user picks.
export const SCOPES = 'https://www.googleapis.com/auth/drive.file openid email profile';
