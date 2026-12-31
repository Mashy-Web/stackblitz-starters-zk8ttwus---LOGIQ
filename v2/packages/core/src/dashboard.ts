import { curriculum } from './curriculum';
import {
  type Confidence,
  type StudySession,
  currentConfidence,
  minutesToday,
  retentionPercent,
  reviewPriority,
  reviewQueue,
  streakDays,
} from './rules';

export interface Profile {
  username: string;
  retentionDropDays: number;
  timezone: string;
}

export interface Rating {
  confidence: Confidence;
  ratedAt: Date;
  /** Increases on every save, so a stale device can't overwrite a newer rating. */
  version: number;
}

export interface SavedSession extends StudySession {
  id: string;
  topicId: string;
}

export interface StudentData {
  profile: Profile;
  /** Subject ID to the chosen specification ID. */
  subjects: Record<string, string>;
  ratings: Record<string, Rating>;
  sessions: SavedSession[];
}

/** Used in onboarding. */
export const DEFAULT_CONFIDENCE: Confidence = 3;
/** Used for subjects added later, and for topics added to the curriculum later. */
export const ADDED_CONFIDENCE: Confidence = 2;

export function buildDashboard(data: StudentData, now: Date) {
  const { retentionDropDays, timezone } = data.profile;

  const subjects = curriculum.flatMap((subject) => {
    const spec = subject.specifications.find((s) => s.id === data.subjects[subject.id]);
    if (!spec) return [];
    const topics = spec.topics.map(({ id, name }) => {
      const rating = data.ratings[id];
      return {
        id,
        name,
        confidence: rating
          ? currentConfidence(rating.confidence, rating.ratedAt, retentionDropDays, now)
          : ADDED_CONFIDENCE,
      };
    });
    return [
      {
        id: subject.id,
        name: subject.name,
        specName: spec.name,
        topics,
        percent: retentionPercent(topics.map((t) => t.confidence)),
        needsReview: topics.filter((t) => reviewPriority(t.confidence) !== null).length,
      },
    ];
  });

  const rated = subjects.flatMap((s) =>
    s.topics.map((t) => ({
      subjectId: s.id,
      subjectName: s.name,
      topicId: t.id,
      topicName: t.name,
      confidence: t.confidence,
    })),
  );

  return {
    subjects,
    queue: reviewQueue(rated),
    percent: retentionPercent(rated.map((t) => t.confidence)),
    streak: streakDays(data.sessions, timezone, now),
    minutesToday: minutesToday(data.sessions, timezone, now),
  };
}

export type Dashboard = ReturnType<typeof buildDashboard>;
