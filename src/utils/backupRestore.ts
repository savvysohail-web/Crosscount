import {
  AnyAvatarId,
  AvatarFrameId,
  CrestId,
  DailyQuest,
  Difficulty,
  HumanAvatarId,
  PadStyleId,
  PlayMode,
  PlayerProfile,
  RevisionStatus,
  ThemeId,
  TopicId,
} from '../types/game';
import {
  isAnyValidAvatarId,
  isValidHumanAvatarId,
  MAX_AVATAR_MASTERY_XP,
  MAX_AVATAR_STAT_COUNT,
} from './humanAvatars';
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  PROFILE_SCHEMA_VERSION,
} from './backup';
import { MAX_MISTAKES_STORED } from './mistakes';
import {
  getLevelInfo,
  getTodayKey,
  getYesterdayKey,
  parseDateKey,
} from './progression';
import {
  ALL_TOPICS,
  PLAYABLE_OPERATIONS,
  STORAGE_KEY,
  VALID_AVATAR_FRAMES,
  VALID_CRESTS,
  VALID_PADS,
  VALID_REVISION_STATUSES,
  VALID_THEMES,
  normalizeDisplayName,
  refreshProfileForNewDay,
  sanitizeProfile,
} from './storage';
import {
  MAX_WEEKLY_BADGE_SUMMARY_LENGTH,
  VALID_WEEKLY_BADGE_IDS,
  isMondayDateKey,
  parseWeeklyBadgeStorageKey,
} from './weeklyBadges';

export const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BACKUP_TEXT_LENGTH = 2 * 1024 * 1024;
export const MAX_SESSIONS_IN_BACKUP = 200;
export const MAX_MISTAKES_IN_BACKUP = 1000;
export const MAX_DAILY_ACTIVITY_ENTRIES = 4000;
export const MAX_DAILY_COMPLETIONS_ENTRIES = 4000;
export const MAX_COMPLETED_CHALLENGES_ENTRIES = 10000;
export const MAX_ACHIEVEMENTS_ENTRIES = 500;
export const MAX_WEEKLY_BADGES_ENTRIES = 2000;
export const MAX_TECHNIQUE_ENTRIES = 200;
export const MAX_DAILY_QUESTS_IN_BACKUP = 50;
export const MAX_RECENT_OUTCOMES_IN_BACKUP = 200;

const MAX_XP = 1_000_000_000;
const MAX_COUNT = 100_000_000;
const MAX_DURATION_SEC = 10_000_000_000;
const MAX_TIMESTAMP_MS = 4_102_444_800_000; // 2100-01-01T00:00:00.000Z
const MAX_STRING_LENGTH = 500;
const MAX_COLLECTED_ERRORS = 12;

const ALLOWED_MIME_TYPES = new Set([
  'application/json',
  'text/json',
  // Mobile browsers / Android file pickers frequently assign empty, plain-text,
  // or generic octet-stream MIME types to valid .json downloads.
  'text/plain',
  'application/octet-stream',
]);

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const VALID_PLAY_MODES = new Set<PlayMode>([
  'learn',
  'practice',
  'race',
  'daily',
  'daily5',
  'challenge',
]);

const VALID_QUEST_KINDS = new Set<DailyQuest['kind']>([
  'solve_count',
  'finish_race',
  'reach_streak',
  'learn_solve',
  'fast_solve',
]);

const VALID_TOPIC_SET = new Set<string>(ALL_TOPICS);
const VALID_REVISION_STATUS_SET = new Set<string>(VALID_REVISION_STATUSES);
const VALID_THEME_SET = new Set<string>(VALID_THEMES);
const VALID_PAD_SET = new Set<string>(VALID_PADS);
const VALID_CREST_SET = new Set<string>(VALID_CRESTS);
const VALID_AVATAR_FRAME_SET = new Set<string>(VALID_AVATAR_FRAMES);

const ISO_TIMESTAMP_RE =
  /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const ALLOWED_TOP_LEVEL_KEYS = new Set([
  'app',
  'backupVersion',
  'appVersion',
  'exportedAt',
  'metadata',
  'data',
]);

const ALLOWED_METADATA_KEYS = new Set([
  'profileSchemaVersion',
  'storageKey',
  'localDate',
  'level',
  'totalSessionsRecorded',
  'mistakeRecordsCount',
  'achievementsUnlockedCount',
]);

const EXPECTED_PROFILE_KEYS = new Set<keyof PlayerProfile>([
  'displayName',
  'avatarId',
  'memberSince',
  'xp',
  'learnLessonsCompleted',
  'learnLessonsByOperation',
  'totalAttempted',
  'totalCorrect',
  'totalSessions',
  'currentStreak',
  'bestStreak',
  'perfectTenRun',
  'hasTenPerfect',
  'hasBeatRecord',
  'lastDifficulty',
  'selectedOperation',
  'difficultyStats',
  'operationDifficultyStats',
  'topicStats',
  'techniqueProgress',
  'sessions',
  'dailyActivity',
  'recentMistakes',
  'revisionStats',
  'goals',
  'unlockedAchievements',
  'dailyStreak',
  'longestDailyStreak',
  'lastDailyDate',
  'dailyCompletions',
  'completedChallenges',
  'dailyQuestsDate',
  'dailyQuests',
  'audio',
  'cosmetics',
]);

// Backward-compatible additive profile fields (omitted in earlier 35/36/37/39-field v1 backups)
const OPTIONAL_PROFILE_KEYS = new Set<keyof PlayerProfile>([
  'dailyFiveCompletions',
  'weeklyBadges',
  'unlockedPads',
  'unlockedThemes',
  'unlockedAvatars',
  'avatarMastery',
  'avatarStats',
]);

const ALLOWED_PROFILE_KEYS = new Set<string>([
  ...EXPECTED_PROFILE_KEYS,
  ...OPTIONAL_PROFILE_KEYS,
]);

const DIFF_KEYS: Array<'0' | '1' | '2'> = ['0', '1', '2'];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BackupPreview {
  exportedAt: string;
  backupVersion: number;
  appVersion: string | null;
  displayName: string;
  avatarId: AnyAvatarId;
  level: number;
  levelTitle: string;
  xp: number;
  totalSessions: number;
  recordedSessionsCount: number;
  currentDailyStreak: number;
  longestDailyStreak: number;
  unlockedAchievementsCount: number;
  mistakeRecordsCount: number;
  isOlderDate: boolean;
}

export type BackupValidationResult =
  | {
      ok: true;
      profile: PlayerProfile;
      preview: BackupPreview;
      warnings: string[];
      exportedAt: string;
      backupVersion: number;
      appVersion: string | null;
    }
  | {
      ok: false;
      errors: string[];
    };

export type BackupFileCheckResult =
  | { ok: true }
  | { ok: false; error: string };

export interface RestoreBackupOptions {
  /** Optional storage backend (defaults to window/global localStorage). */
  storage?: StorageLike;
  /** Optional reference clock for date rollover checks. */
  referenceDate?: Date;
  /** Optional callback to flush pending in-memory edits before snapshotting. */
  flushPendingChanges?: () => void;
}

export type RestoreBackupResult =
  | {
      ok: true;
      profile: PlayerProfile;
      warnings: string[];
      preview: BackupPreview;
    }
  | {
      ok: false;
      error: string;
      errors?: string[];
      rolledBack: boolean;
    };

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_TIMESTAMP_RE.exec(value);
  if (!match) return false;
  if (!parseDateKey(match[1])) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && ms >= 0 && ms <= MAX_TIMESTAMP_MS;
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && parseDateKey(value) !== null;
}

function isNonNegInt(value: unknown, max = MAX_COUNT): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= max
  );
}

function isNonNegFinite(value: unknown, max = MAX_DURATION_SEC): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= max
  );
}

function isValidDifficulty(value: unknown): value is Difficulty {
  return value === 0 || value === 1 || value === 2;
}

class ValidationContext {
  errors: string[] = [];
  warnings: string[] = [];
  private warningSet = new Set<string>();
  private unknownKeys: string[] = [];

  addError(message: string): void {
    if (this.errors.length < MAX_COLLECTED_ERRORS) {
      this.errors.push(message);
    }
  }

  addWarning(message: string): void {
    if (!this.warningSet.has(message)) {
      this.warningSet.add(message);
      this.warnings.push(message);
    }
  }

  addUnknownKey(path: string): void {
    this.unknownKeys.push(path);
  }

  checkDangerousKeys(obj: Record<string, unknown>, path: string): boolean {
    let ok = true;
    for (const key of Object.keys(obj)) {
      if (DANGEROUS_KEYS.has(key)) {
        this.addError(`Disallowed property "${key}" found in ${path}.`);
        ok = false;
      }
    }
    return ok;
  }

  checkAllowedKeys(
    obj: Record<string, unknown>,
    allowed: Set<string>,
    path: string
  ): boolean {
    if (!this.checkDangerousKeys(obj, path)) return false;
    for (const key of Object.keys(obj)) {
      if (!allowed.has(key)) {
        this.addUnknownKey(`${path}.${key}`);
      }
    }
    return true;
  }

  finalizeWarnings(): string[] {
    if (this.unknownKeys.length > 0) {
      const sample = this.unknownKeys.slice(0, 4).join(', ');
      const extra =
        this.unknownKeys.length > 4
          ? ` and ${this.unknownKeys.length - 4} more`
          : '';
      this.addWarning(
        `Ignored ${this.unknownKeys.length} unrecognized ${
          this.unknownKeys.length === 1 ? 'field' : 'fields'
        } (${sample}${extra}).`
      );
    }
    return this.warnings;
  }
}

function validateDifficultyStatsEntry(
  raw: unknown,
  path: string,
  ctx: ValidationContext
): Record<string, unknown> | null {
  if (!isPlainObject(raw)) {
    ctx.addError(`${path} must be an object.`);
    return null;
  }
  ctx.checkAllowedKeys(
    raw,
    new Set(['attempted', 'correct', 'totalTimeSec', 'fastestTimeSec', 'bestRace']),
    path
  );

  if (!isNonNegInt(raw.attempted)) {
    ctx.addError(`${path}.attempted must be a non-negative integer.`);
  }
  if (!isNonNegInt(raw.correct)) {
    ctx.addError(`${path}.correct must be a non-negative integer.`);
  } else if (isNonNegInt(raw.attempted) && raw.correct > raw.attempted) {
    ctx.addError(`${path}.correct cannot exceed attempted.`);
  }
  if (!isNonNegFinite(raw.totalTimeSec)) {
    ctx.addError(`${path}.totalTimeSec must be a non-negative finite number.`);
  }

  let fastestTimeSec: number | null = null;
  if (raw.fastestTimeSec === null) {
    fastestTimeSec = null;
  } else if (raw.fastestTimeSec === 0) {
    ctx.addWarning(`${path}.fastestTimeSec was 0 and has been cleared.`);
    fastestTimeSec = null;
  } else if (isNonNegFinite(raw.fastestTimeSec) && raw.fastestTimeSec > 0) {
    fastestTimeSec = raw.fastestTimeSec;
  } else {
    ctx.addError(`${path}.fastestTimeSec must be a positive number or null.`);
  }

  let bestRace: Record<string, unknown> | null = null;
  if (raw.bestRace === null) {
    bestRace = null;
  } else if (isPlainObject(raw.bestRace)) {
    const br = raw.bestRace;
    ctx.checkAllowedKeys(
      br,
      new Set(['bestScore', 'bestAccuracy', 'achievedAt']),
      `${path}.bestRace`
    );
    if (!isNonNegInt(br.bestScore)) {
      ctx.addError(`${path}.bestRace.bestScore must be a non-negative integer.`);
    }
    if (
      typeof br.bestAccuracy !== 'number' ||
      !Number.isFinite(br.bestAccuracy) ||
      br.bestAccuracy < 0 ||
      br.bestAccuracy > 100
    ) {
      ctx.addError(`${path}.bestRace.bestAccuracy must be a number between 0 and 100.`);
    }
    if (!isValidDateKey(br.achievedAt)) {
      ctx.addError(`${path}.bestRace.achievedAt must be a valid YYYY-MM-DD date.`);
    }
    bestRace = {
      bestScore: br.bestScore,
      bestAccuracy: br.bestAccuracy,
      achievedAt: br.achievedAt,
    };
  } else {
    ctx.addError(`${path}.bestRace must be an object or null.`);
  }

  return {
    attempted: raw.attempted,
    correct: raw.correct,
    totalTimeSec: raw.totalTimeSec,
    fastestTimeSec,
    bestRace,
  };
}

function validateDifficultyStatsMap(
  raw: unknown,
  path: string,
  ctx: ValidationContext
): Record<string, unknown> | null {
  if (!isPlainObject(raw)) {
    ctx.addError(`${path} must be an object.`);
    return null;
  }
  ctx.checkAllowedKeys(raw, new Set(DIFF_KEYS), path);
  const out: Record<string, unknown> = {};
  for (const dk of DIFF_KEYS) {
    if (!hasOwn(raw, dk)) {
      ctx.addError(`${path}.${dk} is missing.`);
      continue;
    }
    out[dk] = validateDifficultyStatsEntry(raw[dk], `${path}.${dk}`, ctx);
  }
  return out;
}

/**
 * Validates file metadata before reading a selected backup file into memory.
 */
export function validateBackupFileSelection(
  file: Pick<File, 'name' | 'size' | 'type'>
): BackupFileCheckResult {
  const name = typeof file.name === 'string' ? file.name.trim() : '';
  if (!name || !/\.json$/i.test(name)) {
    return {
      ok: false,
      error: 'Please select a valid .json CrossCount backup file.',
    };
  }

  const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
  if (mime.length > 0 && !ALLOWED_MIME_TYPES.has(mime)) {
    return {
      ok: false,
      error: `Unsupported file type (${file.type}). Please select a .json backup file.`,
    };
  }

  if (typeof file.size !== 'number' || !Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'The selected backup file is empty.',
    };
  }

  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: 'This file is too large to be a valid CrossCount backup (maximum 2 MB).',
    };
  }

  return { ok: true };
}

/**
 * Reads a File's UTF-8 text safely, with a FileReader fallback for older
 * mobile WebViews that do not expose File.prototype.text().
 */
export async function readBackupFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file as text.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Builds the verified preview summary solely from a validated PlayerProfile.
 */
export function buildBackupPreview(
  profile: PlayerProfile,
  exportedAt: string,
  backupVersion: number,
  appVersion: string | null,
  referenceDate = new Date()
): BackupPreview {
  const levelInfo = getLevelInfo(profile.xp);
  const today = getTodayKey(referenceDate);
  const yesterday = getYesterdayKey(referenceDate);
  const isOlderDate = Boolean(
    profile.lastDailyDate &&
      profile.lastDailyDate !== today &&
      profile.lastDailyDate !== yesterday
  );

  return {
    exportedAt,
    backupVersion,
    appVersion,
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    level: levelInfo.level,
    levelTitle: levelInfo.title,
    xp: profile.xp,
    totalSessions: profile.totalSessions,
    recordedSessionsCount: profile.sessions.length,
    currentDailyStreak: profile.dailyStreak,
    longestDailyStreak: profile.longestDailyStreak,
    unlockedAchievementsCount: Object.keys(profile.unlockedAchievements).length,
    mistakeRecordsCount: profile.recentMistakes.length,
    isOlderDate,
  };
}

/**
 * Strictly validates a parsed backup object before any restoration occurs.
 * Does not rely on sanitization alone: invalid types, unsupported versions,
 * wrong app IDs, invalid dates, broken invariants, and oversized structures
 * are rejected. Invalid optional fields are safely omitted and explained.
 */
export function validateBackupData(
  parsed: unknown,
  referenceDate = new Date()
): BackupValidationResult {
  const ctx = new ValidationContext();

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      errors: ['Backup file must contain a JSON object.'],
    };
  }

  if (!ctx.checkAllowedKeys(parsed, ALLOWED_TOP_LEVEL_KEYS, 'backup')) {
    return { ok: false, errors: ctx.errors };
  }

  // 1. Application identifier
  if (parsed.app !== BACKUP_APP_ID) {
    return {
      ok: false,
      errors: ['This file is not a valid CrossCount backup.'],
    };
  }

  // 2. Backup format version (only version 1 supported)
  if (
    typeof parsed.backupVersion !== 'number' ||
    !Number.isFinite(parsed.backupVersion) ||
    !Number.isInteger(parsed.backupVersion)
  ) {
    return {
      ok: false,
      errors: ['Backup format version is missing or invalid.'],
    };
  }
  if (parsed.backupVersion !== BACKUP_FORMAT_VERSION) {
    const message =
      parsed.backupVersion > BACKUP_FORMAT_VERSION
        ? `This backup uses format version ${parsed.backupVersion}, which is newer than this version of CrossCount supports. Please update CrossCount before restoring.`
        : `Unsupported backup format version (${parsed.backupVersion}). Only version ${BACKUP_FORMAT_VERSION} backups are supported.`;
    return { ok: false, errors: [message] };
  }

  // 3. Export timestamp
  if (!isValidIsoTimestamp(parsed.exportedAt)) {
    return {
      ok: false,
      errors: ['Backup export timestamp is missing or invalid.'],
    };
  }
  const exportedAt = parsed.exportedAt;

  // 4. Optional appVersion
  let appVersion: string | null = null;
  if (hasOwn(parsed, 'appVersion') && parsed.appVersion !== null && parsed.appVersion !== undefined) {
    if (
      typeof parsed.appVersion === 'string' &&
      parsed.appVersion.trim().length > 0 &&
      parsed.appVersion.length <= 64
    ) {
      appVersion = parsed.appVersion.trim();
    } else {
      ctx.addWarning('Optional backup appVersion field was invalid and ignored.');
    }
  }

  // 5. Optional metadata (checked for safety, never trusted for preview values)
  if (!hasOwn(parsed, 'metadata') || parsed.metadata === undefined) {
    ctx.addWarning('Optional backup metadata block was omitted.');
  } else if (!isPlainObject(parsed.metadata)) {
    ctx.addError('backup.metadata must be an object when present.');
  } else {
    ctx.checkAllowedKeys(parsed.metadata, ALLOWED_METADATA_KEYS, 'metadata');
    const meta = parsed.metadata;
    if (hasOwn(meta, 'profileSchemaVersion') && meta.profileSchemaVersion !== undefined) {
      if (
        typeof meta.profileSchemaVersion !== 'number' ||
        !Number.isInteger(meta.profileSchemaVersion) ||
        meta.profileSchemaVersion < 1
      ) {
        ctx.addError('metadata.profileSchemaVersion is invalid.');
      } else if (meta.profileSchemaVersion > PROFILE_SCHEMA_VERSION) {
        return {
          ok: false,
          errors: [
            `This backup uses profile schema version ${meta.profileSchemaVersion}, which is newer than this version of CrossCount supports.`,
          ],
        };
      }
    }
    if (hasOwn(meta, 'storageKey') && meta.storageKey !== undefined) {
      if (typeof meta.storageKey !== 'string') {
        ctx.addWarning('Optional metadata.storageKey field was invalid and ignored.');
      } else if (meta.storageKey !== STORAGE_KEY) {
        ctx.addWarning(
          `Backup metadata listed storage key "${meta.storageKey}"; progress will be restored into the current profile store.`
        );
      }
    }
    if (hasOwn(meta, 'localDate') && meta.localDate !== undefined && !isValidDateKey(meta.localDate)) {
      ctx.addWarning('Optional metadata.localDate field was invalid and ignored.');
    }
  }

  // 6. Required data payload
  if (!hasOwn(parsed, 'data') || !isPlainObject(parsed.data)) {
    return {
      ok: false,
      errors: [...ctx.errors, 'Backup is missing player profile data.'],
    };
  }

  const d = parsed.data;
  ctx.checkAllowedKeys(d, ALLOWED_PROFILE_KEYS, 'data');

  const missingRequired: string[] = [];
  for (const key of EXPECTED_PROFILE_KEYS) {
    if (!hasOwn(d, key) || d[key] === undefined) {
      missingRequired.push(key);
    }
  }
  if (missingRequired.length > 0) {
    const previewKeys = missingRequired.slice(0, 6).join(', ');
    const more =
      missingRequired.length > 6 ? ` (+${missingRequired.length - 6} more)` : '';
    ctx.addError(`Missing required profile fields: ${previewKeys}${more}.`);
    return { ok: false, errors: ctx.errors };
  }

  const cleaned: Record<string, unknown> = {};

  // Identity
  if (typeof d.displayName !== 'string' || d.displayName.length > MAX_STRING_LENGTH) {
    ctx.addError('data.displayName must be a string.');
  } else {
    const normalized = normalizeDisplayName(d.displayName);
    if (normalized.length === 0) {
      ctx.addWarning('Player display name was blank and will default to "Guest".');
      cleaned.displayName = 'Guest';
    } else {
      cleaned.displayName = normalized;
    }
  }

  if (typeof d.avatarId !== 'string' || d.avatarId.length > 120) {
    ctx.addError('data.avatarId must be a string.');
  } else if (!isAnyValidAvatarId(d.avatarId)) {
    ctx.addWarning(
      `Unrecognized avatar "${d.avatarId}" will be replaced with the default avatar.`
    );
    cleaned.avatarId = undefined;
  } else {
    cleaned.avatarId = d.avatarId;
  }

  if (d.memberSince !== null && !isValidDateKey(d.memberSince)) {
    ctx.addError('data.memberSince must be a valid YYYY-MM-DD date or null.');
  } else {
    cleaned.memberSince = d.memberSince;
  }

  // Core numeric counters & invariants
  if (!isNonNegInt(d.xp, MAX_XP)) {
    ctx.addError('data.xp must be a non-negative integer within valid limits.');
  } else {
    cleaned.xp = d.xp;
  }

  if (!isNonNegInt(d.learnLessonsCompleted)) {
    ctx.addError('data.learnLessonsCompleted must be a non-negative integer.');
  } else {
    cleaned.learnLessonsCompleted = d.learnLessonsCompleted;
  }

  if (!isPlainObject(d.learnLessonsByOperation)) {
    ctx.addError('data.learnLessonsByOperation must be an object.');
  } else {
    ctx.checkAllowedKeys(
      d.learnLessonsByOperation,
      new Set(PLAYABLE_OPERATIONS),
      'data.learnLessonsByOperation'
    );
    const byOp: Record<string, number> = {};
    let opSum = 0;
    let opsValid = true;
    for (const op of PLAYABLE_OPERATIONS) {
      if (
        (op === 'division' || op === 'percentages') &&
        (!hasOwn(d.learnLessonsByOperation, op) || d.learnLessonsByOperation[op] === undefined)
      ) {
        // Legacy backups predate division/percentages; leave omitted so sanitizeProfile defaults it to 0.
        continue;
      }
      const val = d.learnLessonsByOperation[op];
      if (!isNonNegInt(val)) {
        ctx.addError(`data.learnLessonsByOperation.${op} must be a non-negative integer.`);
        opsValid = false;
      } else {
        byOp[op] = val;
        opSum += val;
      }
    }
    if (opsValid && isNonNegInt(d.learnLessonsCompleted) && opSum > d.learnLessonsCompleted) {
      ctx.addWarning(
        'Total completed lessons was lower than the per-operation sum and will be reconciled automatically.'
      );
    }
    cleaned.learnLessonsByOperation = byOp;
  }

  if (!isNonNegInt(d.totalAttempted)) {
    ctx.addError('data.totalAttempted must be a non-negative integer.');
  } else {
    cleaned.totalAttempted = d.totalAttempted;
  }

  if (!isNonNegInt(d.totalCorrect)) {
    ctx.addError('data.totalCorrect must be a non-negative integer.');
  } else if (isNonNegInt(d.totalAttempted) && d.totalCorrect > d.totalAttempted) {
    ctx.addError('data.totalCorrect cannot exceed data.totalAttempted.');
  } else {
    cleaned.totalCorrect = d.totalCorrect;
  }

  if (!isNonNegInt(d.totalSessions)) {
    ctx.addError('data.totalSessions must be a non-negative integer.');
  } else {
    cleaned.totalSessions = d.totalSessions;
  }

  if (!isNonNegInt(d.currentStreak)) {
    ctx.addError('data.currentStreak must be a non-negative integer.');
  } else {
    cleaned.currentStreak = d.currentStreak;
  }

  if (!isNonNegInt(d.bestStreak)) {
    ctx.addError('data.bestStreak must be a non-negative integer.');
  } else if (isNonNegInt(d.currentStreak) && d.bestStreak < d.currentStreak) {
    ctx.addError('data.bestStreak cannot be lower than data.currentStreak.');
  } else {
    cleaned.bestStreak = d.bestStreak;
  }

  if (!isNonNegInt(d.perfectTenRun)) {
    ctx.addError('data.perfectTenRun must be a non-negative integer.');
  } else {
    cleaned.perfectTenRun = d.perfectTenRun;
  }

  if (typeof d.hasTenPerfect !== 'boolean') {
    ctx.addError('data.hasTenPerfect must be a boolean.');
  } else {
    cleaned.hasTenPerfect = d.hasTenPerfect;
  }

  if (typeof d.hasBeatRecord !== 'boolean') {
    ctx.addError('data.hasBeatRecord must be a boolean.');
  } else {
    cleaned.hasBeatRecord = d.hasBeatRecord;
  }

  if (!isValidDifficulty(d.lastDifficulty)) {
    ctx.addError('data.lastDifficulty must be 0, 1, or 2.');
  } else {
    cleaned.lastDifficulty = d.lastDifficulty;
  }

  if (
    typeof d.selectedOperation !== 'string' ||
    !PLAYABLE_OPERATIONS.includes(d.selectedOperation as (typeof PLAYABLE_OPERATIONS)[number])
  ) {
    ctx.addError(
      'data.selectedOperation must be "multiplication", "addition", "subtraction", "division", or "percentages".'
    );
  } else {
    cleaned.selectedOperation = d.selectedOperation;
  }

  // Difficulty stats & per-operation difficulty stats
  const cleanedDiffStats = validateDifficultyStatsMap(
    d.difficultyStats,
    'data.difficultyStats',
    ctx
  );
  cleaned.difficultyStats = cleanedDiffStats;

  if (!isPlainObject(d.operationDifficultyStats)) {
    ctx.addError('data.operationDifficultyStats must be an object.');
  } else {
    ctx.checkAllowedKeys(
      d.operationDifficultyStats,
      new Set(PLAYABLE_OPERATIONS),
      'data.operationDifficultyStats'
    );
    const opDiff: Record<string, unknown> = {};
    for (const op of PLAYABLE_OPERATIONS) {
      if (!hasOwn(d.operationDifficultyStats, op) || d.operationDifficultyStats[op] === undefined) {
        if (op === 'division' || op === 'percentages') {
          // Legacy backups predate division/percentages; leave omitted so sanitizeProfile supplies empty stats.
          continue;
        }
        ctx.addError(`data.operationDifficultyStats.${op} is missing.`);
        continue;
      }
      opDiff[op] = validateDifficultyStatsMap(
        d.operationDifficultyStats[op],
        `data.operationDifficultyStats.${op}`,
        ctx
      );
    }
    cleaned.operationDifficultyStats = opDiff;

    if (
      ctx.errors.length === 0 &&
      cleanedDiffStats &&
      opDiff.multiplication &&
      JSON.stringify(cleanedDiffStats) !== JSON.stringify(opDiff.multiplication)
    ) {
      ctx.addWarning(
        'Legacy difficultyStats differed from operationDifficultyStats.multiplication and will be synced to multiplication stats.'
      );
    }
  }

  // Topic stats
  if (!isPlainObject(d.topicStats)) {
    ctx.addError('data.topicStats must be an object.');
  } else {
    ctx.checkAllowedKeys(d.topicStats, VALID_TOPIC_SET, 'data.topicStats');
    const topicOut: Record<string, unknown> = {};
    for (const topic of ALL_TOPICS) {
      const entry = d.topicStats[topic];
      const path = `data.topicStats.${topic}`;
      if (entry === undefined && (topic === 'division' || topic === 'percentages')) {
        topicOut[topic] = {
          attempted: 0,
          correct: 0,
          totalTimeSec: 0,
          recentOutcomes: [],
        };
        ctx.addWarning(
          `Backup did not include ${topic} topic stats; initialized to zero.`
        );
        continue;
      }
      if (!isPlainObject(entry)) {
        ctx.addError(`${path} must be an object.`);
        continue;
      }
      ctx.checkAllowedKeys(
        entry,
        new Set(['attempted', 'correct', 'totalTimeSec', 'recentOutcomes']),
        path
      );
      if (!isNonNegInt(entry.attempted)) {
        ctx.addError(`${path}.attempted must be a non-negative integer.`);
      }
      if (!isNonNegInt(entry.correct)) {
        ctx.addError(`${path}.correct must be a non-negative integer.`);
      } else if (isNonNegInt(entry.attempted) && entry.correct > entry.attempted) {
        ctx.addError(`${path}.correct cannot exceed attempted.`);
      }
      if (!isNonNegFinite(entry.totalTimeSec)) {
        ctx.addError(`${path}.totalTimeSec must be a non-negative finite number.`);
      }
      if (!Array.isArray(entry.recentOutcomes)) {
        ctx.addError(`${path}.recentOutcomes must be an array.`);
      } else if (entry.recentOutcomes.length > MAX_RECENT_OUTCOMES_IN_BACKUP) {
        ctx.addError(`${path}.recentOutcomes exceeds maximum allowed length.`);
      } else {
        if (entry.recentOutcomes.length > 20) {
          ctx.addWarning(
            `Only the 20 most recent outcomes for ${topic} will be kept.`
          );
        }
        const allBool = entry.recentOutcomes.every((x) => typeof x === 'boolean');
        if (!allBool) {
          ctx.addError(`${path}.recentOutcomes must contain only booleans.`);
        }
      }
      topicOut[topic] = entry;
    }
    cleaned.topicStats = topicOut;
  }

  // Technique progress
  if (!isPlainObject(d.techniqueProgress)) {
    ctx.addError('data.techniqueProgress must be an object.');
  } else if (ctx.checkDangerousKeys(d.techniqueProgress, 'data.techniqueProgress')) {
    const entries = Object.entries(d.techniqueProgress);
    if (entries.length > MAX_TECHNIQUE_ENTRIES) {
      ctx.addError('data.techniqueProgress contains too many entries.');
    } else {
      const techOut: Record<string, unknown> = {};
      for (const [id, rawEntry] of entries) {
        const path = `data.techniqueProgress.${id}`;
        if (!id.trim() || id.length > 120) {
          ctx.addError(`${path} has an invalid technique ID.`);
          continue;
        }
        if (!isPlainObject(rawEntry)) {
          ctx.addError(`${path} must be an object.`);
          continue;
        }
        ctx.checkAllowedKeys(
          rawEntry,
          new Set([
            'techniqueId',
            'started',
            'lessonsCompleted',
            'attempted',
            'correct',
            'totalTimeSec',
            'practiceSessions',
            'bestScore',
            'bestAccuracy',
            'bestAvgTimeSec',
            'lastPracticedDate',
          ]),
          path
        );
        if (typeof rawEntry.techniqueId !== 'string' || rawEntry.techniqueId.length > 120) {
          ctx.addError(`${path}.techniqueId must be a string.`);
        } else if (rawEntry.techniqueId !== id) {
          ctx.addWarning(
            `Technique entry "${id}" had mismatched techniqueId and will be aligned to "${id}".`
          );
        }
        if (typeof rawEntry.started !== 'boolean') {
          ctx.addError(`${path}.started must be a boolean.`);
        }
        if (!isNonNegInt(rawEntry.lessonsCompleted)) {
          ctx.addError(`${path}.lessonsCompleted must be a non-negative integer.`);
        }
        if (!isNonNegInt(rawEntry.attempted)) {
          ctx.addError(`${path}.attempted must be a non-negative integer.`);
        }
        if (!isNonNegInt(rawEntry.correct)) {
          ctx.addError(`${path}.correct must be a non-negative integer.`);
        } else if (isNonNegInt(rawEntry.attempted) && rawEntry.correct > rawEntry.attempted) {
          ctx.addError(`${path}.correct cannot exceed attempted.`);
        }
        if (!isNonNegFinite(rawEntry.totalTimeSec)) {
          ctx.addError(`${path}.totalTimeSec must be a non-negative finite number.`);
        }
        if (!isNonNegInt(rawEntry.practiceSessions)) {
          ctx.addError(`${path}.practiceSessions must be a non-negative integer.`);
        }
        if (!isNonNegInt(rawEntry.bestScore)) {
          ctx.addError(`${path}.bestScore must be a non-negative integer.`);
        }
        if (
          typeof rawEntry.bestAccuracy !== 'number' ||
          !Number.isFinite(rawEntry.bestAccuracy) ||
          rawEntry.bestAccuracy < 0 ||
          rawEntry.bestAccuracy > 100
        ) {
          ctx.addError(`${path}.bestAccuracy must be a number between 0 and 100.`);
        }
        if (rawEntry.bestAvgTimeSec !== null) {
          if (rawEntry.bestAvgTimeSec === 0) {
            ctx.addWarning(`${path}.bestAvgTimeSec was 0 and has been cleared.`);
          } else if (
            !isNonNegFinite(rawEntry.bestAvgTimeSec) ||
            rawEntry.bestAvgTimeSec <= 0
          ) {
            ctx.addError(`${path}.bestAvgTimeSec must be a positive number or null.`);
          }
        }
        if (
          rawEntry.lastPracticedDate !== null &&
          !isValidDateKey(rawEntry.lastPracticedDate)
        ) {
          ctx.addError(`${path}.lastPracticedDate must be a valid YYYY-MM-DD date or null.`);
        }
        techOut[id] = {
          ...rawEntry,
          techniqueId: id,
          bestAvgTimeSec: rawEntry.bestAvgTimeSec === 0 ? null : rawEntry.bestAvgTimeSec,
        };
      }
      cleaned.techniqueProgress = techOut;
    }
  }

  // Sessions
  if (!Array.isArray(d.sessions)) {
    ctx.addError('data.sessions must be an array.');
  } else if (d.sessions.length > MAX_SESSIONS_IN_BACKUP) {
    ctx.addError(
      `data.sessions contains too many records (${d.sessions.length}; maximum ${MAX_SESSIONS_IN_BACKUP}).`
    );
  } else {
    if (d.sessions.length > 20) {
      ctx.addWarning(
        `Backup contains ${d.sessions.length} session records; only the 20 most recent will be stored.`
      );
    }
    const sessionsOut: Record<string, unknown>[] = [];
    let invalidOptionalTopics = 0;
    for (let i = 0; i < d.sessions.length; i++) {
      const item = d.sessions[i];
      const path = `data.sessions[${i}]`;
      if (!isPlainObject(item)) {
        ctx.addError(`${path} must be an object.`);
        continue;
      }
      ctx.checkAllowedKeys(
        item,
        new Set([
          'id',
          'date',
          'timestamp',
          'mode',
          'topic',
          'difficulty',
          'attempted',
          'correct',
          'avgTimeSec',
          'bestTimeSec',
          'abortedEarly',
        ]),
        path
      );
      if (typeof item.id !== 'string' || item.id.trim().length === 0 || item.id.length > 200) {
        ctx.addError(`${path}.id must be a non-empty string.`);
      }
      if (!isValidDateKey(item.date)) {
        ctx.addError(`${path}.date must be a valid YYYY-MM-DD date.`);
      }
      if (!isNonNegFinite(item.timestamp, MAX_TIMESTAMP_MS)) {
        ctx.addError(`${path}.timestamp must be a valid timestamp.`);
      }
      if (typeof item.mode !== 'string' || !VALID_PLAY_MODES.has(item.mode as PlayMode)) {
        ctx.addError(`${path}.mode is invalid.`);
      }
      if (!isValidDifficulty(item.difficulty)) {
        ctx.addError(`${path}.difficulty must be 0, 1, or 2.`);
      }
      if (!isNonNegInt(item.attempted)) {
        ctx.addError(`${path}.attempted must be a non-negative integer.`);
      }
      if (!isNonNegInt(item.correct)) {
        ctx.addError(`${path}.correct must be a non-negative integer.`);
      } else if (isNonNegInt(item.attempted) && item.correct > item.attempted) {
        ctx.addError(`${path}.correct cannot exceed attempted.`);
      }
      if (item.avgTimeSec !== null && !isNonNegFinite(item.avgTimeSec)) {
        ctx.addError(`${path}.avgTimeSec must be a non-negative finite number or null.`);
      }
      if (item.bestTimeSec !== null && !isNonNegFinite(item.bestTimeSec)) {
        ctx.addError(`${path}.bestTimeSec must be a non-negative finite number or null.`);
      }

      // Optional field: topic
      let topic: TopicId | undefined;
      if (hasOwn(item, 'topic') && item.topic !== undefined) {
        if (typeof item.topic === 'string' && VALID_TOPIC_SET.has(item.topic)) {
          topic = item.topic as TopicId;
        } else {
          invalidOptionalTopics += 1;
        }
      }

      // Optional field: abortedEarly
      if (hasOwn(item, 'abortedEarly') && item.abortedEarly !== undefined) {
        if (typeof item.abortedEarly !== 'boolean') {
          ctx.addError(`${path}.abortedEarly must be a boolean.`);
        }
      }

      const sessionCopy: Record<string, unknown> = {
        id: item.id,
        date: item.date,
        timestamp: item.timestamp,
        mode: item.mode,
        difficulty: item.difficulty,
        attempted: item.attempted,
        correct: item.correct,
        avgTimeSec: item.avgTimeSec,
        bestTimeSec: item.bestTimeSec,
      };
      if (topic !== undefined) {
        sessionCopy.topic = topic;
      }
      if (item.abortedEarly === true) {
        sessionCopy.abortedEarly = true;
      }
      sessionsOut.push(sessionCopy);
    }
    if (invalidOptionalTopics > 0) {
      ctx.addWarning(
        `Omitted invalid optional "topic" field on ${invalidOptionalTopics} ${
          invalidOptionalTopics === 1 ? 'session' : 'sessions'
        }.`
      );
    }
    cleaned.sessions = sessionsOut;
  }

  // Daily activity
  if (!isPlainObject(d.dailyActivity)) {
    ctx.addError('data.dailyActivity must be an object.');
  } else if (ctx.checkDangerousKeys(d.dailyActivity, 'data.dailyActivity')) {
    const entries = Object.entries(d.dailyActivity);
    if (entries.length > MAX_DAILY_ACTIVITY_ENTRIES) {
      ctx.addError('data.dailyActivity contains too many entries.');
    } else {
      for (const [dateKey, val] of entries) {
        const path = `data.dailyActivity["${dateKey}"]`;
        if (!isValidDateKey(dateKey)) {
          ctx.addError(`${path} has an invalid date key.`);
          continue;
        }
        if (!isPlainObject(val)) {
          ctx.addError(`${path} must be an object.`);
          continue;
        }
        ctx.checkAllowedKeys(
          val,
          new Set(['date', 'attempted', 'correct', 'sessions', 'durationSec', 'xpEarned']),
          path
        );
        if (!isValidDateKey(val.date) || val.date !== dateKey) {
          ctx.addError(`${path}.date must match its date key "${dateKey}".`);
        }
        if (!isNonNegInt(val.attempted)) {
          ctx.addError(`${path}.attempted must be a non-negative integer.`);
        }
        if (!isNonNegInt(val.correct)) {
          ctx.addError(`${path}.correct must be a non-negative integer.`);
        } else if (isNonNegInt(val.attempted) && val.correct > val.attempted) {
          ctx.addError(`${path}.correct cannot exceed attempted.`);
        }
        if (!isNonNegInt(val.sessions)) {
          ctx.addError(`${path}.sessions must be a non-negative integer.`);
        }
        if (!isNonNegFinite(val.durationSec)) {
          ctx.addError(`${path}.durationSec must be a non-negative finite number.`);
        }
        if (!isNonNegInt(val.xpEarned, MAX_XP)) {
          ctx.addError(`${path}.xpEarned must be a non-negative integer.`);
        }
      }
      cleaned.dailyActivity = d.dailyActivity;
    }
  }

  // Recent mistakes
  if (!Array.isArray(d.recentMistakes)) {
    ctx.addError('data.recentMistakes must be an array.');
  } else if (d.recentMistakes.length > MAX_MISTAKES_IN_BACKUP) {
    ctx.addError(
      `data.recentMistakes contains too many records (${d.recentMistakes.length}; maximum ${MAX_MISTAKES_IN_BACKUP}).`
    );
  } else {
    const mistakesOut: Record<string, unknown>[] = [];
    const seenIds = new Set<string>();
    let duplicateIds = 0;
    let invalidOptionalOperands = 0;
    let masteredCount = 0;
    for (let i = 0; i < d.recentMistakes.length; i++) {
      const item = d.recentMistakes[i];
      const path = `data.recentMistakes[${i}]`;
      if (!isPlainObject(item)) {
        ctx.addError(`${path} must be an object.`);
        continue;
      }
      ctx.checkAllowedKeys(
        item,
        new Set([
          'id',
          'questionKey',
          'questionPrompt',
          'operands',
          'a',
          'b',
          'lastUserAnswer',
          'correctAnswer',
          'category',
          'techniqueId',
          'firstDate',
          'firstTimestamp',
          'date',
          'timestamp',
          'encounterCount',
          'revisionAttempts',
          'revisionCorrect',
          'consecutiveCorrect',
          'status',
          'nextReviewDate',
          'lastReviewedDate',
          'lastXpAwardedDate',
        ]),
        path
      );
      if (typeof item.id !== 'string' || item.id.trim().length === 0 || item.id.length > 300) {
        ctx.addError(`${path}.id must be a non-empty string.`);
      } else if (seenIds.has(item.id)) {
        duplicateIds += 1;
      } else {
        seenIds.add(item.id);
      }
      if (
        typeof item.questionKey !== 'string' ||
        item.questionKey.trim().length === 0 ||
        item.questionKey.length > 300
      ) {
        ctx.addError(`${path}.questionKey must be a non-empty string.`);
      }
      if (
        typeof item.questionPrompt !== 'string' ||
        item.questionPrompt.trim().length === 0 ||
        item.questionPrompt.length > 300
      ) {
        ctx.addError(`${path}.questionPrompt must be a non-empty string.`);
      }
      if (
        item.lastUserAnswer !== null &&
        (typeof item.lastUserAnswer !== 'string' || item.lastUserAnswer.length > 200)
      ) {
        ctx.addError(`${path}.lastUserAnswer must be a string or null.`);
      }
      if (typeof item.correctAnswer !== 'number' || !Number.isFinite(item.correctAnswer)) {
        ctx.addError(`${path}.correctAnswer must be a finite number.`);
      }
      if (typeof item.category !== 'string' || !VALID_TOPIC_SET.has(item.category)) {
        ctx.addError(`${path}.category is invalid.`);
      }
      if (
        item.techniqueId !== null &&
        (typeof item.techniqueId !== 'string' || item.techniqueId.length > 200)
      ) {
        ctx.addError(`${path}.techniqueId must be a string or null.`);
      }
      if (!isValidDateKey(item.firstDate)) {
        ctx.addError(`${path}.firstDate must be a valid YYYY-MM-DD date.`);
      }
      if (!isNonNegFinite(item.firstTimestamp, MAX_TIMESTAMP_MS)) {
        ctx.addError(`${path}.firstTimestamp must be a valid timestamp.`);
      }
      if (!isValidDateKey(item.date)) {
        ctx.addError(`${path}.date must be a valid YYYY-MM-DD date.`);
      }
      if (!isNonNegFinite(item.timestamp, MAX_TIMESTAMP_MS)) {
        ctx.addError(`${path}.timestamp must be a valid timestamp.`);
      }
      if (!isNonNegInt(item.encounterCount) || item.encounterCount < 1) {
        ctx.addError(`${path}.encounterCount must be an integer of at least 1.`);
      }
      if (!isNonNegInt(item.revisionAttempts)) {
        ctx.addError(`${path}.revisionAttempts must be a non-negative integer.`);
      }
      if (!isNonNegInt(item.revisionCorrect)) {
        ctx.addError(`${path}.revisionCorrect must be a non-negative integer.`);
      } else if (
        isNonNegInt(item.revisionAttempts) &&
        item.revisionCorrect > item.revisionAttempts
      ) {
        ctx.addError(`${path}.revisionCorrect cannot exceed revisionAttempts.`);
      }
      if (!isNonNegInt(item.consecutiveCorrect)) {
        ctx.addError(`${path}.consecutiveCorrect must be a non-negative integer.`);
      }
      if (
        typeof item.status !== 'string' ||
        !VALID_REVISION_STATUS_SET.has(item.status as RevisionStatus)
      ) {
        ctx.addError(`${path}.status is invalid.`);
      } else if (item.status === 'mastered') {
        masteredCount += 1;
      }
      if (!isValidDateKey(item.nextReviewDate)) {
        ctx.addError(`${path}.nextReviewDate must be a valid YYYY-MM-DD date.`);
      }
      if (item.lastReviewedDate !== null && !isValidDateKey(item.lastReviewedDate)) {
        ctx.addError(`${path}.lastReviewedDate must be a valid YYYY-MM-DD date or null.`);
      }
      if (item.lastXpAwardedDate !== null && !isValidDateKey(item.lastXpAwardedDate)) {
        ctx.addError(`${path}.lastXpAwardedDate must be a valid YYYY-MM-DD date or null.`);
      }

      // Optional fields: operands, a, b
      let operands: [number, number] | undefined;
      if (hasOwn(item, 'operands') && item.operands !== undefined) {
        if (
          Array.isArray(item.operands) &&
          item.operands.length === 2 &&
          typeof item.operands[0] === 'number' &&
          typeof item.operands[1] === 'number' &&
          Number.isFinite(item.operands[0]) &&
          Number.isFinite(item.operands[1])
        ) {
          operands = [item.operands[0], item.operands[1]];
        } else {
          invalidOptionalOperands += 1;
        }
      }

      let a: number | undefined;
      let b: number | undefined;
      if (hasOwn(item, 'a') && item.a !== undefined) {
        if (typeof item.a === 'number' && Number.isFinite(item.a)) {
          a = item.a;
        } else {
          invalidOptionalOperands += 1;
        }
      }
      if (hasOwn(item, 'b') && item.b !== undefined) {
        if (typeof item.b === 'number' && Number.isFinite(item.b)) {
          b = item.b;
        } else {
          invalidOptionalOperands += 1;
        }
      }
      if (!operands && a !== undefined && b !== undefined) {
        operands = [a, b];
      }

      const mistakeCopy: Record<string, unknown> = {
        id: item.id,
        questionKey: item.questionKey,
        questionPrompt: item.questionPrompt,
        lastUserAnswer: item.lastUserAnswer,
        correctAnswer: item.correctAnswer,
        category: item.category,
        techniqueId: item.techniqueId,
        firstDate: item.firstDate,
        firstTimestamp: item.firstTimestamp,
        date: item.date,
        timestamp: item.timestamp,
        encounterCount: item.encounterCount,
        revisionAttempts: item.revisionAttempts,
        revisionCorrect: item.revisionCorrect,
        consecutiveCorrect: item.consecutiveCorrect,
        status: item.status,
        nextReviewDate: item.nextReviewDate,
        lastReviewedDate: item.lastReviewedDate,
        lastXpAwardedDate: item.lastXpAwardedDate,
      };
      if (operands) {
        mistakeCopy.operands = operands;
        mistakeCopy.a = operands[0];
        mistakeCopy.b = operands[1];
      }
      mistakesOut.push(mistakeCopy);
    }

    if (invalidOptionalOperands > 0) {
      ctx.addWarning(
        `Omitted ${invalidOptionalOperands} invalid optional operand ${
          invalidOptionalOperands === 1 ? 'field' : 'fields'
        } inside mistake records.`
      );
    }
    if (duplicateIds > 0) {
      ctx.addWarning(
        `Removed ${duplicateIds} duplicate mistake ${
          duplicateIds === 1 ? 'record' : 'records'
        }.`
      );
    }
    if (mistakesOut.length > MAX_MISTAKES_STORED && masteredCount > 0) {
      ctx.addWarning(
        `Mistake list exceeds ${MAX_MISTAKES_STORED} entries; oldest mastered records may be trimmed while keeping all unresolved mistakes.`
      );
    }
    cleaned.recentMistakes = mistakesOut;
  }

  // Revision stats
  if (!isPlainObject(d.revisionStats)) {
    ctx.addError('data.revisionStats must be an object.');
  } else {
    const rs = d.revisionStats;
    ctx.checkAllowedKeys(
      rs,
      new Set([
        'totalCaptured',
        'totalRevisionAttempts',
        'totalRevisionCorrect',
        'sessionsCompleted',
      ]),
      'data.revisionStats'
    );
    if (!isNonNegInt(rs.totalCaptured)) {
      ctx.addError('data.revisionStats.totalCaptured must be a non-negative integer.');
    }
    if (!isNonNegInt(rs.totalRevisionAttempts)) {
      ctx.addError('data.revisionStats.totalRevisionAttempts must be a non-negative integer.');
    }
    if (!isNonNegInt(rs.totalRevisionCorrect)) {
      ctx.addError('data.revisionStats.totalRevisionCorrect must be a non-negative integer.');
    } else if (
      isNonNegInt(rs.totalRevisionAttempts) &&
      rs.totalRevisionCorrect > rs.totalRevisionAttempts
    ) {
      ctx.addError(
        'data.revisionStats.totalRevisionCorrect cannot exceed totalRevisionAttempts.'
      );
    }
    if (!isNonNegInt(rs.sessionsCompleted)) {
      ctx.addError('data.revisionStats.sessionsCompleted must be a non-negative integer.');
    }
    cleaned.revisionStats = rs;
  }

  // Learning goals
  if (!isPlainObject(d.goals)) {
    ctx.addError('data.goals must be an object.');
  } else {
    const g = d.goals;
    ctx.checkAllowedKeys(
      g,
      new Set(['dailyQuestionTarget', 'dailyMinutesTarget', 'weeklyQuestionTarget']),
      'data.goals'
    );
    if (!isNonNegInt(g.dailyQuestionTarget, 100) || g.dailyQuestionTarget < 3) {
      ctx.addError('data.goals.dailyQuestionTarget must be an integer between 3 and 100.');
    }
    if (!isNonNegInt(g.dailyMinutesTarget, 60) || g.dailyMinutesTarget < 1) {
      ctx.addError('data.goals.dailyMinutesTarget must be an integer between 1 and 60.');
    }
    if (!isNonNegInt(g.weeklyQuestionTarget, 500) || g.weeklyQuestionTarget < 5) {
      ctx.addError('data.goals.weeklyQuestionTarget must be an integer between 5 and 500.');
    }
    cleaned.goals = g;
  }

  // Unlocked achievements
  if (!isPlainObject(d.unlockedAchievements)) {
    ctx.addError('data.unlockedAchievements must be an object.');
  } else if (ctx.checkDangerousKeys(d.unlockedAchievements, 'data.unlockedAchievements')) {
    const entries = Object.entries(d.unlockedAchievements);
    if (entries.length > MAX_ACHIEVEMENTS_ENTRIES) {
      ctx.addError('data.unlockedAchievements contains too many entries.');
    } else {
      for (const [id, ts] of entries) {
        if (!id.trim() || id.length > 120) {
          ctx.addError(`data.unlockedAchievements contains an invalid achievement ID.`);
          break;
        }
        if (!isNonNegFinite(ts, MAX_TIMESTAMP_MS)) {
          ctx.addError(`data.unlockedAchievements["${id}"] must be a valid timestamp.`);
        }
      }
      cleaned.unlockedAchievements = d.unlockedAchievements;
    }
  }

  // Optional weekly mastery badges (additive in v1 backups; omitted in legacy 35/36-field backups)
  if (hasOwn(d, 'weeklyBadges') && d.weeklyBadges !== undefined) {
    if (!isPlainObject(d.weeklyBadges)) {
      ctx.addError('data.weeklyBadges must be an object.');
    } else if (ctx.checkDangerousKeys(d.weeklyBadges, 'data.weeklyBadges')) {
      const entries = Object.entries(d.weeklyBadges);
      if (entries.length > MAX_WEEKLY_BADGES_ENTRIES) {
        ctx.addError('data.weeklyBadges contains too many entries.');
      } else {
        for (const [storageKey, val] of entries) {
          const path = `data.weeklyBadges["${storageKey}"]`;
          const parsedKey = parseWeeklyBadgeStorageKey(storageKey);
          if (!parsedKey) {
            ctx.addError(`${path} has an invalid week or badge key.`);
            continue;
          }
          if (!isPlainObject(val)) {
            ctx.addError(`${path} must be an object.`);
            continue;
          }
          ctx.checkAllowedKeys(
            val,
            new Set(['badgeId', 'weekKey', 'earnedAt', 'summary']),
            path
          );
          if (
            typeof val.badgeId !== 'string' ||
            !VALID_WEEKLY_BADGE_IDS.has(val.badgeId) ||
            val.badgeId !== parsedKey.badgeId
          ) {
            ctx.addError(`${path}.badgeId must match its key "${parsedKey.badgeId}".`);
          }
          if (
            typeof val.weekKey !== 'string' ||
            !isMondayDateKey(val.weekKey) ||
            val.weekKey !== parsedKey.weekKey
          ) {
            ctx.addError(`${path}.weekKey must be the Monday matching "${parsedKey.weekKey}".`);
          }
          if (!isNonNegFinite(val.earnedAt, MAX_TIMESTAMP_MS)) {
            ctx.addError(`${path}.earnedAt must be a valid timestamp.`);
          }
          if (
            typeof val.summary !== 'string' ||
            val.summary.length > MAX_WEEKLY_BADGE_SUMMARY_LENGTH
          ) {
            ctx.addError(`${path}.summary must be a string up to ${MAX_WEEKLY_BADGE_SUMMARY_LENGTH} characters.`);
          }
        }
        cleaned.weeklyBadges = d.weeklyBadges;
      }
    }
  }

  // Daily streaks & lastDailyDate
  if (!isNonNegInt(d.dailyStreak)) {
    ctx.addError('data.dailyStreak must be a non-negative integer.');
  } else {
    cleaned.dailyStreak = d.dailyStreak;
  }

  if (!isNonNegInt(d.longestDailyStreak)) {
    ctx.addError('data.longestDailyStreak must be a non-negative integer.');
  } else if (isNonNegInt(d.dailyStreak) && d.longestDailyStreak < d.dailyStreak) {
    ctx.addError('data.longestDailyStreak cannot be lower than data.dailyStreak.');
  } else {
    cleaned.longestDailyStreak = d.longestDailyStreak;
  }

  if (d.lastDailyDate !== null && !isValidDateKey(d.lastDailyDate)) {
    ctx.addError('data.lastDailyDate must be a valid YYYY-MM-DD date or null.');
  } else {
    cleaned.lastDailyDate = d.lastDailyDate;
  }

  // Daily completions
  if (!isPlainObject(d.dailyCompletions)) {
    ctx.addError('data.dailyCompletions must be an object.');
  } else if (ctx.checkDangerousKeys(d.dailyCompletions, 'data.dailyCompletions')) {
    const entries = Object.entries(d.dailyCompletions);
    if (entries.length > MAX_DAILY_COMPLETIONS_ENTRIES) {
      ctx.addError('data.dailyCompletions contains too many entries.');
    } else {
      for (const [dateKey, val] of entries) {
        const path = `data.dailyCompletions["${dateKey}"]`;
        if (!isValidDateKey(dateKey)) {
          ctx.addError(`${path} has an invalid date key.`);
          continue;
        }
        if (!isPlainObject(val)) {
          ctx.addError(`${path} must be an object.`);
          continue;
        }
        ctx.checkAllowedKeys(
          val,
          new Set(['date', 'difficulty', 'score', 'total', 'timeSec', 'perfect']),
          path
        );
        if (!isValidDateKey(val.date) || val.date !== dateKey) {
          ctx.addError(`${path}.date must match its date key "${dateKey}".`);
        }
        if (!isValidDifficulty(val.difficulty)) {
          ctx.addError(`${path}.difficulty must be 0, 1, or 2.`);
        }
        if (!isNonNegInt(val.total) || val.total < 1) {
          ctx.addError(`${path}.total must be an integer of at least 1.`);
        }
        if (!isNonNegInt(val.score)) {
          ctx.addError(`${path}.score must be a non-negative integer.`);
        } else if (isNonNegInt(val.total) && val.score > val.total) {
          ctx.addError(`${path}.score cannot exceed total.`);
        }
        if (!isNonNegFinite(val.timeSec)) {
          ctx.addError(`${path}.timeSec must be a non-negative finite number.`);
        }
        if (typeof val.perfect !== 'boolean') {
          ctx.addError(`${path}.perfect must be a boolean.`);
        }
      }
      cleaned.dailyCompletions = d.dailyCompletions;
    }
  }

  // Optional Daily 5 completions (additive in v1 backups; omitted in legacy 35-field backups)
  if (hasOwn(d, 'dailyFiveCompletions') && d.dailyFiveCompletions !== undefined) {
    if (!isPlainObject(d.dailyFiveCompletions)) {
      ctx.addError('data.dailyFiveCompletions must be an object.');
    } else if (ctx.checkDangerousKeys(d.dailyFiveCompletions, 'data.dailyFiveCompletions')) {
      const entries = Object.entries(d.dailyFiveCompletions);
      if (entries.length > MAX_DAILY_COMPLETIONS_ENTRIES) {
        ctx.addError('data.dailyFiveCompletions contains too many entries.');
      } else {
        for (const [dateKey, val] of entries) {
          const path = `data.dailyFiveCompletions["${dateKey}"]`;
          if (!isValidDateKey(dateKey)) {
            ctx.addError(`${path} has an invalid date key.`);
            continue;
          }
          if (!isPlainObject(val)) {
            ctx.addError(`${path} must be an object.`);
            continue;
          }
          ctx.checkAllowedKeys(
            val,
            new Set(['date', 'difficulty', 'score', 'total', 'timeSec', 'results', 'version']),
            path
          );
          if (
            hasOwn(val, 'version') &&
            val.version !== undefined &&
            val.version !== 1 &&
            val.version !== 2 &&
            val.version !== 3
          ) {
            ctx.addError(`${path}.version must be 1, 2, or 3 when present.`);
          }
          if (!isValidDateKey(val.date) || val.date !== dateKey) {
            ctx.addError(`${path}.date must match its date key "${dateKey}".`);
          }
          if (!isValidDifficulty(val.difficulty)) {
            ctx.addError(`${path}.difficulty must be 0, 1, or 2.`);
          }
          if (val.total !== 5) {
            ctx.addError(`${path}.total must be 5.`);
          }
          if (!isNonNegInt(val.score) || val.score > 5) {
            ctx.addError(`${path}.score must be an integer between 0 and 5.`);
          }
          if (!isNonNegFinite(val.timeSec)) {
            ctx.addError(`${path}.timeSec must be a non-negative finite number.`);
          }
          if (
            !Array.isArray(val.results) ||
            val.results.length !== 5 ||
            !val.results.every((entry) => typeof entry === 'boolean')
          ) {
            ctx.addError(`${path}.results must be an array of 5 booleans.`);
          } else if (isNonNegInt(val.score) && val.results.filter(Boolean).length !== val.score) {
            ctx.addError(`${path}.score must match the number of true entries in results.`);
          }
        }
        cleaned.dailyFiveCompletions = d.dailyFiveCompletions;
      }
    }
  }

  // Completed rotating challenges
  if (!isPlainObject(d.completedChallenges)) {
    ctx.addError('data.completedChallenges must be an object.');
  } else if (ctx.checkDangerousKeys(d.completedChallenges, 'data.completedChallenges')) {
    const entries = Object.entries(d.completedChallenges);
    if (entries.length > MAX_COMPLETED_CHALLENGES_ENTRIES) {
      ctx.addError('data.completedChallenges contains too many entries.');
    } else {
      for (const [id, ts] of entries) {
        if (!id.trim() || id.length > 160) {
          ctx.addError('data.completedChallenges contains an invalid challenge ID.');
          break;
        }
        if (!isNonNegFinite(ts, MAX_TIMESTAMP_MS)) {
          ctx.addError(`data.completedChallenges["${id}"] must be a valid timestamp.`);
        }
      }
      cleaned.completedChallenges = d.completedChallenges;
    }
  }

  // Daily quests
  if (!isValidDateKey(d.dailyQuestsDate)) {
    ctx.addError('data.dailyQuestsDate must be a valid YYYY-MM-DD date.');
  } else {
    cleaned.dailyQuestsDate = d.dailyQuestsDate;
  }

  if (!Array.isArray(d.dailyQuests)) {
    ctx.addError('data.dailyQuests must be an array.');
  } else if (d.dailyQuests.length > MAX_DAILY_QUESTS_IN_BACKUP) {
    ctx.addError(
      `data.dailyQuests contains too many entries (${d.dailyQuests.length}; maximum ${MAX_DAILY_QUESTS_IN_BACKUP}).`
    );
  } else {
    for (let i = 0; i < d.dailyQuests.length; i++) {
      const q = d.dailyQuests[i];
      const path = `data.dailyQuests[${i}]`;
      if (!isPlainObject(q)) {
        ctx.addError(`${path} must be an object.`);
        continue;
      }
      ctx.checkAllowedKeys(
        q,
        new Set([
          'id',
          'title',
          'description',
          'kind',
          'target',
          'progress',
          'xpReward',
          'claimed',
        ]),
        path
      );
      if (typeof q.id !== 'string' || q.id.trim().length === 0 || q.id.length > 160) {
        ctx.addError(`${path}.id must be a non-empty string.`);
      }
      if (typeof q.title !== 'string' || q.title.length > MAX_STRING_LENGTH) {
        ctx.addError(`${path}.title must be a string.`);
      }
      if (typeof q.description !== 'string' || q.description.length > MAX_STRING_LENGTH) {
        ctx.addError(`${path}.description must be a string.`);
      }
      if (typeof q.kind !== 'string' || !VALID_QUEST_KINDS.has(q.kind as DailyQuest['kind'])) {
        ctx.addError(`${path}.kind is invalid.`);
      }
      if (!isNonNegInt(q.target) || q.target < 1) {
        ctx.addError(`${path}.target must be an integer of at least 1.`);
      }
      if (!isNonNegInt(q.progress)) {
        ctx.addError(`${path}.progress must be a non-negative integer.`);
      } else if (isNonNegInt(q.target) && q.progress > q.target) {
        ctx.addError(`${path}.progress cannot exceed target.`);
      }
      if (!isNonNegInt(q.xpReward, MAX_XP)) {
        ctx.addError(`${path}.xpReward must be a non-negative integer.`);
      }
      if (typeof q.claimed !== 'boolean') {
        ctx.addError(`${path}.claimed must be a boolean.`);
      } else if (q.claimed && isNonNegInt(q.progress) && isNonNegInt(q.target) && q.progress < q.target) {
        ctx.addWarning(`${path} was marked claimed before completion and will be reset to unclaimed.`);
      }
    }
    cleaned.dailyQuests = d.dailyQuests;
  }

  // Audio settings
  if (!isPlainObject(d.audio)) {
    ctx.addError('data.audio must be an object.');
  } else {
    const a = d.audio;
    ctx.checkAllowedKeys(
      a,
      new Set(['sfxEnabled', 'sfxVolume', 'musicEnabled', 'musicVolume', 'hapticsEnabled']),
      'data.audio'
    );
    if (typeof a.sfxEnabled !== 'boolean') {
      ctx.addError('data.audio.sfxEnabled must be a boolean.');
    }
    if (typeof a.musicEnabled !== 'boolean') {
      ctx.addError('data.audio.musicEnabled must be a boolean.');
    }
    if (typeof a.hapticsEnabled !== 'boolean') {
      ctx.addError('data.audio.hapticsEnabled must be a boolean.');
    }
    if (typeof a.sfxVolume !== 'number' || !Number.isFinite(a.sfxVolume) || a.sfxVolume < 0 || a.sfxVolume > 1) {
      ctx.addError('data.audio.sfxVolume must be a number between 0 and 1.');
    }
    if (typeof a.musicVolume !== 'number' || !Number.isFinite(a.musicVolume) || a.musicVolume < 0 || a.musicVolume > 1) {
      ctx.addError('data.audio.musicVolume must be a number between 0 and 1.');
    }
    cleaned.audio = a;
  }

  // Cosmetic settings
  if (!isPlainObject(d.cosmetics)) {
    ctx.addError('data.cosmetics must be an object.');
  } else {
    const c = d.cosmetics;
    ctx.checkAllowedKeys(
      c,
      new Set(['theme', 'padStyle', 'crest', 'avatarFrame', 'reducedMotion']),
      'data.cosmetics'
    );
    const cosmOut: Record<string, unknown> = {};
    if (typeof c.theme !== 'string') {
      ctx.addError('data.cosmetics.theme must be a string.');
    } else if (!VALID_THEME_SET.has(c.theme as ThemeId)) {
      ctx.addWarning(`Unrecognized theme "${c.theme}" will use the default theme.`);
    } else {
      cosmOut.theme = c.theme;
    }

    if (typeof c.padStyle !== 'string') {
      ctx.addError('data.cosmetics.padStyle must be a string.');
    } else if (!VALID_PAD_SET.has(c.padStyle as PadStyleId)) {
      ctx.addWarning(`Unrecognized pad style "${c.padStyle}" will use the default style.`);
    } else {
      cosmOut.padStyle = c.padStyle;
    }

    if (typeof c.crest !== 'string') {
      ctx.addError('data.cosmetics.crest must be a string.');
    } else if (!VALID_CREST_SET.has(c.crest as CrestId)) {
      ctx.addWarning(`Unrecognized crest "${c.crest}" will use the default crest.`);
    } else {
      cosmOut.crest = c.crest;
    }

    if (c.avatarFrame !== undefined) {
      if (typeof c.avatarFrame !== 'string') {
        ctx.addError('data.cosmetics.avatarFrame must be a string.');
      } else if (!VALID_AVATAR_FRAME_SET.has(c.avatarFrame as AvatarFrameId)) {
        ctx.addError(`Unrecognized avatar frame "${c.avatarFrame}".`);
      } else {
        cosmOut.avatarFrame = c.avatarFrame;
      }
    }

    if (typeof c.reducedMotion !== 'boolean') {
      ctx.addError('data.cosmetics.reducedMotion must be a boolean.');
    } else {
      cosmOut.reducedMotion = c.reducedMotion;
    }
    cleaned.cosmetics = cosmOut;
  }

  // Optional permanent cosmetic unlocks (omitted in earlier backups)
  if (d.unlockedPads !== undefined) {
    if (!Array.isArray(d.unlockedPads)) {
      ctx.addError('data.unlockedPads must be an array.');
    } else {
      const validPads: PadStyleId[] = [];
      for (const item of d.unlockedPads) {
        if (typeof item !== 'string') {
          ctx.addWarning('Ignored a non-string entry in data.unlockedPads.');
        } else if (!VALID_PAD_SET.has(item)) {
          ctx.addWarning(`Unrecognized unlocked pad "${item}" was ignored.`);
        } else if (!validPads.includes(item as PadStyleId)) {
          validPads.push(item as PadStyleId);
        }
      }
      cleaned.unlockedPads = validPads;
    }
  }

  if (d.unlockedThemes !== undefined) {
    if (!Array.isArray(d.unlockedThemes)) {
      ctx.addError('data.unlockedThemes must be an array.');
    } else {
      const validThemes: ThemeId[] = [];
      for (const item of d.unlockedThemes) {
        if (typeof item !== 'string') {
          ctx.addWarning('Ignored a non-string entry in data.unlockedThemes.');
        } else if (!VALID_THEME_SET.has(item)) {
          ctx.addWarning(`Unrecognized unlocked theme "${item}" was ignored.`);
        } else if (!validThemes.includes(item as ThemeId)) {
          validThemes.push(item as ThemeId);
        }
      }
      cleaned.unlockedThemes = validThemes;
    }
  }

  // Optional permanent human-avatar unlocks & independent mastery (omitted in earlier backups)
  if (hasOwn(d, 'unlockedAvatars') && d.unlockedAvatars !== undefined) {
    if (!Array.isArray(d.unlockedAvatars)) {
      ctx.addError('data.unlockedAvatars must be an array.');
    } else {
      const validAvatars: HumanAvatarId[] = [];
      for (const item of d.unlockedAvatars) {
        if (typeof item !== 'string') {
          ctx.addWarning('Ignored a non-string entry in data.unlockedAvatars.');
        } else if (!isValidHumanAvatarId(item)) {
          ctx.addWarning(`Unrecognized unlocked avatar "${item}" was ignored.`);
        } else if (!validAvatars.includes(item)) {
          validAvatars.push(item);
        }
      }
      cleaned.unlockedAvatars = validAvatars;
    }
  }

  if (hasOwn(d, 'avatarMastery') && d.avatarMastery !== undefined) {
    if (!isPlainObject(d.avatarMastery)) {
      ctx.addError('data.avatarMastery must be an object.');
    } else if (ctx.checkDangerousKeys(d.avatarMastery, 'data.avatarMastery')) {
      const masteryOut: Record<string, number> = {};
      for (const [id, val] of Object.entries(d.avatarMastery)) {
        if (!isValidHumanAvatarId(id)) {
          ctx.addWarning(`Ignored unrecognized avatar mastery entry "${id}".`);
          continue;
        }
        if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
          ctx.addWarning(`Ignored invalid mastery XP value for avatar "${id}".`);
          continue;
        }
        masteryOut[id] = Math.min(MAX_AVATAR_MASTERY_XP, Math.floor(val));
      }
      cleaned.avatarMastery = masteryOut;
    }
  }

  if (hasOwn(d, 'avatarStats') && d.avatarStats !== undefined) {
    if (!isPlainObject(d.avatarStats)) {
      ctx.addError('data.avatarStats must be an object.');
    } else if (ctx.checkDangerousKeys(d.avatarStats, 'data.avatarStats')) {
      const statsOut: Record<string, { answered: number; correct: number }> = {};
      for (const [id, val] of Object.entries(d.avatarStats)) {
        if (!isValidHumanAvatarId(id)) {
          ctx.addWarning(`Ignored unrecognized avatar stats entry "${id}".`);
          continue;
        }
        if (!isPlainObject(val)) {
          ctx.addWarning(`Ignored invalid stats entry for avatar "${id}".`);
          continue;
        }
        const answered = isNonNegInt(val.answered, MAX_AVATAR_STAT_COUNT) ? val.answered : -1;
        const correct = isNonNegInt(val.correct, MAX_AVATAR_STAT_COUNT) ? val.correct : -1;
        if (answered < 0 || correct < 0) {
          ctx.addWarning(`Ignored invalid numeric values in avatarStats["${id}"].`);
          continue;
        }
        if (correct > answered) {
          ctx.addWarning(`Clamped avatarStats["${id}"].correct to answered.`);
          statsOut[id] = { answered, correct: answered };
        } else {
          statsOut[id] = { answered, correct };
        }
      }
      cleaned.avatarStats = statsOut;
    }
  }

  if (ctx.errors.length > 0) {
    return { ok: false, errors: ctx.errors };
  }

  // Run through the existing profile sanitizer without day-rollover so preview
  // displays the backup's recorded streaks accurately and never reads legacy keys.
  const sanitized = sanitizeProfile(cleaned, {
    refreshDay: false,
    skipLegacyMigration: true,
    referenceDate,
  });
  const profile = JSON.parse(JSON.stringify(sanitized)) as PlayerProfile;
  const preview = buildBackupPreview(
    profile,
    exportedAt,
    BACKUP_FORMAT_VERSION,
    appVersion,
    referenceDate
  );

  if (preview.isOlderDate && profile.dailyStreak > 0) {
    ctx.addWarning(
      'This backup is from an earlier date. Today’s daily quests will refresh and the expired daily streak will reset when restored (your longest streak is kept).'
    );
  } else if (profile.dailyQuestsDate !== getTodayKey(referenceDate)) {
    ctx.addWarning('Daily quests from an earlier date will refresh to today when restored.');
  }

  return {
    ok: true,
    profile,
    preview,
    warnings: ctx.finalizeWarnings(),
    exportedAt,
    backupVersion: BACKUP_FORMAT_VERSION,
    appVersion,
  };
}

/**
 * Parses and strictly validates raw JSON text from a backup file.
 */
export function parseAndValidateBackupJson(
  rawJson: string,
  referenceDate = new Date()
): BackupValidationResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, errors: ['The backup file is empty.'] };
  }
  if (rawJson.length > MAX_BACKUP_TEXT_LENGTH) {
    return {
      ok: false,
      errors: ['This backup file exceeds the maximum supported size (2 MB).'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      errors: ['The selected file does not contain valid JSON.'],
    };
  }

  return validateBackupData(parsed, referenceDate);
}

/**
 * Safely restores a validated backup JSON string into localStorage:
 * 1. Flushes pending current-profile changes (if provided).
 * 2. Snapshots the current saved profile raw string in memory.
 * 3. Re-validates the complete backup JSON from scratch.
 * 4. Prepares the complete restored profile (with standard day-rollover migration)
 *    without modifying storage yet.
 * 5. Writes the serialized profile to STORAGE_KEY in a single setItem call.
 * 6. Reads it back and verifies exact equality and valid parse.
 * 7. On any write or verification failure, rolls back the snapshot (or removes
 *    STORAGE_KEY if no saved profile existed previously) and reports failure.
 */
export function restoreBackupFromJson(
  rawJson: string,
  options: RestoreBackupOptions = {}
): RestoreBackupResult {
  const referenceDate = options.referenceDate ?? new Date();
  const storage: StorageLike | undefined =
    options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);

  if (!storage) {
    return {
      ok: false,
      error: 'Local storage is unavailable in this browser. Your progress was not changed.',
      rolledBack: true,
    };
  }

  // Step 1: Flush pending current-profile changes before snapshotting.
  try {
    options.flushPendingChanges?.();
  } catch {
    // Proceed safely; we will still snapshot whatever is currently stored.
  }

  // Step 2: Snapshot the current saved profile in memory.
  let previousRaw: string | null = null;
  let hadExistingKey = false;
  try {
    previousRaw = storage.getItem(STORAGE_KEY);
    hadExistingKey = previousRaw !== null;
  } catch {
    return {
      ok: false,
      error: 'Could not read current local save data. Your progress was not changed.',
      rolledBack: true,
    };
  }

  // Step 3: Re-validate the complete backup before touching storage.
  const validation = parseAndValidateBackupJson(rawJson, referenceDate);
  if (!validation.ok) {
    return {
      ok: false,
      error: validation.errors[0] ?? 'The selected backup is invalid.',
      errors: validation.errors,
      rolledBack: true,
    };
  }

  // Step 4: Prepare the complete restored profile in memory (matching loadProfile behavior).
  const refreshed = refreshProfileForNewDay(validation.profile, referenceDate);
  const preparedProfile = JSON.parse(
    JSON.stringify(
      sanitizeProfile(refreshed, {
        refreshDay: false,
        skipLegacyMigration: true,
        referenceDate,
      })
    )
  ) as PlayerProfile;
  const serialized = JSON.stringify(preparedProfile);

  const attemptRollback = (): boolean => {
    try {
      if (hadExistingKey && previousRaw !== null) {
        storage.setItem(STORAGE_KEY, previousRaw);
        return storage.getItem(STORAGE_KEY) === previousRaw;
      }
      storage.removeItem(STORAGE_KEY);
      return storage.getItem(STORAGE_KEY) === null;
    } catch {
      return false;
    }
  };

  // Step 5: Write atomically (single localStorage.setItem call on STORAGE_KEY).
  try {
    storage.setItem(STORAGE_KEY, serialized);
  } catch {
    const rolledBack = attemptRollback();
    return {
      ok: false,
      error: rolledBack
        ? 'Could not write the backup to browser storage (storage may be full or blocked). Your previous progress was preserved.'
        : 'Could not write the backup to browser storage, and restoring the previous snapshot could not be verified. Please export your current progress from another backup if needed.',
      rolledBack,
    };
  }

  // Step 6: Read back and verify the written payload matches completely.
  let verified = false;
  try {
    const readBack = storage.getItem(STORAGE_KEY);
    if (readBack === serialized) {
      const reparsed = JSON.parse(readBack) as unknown;
      const rechecked = sanitizeProfile(reparsed, {
        refreshDay: false,
        skipLegacyMigration: true,
        referenceDate,
      });
      verified = JSON.stringify(rechecked) === serialized;
    }
  } catch {
    verified = false;
  }

  if (!verified) {
    const rolledBack = attemptRollback();
    return {
      ok: false,
      error: rolledBack
        ? 'Verification failed after saving the backup. Your previous progress was restored safely.'
        : 'Verification failed after saving the backup, and automatic rollback could not be confirmed.',
      rolledBack,
    };
  }

  return {
    ok: true,
    profile: preparedProfile,
    warnings: validation.warnings,
    preview: validation.preview,
  };
}
