import { describe, expect, it } from 'vitest';
import {
  curriculum,
  currentConfidence,
  minutesToday,
  retentionPercent,
  reviewQueue,
  streakDays,
} from '../src';

const at = (iso: string) => new Date(iso);

describe('curriculum', () => {
  const specs = curriculum.flatMap((s) => s.specifications);
  const topics = specs.flatMap((s) => s.topics);

  it('keeps everything from the original site', () => {
    expect([curriculum.length, specs.length, topics.length]).toEqual([9, 19, 214]);
  });

  it('has unique IDs', () => {
    expect(new Set(topics.map((t) => t.id)).size).toBe(topics.length);
    expect(new Set(specs.map((s) => s.id)).size).toBe(specs.length);
  });
});

describe('confidence decay', () => {
  const rated = at('2026-03-01T12:00:00Z');
  it.each([
    ['2026-03-01T12:00:00Z', 5],
    ['2026-03-04T11:59:59Z', 5],
    ['2026-03-04T12:00:00Z', 4],
    ['2026-03-07T12:00:00Z', 3],
    ['2027-03-01T12:00:00Z', 1],
    ['2026-02-01T12:00:00Z', 5],
  ])('at %s is %i', (now, expected) => {
    expect(currentConfidence(5, rated, 3, at(now))).toBe(expected);
  });
});

it('calculates retention', () => {
  expect(retentionPercent([])).toBe(0);
  expect(retentionPercent([3, 3])).toBe(60);
  expect(retentionPercent([5, 1, 1])).toBe(47);
});

it('queues the weakest topic per subject, weakest first', () => {
  const queue = reviewQueue([
    { subjectId: 'maths', topicId: 'm1', confidence: 3 },
    { subjectId: 'history', topicId: 'h1', confidence: 2 },
    { subjectId: 'history', topicId: 'h2', confidence: 1 },
    { subjectId: 'physics', topicId: 'p1', confidence: 4 },
  ]);
  expect(queue.map((t) => t.topicId)).toEqual(['h2', 'm1']);
});

describe('study days', () => {
  const on = (iso: string, minutes = 30) => ({ completedAt: at(iso), minutes });

  it('counts consecutive days, allowing for today not being studied yet', () => {
    const sessions = [on('2026-03-01T10:00Z'), on('2026-03-03T10:00Z'), on('2026-03-04T10:00Z')];
    expect(streakDays(sessions, 'Europe/London', at('2026-03-04T20:00Z'))).toBe(2);
    expect(streakDays(sessions, 'Europe/London', at('2026-03-05T20:00Z'))).toBe(2);
    expect(streakDays(sessions, 'Europe/London', at('2026-03-06T20:00Z'))).toBe(0);
  });

  it('uses the local day, including across a clock change', () => {
    // 23:30Z on 29 March 2026 is already 30 March in London.
    const sessions = [on('2026-03-28T12:00Z'), on('2026-03-29T12:00Z'), on('2026-03-29T23:30Z', 20)];
    const now = at('2026-03-30T09:00Z');
    expect(minutesToday(sessions, 'Europe/London', now)).toBe(20);
    expect(streakDays(sessions, 'Europe/London', now)).toBe(3);
  });
});
