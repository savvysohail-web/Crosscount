import { PlayerProfile } from '../types/game';
import { getLevelInfo, getTodayKey } from './progression';
import { STORAGE_KEY, createDefaultProfile, sanitizeProfile } from './storage';

export const BACKUP_APP_ID = 'CrossCount' as const;
export const BACKUP_FORMAT_VERSION = 1 as const;
export const PROFILE_SCHEMA_VERSION = 2 as const;

/**
 * package.json currently holds the template placeholder version ("0.0.0") and
 * metadata.json defines no version field, so no semantic app release version
 * is emitted yet.
 */
export const BACKUP_APP_VERSION: string | null = null;

const OBJECT_URL_REVOKE_DELAY_MS = 1000;

export interface CrossCountBackupMetadata {
  profileSchemaVersion: typeof PROFILE_SCHEMA_VERSION;
  storageKey: typeof STORAGE_KEY;
  localDate: string; // YYYY-MM-DD (exporter's local calendar date)
  level: number; // Derived from data.xp for readability and sanity checks
  totalSessionsRecorded: number;
  mistakeRecordsCount: number;
  achievementsUnlockedCount: number;
}

export interface CrossCountBackup {
  app: typeof BACKUP_APP_ID;
  backupVersion: typeof BACKUP_FORMAT_VERSION;
  appVersion: string | null;
  exportedAt: string; // ISO-8601 UTC timestamp
  metadata: CrossCountBackupMetadata;
  data: PlayerProfile;
}

export interface BackupExportBundle {
  backup: CrossCountBackup;
  json: string;
  filename: string;
}

export type BackupActionResult =
  | { ok: true; filename?: string }
  | { ok: false; error: string };

/**
 * Builds the readable backup filename using the player's local calendar date:
 * CrossCount-Backup-YYYY-MM-DD.json
 */
export function buildBackupFilename(referenceDate = new Date()): string {
  return `CrossCount-Backup-${getTodayKey(referenceDate)}.json`;
}

/**
 * Creates a clean, deep-cloned, versioned backup payload from a PlayerProfile
 * (or partial legacy profile) without mutating the source object, touching
 * localStorage, or rolling over historical daily streaks/quests.
 */
export function createBackupPayload(
  profile: PlayerProfile | Partial<PlayerProfile>,
  referenceDate = new Date()
): CrossCountBackup {
  const sanitized = sanitizeProfile(profile, {
    refreshDay: false,
    skipLegacyMigration: true,
    referenceDate,
  });

  // Round-trip through JSON to guarantee an isolated deep clone with only
  // plain JSON-serializable fields (and no shared nested references or `undefined`).
  const data = JSON.parse(JSON.stringify(sanitized)) as PlayerProfile;

  return {
    app: BACKUP_APP_ID,
    backupVersion: BACKUP_FORMAT_VERSION,
    appVersion: BACKUP_APP_VERSION,
    exportedAt: referenceDate.toISOString(),
    metadata: {
      profileSchemaVersion: PROFILE_SCHEMA_VERSION,
      storageKey: STORAGE_KEY,
      localDate: getTodayKey(referenceDate),
      level: getLevelInfo(data.xp).level,
      totalSessionsRecorded: data.sessions.length,
      mistakeRecordsCount: data.recentMistakes.length,
      achievementsUnlockedCount: Object.keys(data.unlockedAchievements).length,
    },
    data,
  };
}

export function serializeBackup(backup: CrossCountBackup): string {
  return JSON.stringify(backup, null, 2);
}

/**
 * Strictly read-only read of the current saved profile from localStorage.
 * Reads ONLY CrossCount's primary STORAGE_KEY (never iterates localStorage,
 * never reads unrelated keys, and never writes/mutates storage).
 */
export function readSavedProfileForBackup(
  fallbackProfile?: PlayerProfile,
  referenceDate = new Date()
): PlayerProfile {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return sanitizeProfile(parsed, {
            refreshDay: false,
            skipLegacyMigration: true,
            referenceDate,
          });
        }
      }
    }
  } catch {
    // Fall through cleanly if storage is blocked, unavailable, or corrupt.
  }

  if (fallbackProfile) {
    return sanitizeProfile(fallbackProfile, {
      refreshDay: false,
      skipLegacyMigration: true,
      referenceDate,
    });
  }

  return createDefaultProfile(true);
}

/**
 * Builds a complete backup bundle (payload, formatted JSON, and filename) from
 * the latest saved profile in localStorage without modifying stored data.
 */
export function exportBackupFromStorage(
  fallbackProfile?: PlayerProfile,
  referenceDate = new Date()
): BackupExportBundle {
  const profile = readSavedProfileForBackup(fallbackProfile, referenceDate);
  return exportBackupFromProfile(profile, referenceDate);
}

/**
 * Builds a complete backup bundle directly from a given profile snapshot.
 */
export function exportBackupFromProfile(
  profile: PlayerProfile | Partial<PlayerProfile>,
  referenceDate = new Date()
): BackupExportBundle {
  const backup = createBackupPayload(profile, referenceDate);
  return {
    backup,
    json: serializeBackup(backup),
    filename: buildBackupFilename(referenceDate),
  };
}

/**
 * Triggers a client-side JSON file download completely offline.
 * Revokes the temporary object URL after a short delay so mobile browsers
 * (e.g. Android Chrome / WebView) finish starting the download.
 */
export function downloadBackupFile(
  json: string,
  filename: string
): BackupActionResult {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {
      ok: false,
      error: 'File download is not supported in this browser. Try Copy Backup instead.',
    };
  }

  let objectUrl: string | null = null;
  let anchor: HTMLAnchorElement | null = null;

  try {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    anchor = null;

    const urlToRevoke = objectUrl;
    objectUrl = null;
    if (typeof URL.revokeObjectURL === 'function') {
      globalThis.setTimeout(() => {
        try {
          URL.revokeObjectURL(urlToRevoke);
        } catch {
          // Ignore revoke errors
        }
      }, OBJECT_URL_REVOKE_DELAY_MS);
    }

    return { ok: true, filename };
  } catch {
    if (anchor) {
      try {
        anchor.remove();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore cleanup errors
      }
    }
    return {
      ok: false,
      error: 'Could not download the backup file. Try Copy Backup instead.',
    };
  }
}

/**
 * Copies the serialized backup JSON to the system clipboard using the async
 * Clipboard API. Call synchronously inside a user gesture without a preceding
 * `await` so browser user activation is preserved. Never throws.
 */
export async function copyBackupToClipboard(
  json: string
): Promise<BackupActionResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.writeText !== 'function'
  ) {
    return {
      ok: false,
      error: 'Clipboard access is unavailable in this browser. Use Download Backup instead.',
    };
  }

  try {
    await navigator.clipboard.writeText(json);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Clipboard access was denied or failed. Use Download Backup instead.',
    };
  }
}
