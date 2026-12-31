import { curriculum } from './curriculum';
import type { Confidence } from './rules';

/** Where the original site kept all progress, in the browser's localStorage. */
export const LEGACY_STORAGE_KEY = 'arkendon_users';

export interface LegacyProgress {
  /** Entry to remove once imported. */
  key: string;
  /** False when a bug in the original site saved it without an owner, so the student must confirm. */
  ownerKnown: boolean;
  specificationIds: string[];
  ratings: { topicId: string; confidence: Confidence }[];
  retentionDropDays: number;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWithin = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function parse(raw: string | null): Json {
  try {
    const db: unknown = JSON.parse(raw ?? '{}');
    return isObject(db) ? db : {};
  } catch {
    return {};
  }
}

export function readLegacyProgress(raw: string | null, email: string): LegacyProgress | null {
  const db = parse(raw);
  for (const key of [email.toLowerCase(), 'undefined']) {
    const entry = db[key];
    if (!isObject(entry) || !isObject(entry.subjects)) continue;

    const specificationIds: string[] = [];
    const ratings: LegacyProgress['ratings'] = [];
    for (const subject of curriculum) {
      const old = entry.subjects[subject.name];
      if (!isObject(old)) continue;
      const spec = subject.specifications.find((s) => s.name === old.board);
      if (!spec) continue;
      specificationIds.push(spec.id);
      const oldRatings = isObject(old.subtopics) ? old.subtopics : {};
      for (const topic of spec.topics) {
        const confidence = oldRatings[topic.legacyName ?? topic.name];
        if (isWithin(confidence, 1, 5)) {
          ratings.push({ topicId: topic.id, confidence: confidence as Confidence });
        }
      }
    }
    if (specificationIds.length === 0) continue;

    const days = entry.retentionDropDays;
    return {
      key,
      ownerKnown: key !== 'undefined',
      specificationIds,
      ratings,
      retentionDropDays: isWithin(days, 1, 14) ? days : 3,
    };
  }
  return null;
}

export function removeLegacyEntry(raw: string | null, key: string): string {
  const { [key]: _removed, ...rest } = parse(raw);
  return JSON.stringify(rest);
}

/** The original site stored plaintext passwords; never leave them behind. */
export function removeLegacyPasswords(raw: string): string {
  const db = parse(raw);
  for (const entry of Object.values(db)) if (isObject(entry)) delete entry.password;
  return JSON.stringify(db);
}
