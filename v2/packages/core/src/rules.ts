export type Confidence = 1 | 2 | 3 | 4 | 5;

export interface RatedTopic {
  subjectId: string;
  topicId: string;
  /** Confidence after decay; see currentConfidence. */
  confidence: number;
}

export interface StudySession {
  completedAt: Date;
  minutes: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Confidence drops by 1 for every full `retentionDropDays` since it was rated, to a minimum of 1. */
export function currentConfidence(
  rated: Confidence,
  ratedAt: Date,
  retentionDropDays: number,
  now: Date,
): Confidence {
  const days = Math.max(0, now.getTime() - ratedAt.getTime()) / DAY_MS;
  return Math.max(1, rated - Math.floor(days / retentionDropDays)) as Confidence;
}

export function retentionPercent(confidences: number[]): number {
  if (confidences.length === 0) return 0;
  const total = confidences.reduce((sum, c) => sum + c, 0);
  return Math.round((total / (confidences.length * 5)) * 100);
}

export function reviewPriority(confidence: number): 'high' | 'medium' | null {
  if (confidence <= 2) return 'high';
  if (confidence <= 3) return 'medium';
  return null;
}

/** The weakest topic needing review from each subject, weakest first. */
export function reviewQueue<T extends RatedTopic>(topics: T[]): T[] {
  const weakest = new Map<string, T>();
  for (const topic of topics) {
    if (reviewPriority(topic.confidence) === null) continue;
    const current = weakest.get(topic.subjectId);
    if (!current || topic.confidence < current.confidence) weakest.set(topic.subjectId, topic);
  }
  return [...weakest.values()].sort((a, b) => a.confidence - b.confidence);
}

/** Calendar day in the student's timezone, as YYYY-MM-DD. */
function localDay(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function previousDay(day: string): string {
  return new Date(Date.parse(day) - DAY_MS).toISOString().slice(0, 10);
}

export function minutesToday(sessions: StudySession[], timeZone: string, now: Date): number {
  const today = localDay(now, timeZone);
  return sessions
    .filter((s) => localDay(s.completedAt, timeZone) === today)
    .reduce((sum, s) => sum + s.minutes, 0);
}

/** Consecutive days studied. Not studying yet today does not break the streak. */
export function streakDays(sessions: StudySession[], timeZone: string, now: Date): number {
  const studied = new Set(sessions.map((s) => localDay(s.completedAt, timeZone)));
  let day = localDay(now, timeZone);
  if (!studied.has(day)) day = previousDay(day);
  let streak = 0;
  while (studied.has(day)) {
    streak++;
    day = previousDay(day);
  }
  return streak;
}
