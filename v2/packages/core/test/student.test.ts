import { expect, it } from 'vitest';
import {
  type StudentData,
  buildDashboard,
  readLegacyProgress,
  removeLegacyEntry,
  removeLegacyPasswords,
} from '../src';

const now = new Date('2026-03-10T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

it('builds the dashboard from decayed ratings', () => {
  const data: StudentData = {
    profile: { username: 'Al', retentionDropDays: 3, timezone: 'Europe/London' },
    subjects: { maths: 'maths-aqa' },
    ratings: {
      'maths-aqa/number': { confidence: 5, ratedAt: daysAgo(0), version: 1 },
      'maths-aqa/algebra': { confidence: 5, ratedAt: daysAgo(12), version: 1 },
      // Kept from a removed subject, so it must not count.
      'history-aqa/peacemaking': { confidence: 1, ratedAt: daysAgo(0), version: 1 },
    },
    sessions: [{ id: 'a', topicId: 'maths-aqa/number', minutes: 25, completedAt: now }],
  };
  const dashboard = buildDashboard(data, now);
  expect(dashboard.subjects.map((s) => s.id)).toEqual(['maths']);
  expect(dashboard.queue.map((q) => [q.topicId, q.confidence])).toEqual([['maths-aqa/algebra', 1]]);
  // 5 + 1 + five unrated topics at 2, out of 35
  expect(dashboard.percent).toBe(46);
  expect([dashboard.streak, dashboard.minutesToday]).toEqual([1, 25]);
});

const old = {
  password: 'secret',
  retentionDropDays: 5,
  subjects: {
    'Physics (Triple)': { board: 'AQA', subtopics: { 'Physics ractical Skills': 4, Circuits: 99 } },
    Geography: { board: 'Edexcel Spec B', subtopics: { 'Hazardous Earth': 1 } },
    Latin: { board: 'AQA', subtopics: {} },
  },
};

it('imports progress from the original site, including misspelt topics', () => {
  const raw = JSON.stringify({ 'a@b.com': old });
  expect(readLegacyProgress(raw, 'A@b.com')).toEqual({
    key: 'a@b.com',
    ownerKnown: true,
    specificationIds: ['physics-triple-aqa', 'geography-edexcel-spec-b'],
    ratings: [
      { topicId: 'physics-triple-aqa/physics-practical-skills', confidence: 4 },
      { topicId: 'geography-edexcel-spec-b/hazardous-earth', confidence: 1 },
    ],
    retentionDropDays: 5,
  });
  expect(readLegacyProgress(raw, 'someone@else.com')).toBeNull();
});

it('flags ownerless progress and tolerates bad data', () => {
  expect(readLegacyProgress(JSON.stringify({ undefined: old }), 'a@b.com')?.ownerKnown).toBe(false);
  for (const raw of [null, 'not json', '[]', '{"a@b.com":null}', '{"a@b.com":{"subjects":[]}}']) {
    expect(readLegacyProgress(raw, 'a@b.com')).toBeNull();
  }
});

it('cleans up old storage', () => {
  const raw = JSON.stringify({ 'a@b.com': old, 'c@d.com': old });
  expect(removeLegacyPasswords(raw)).not.toContain('secret');
  expect(Object.keys(JSON.parse(removeLegacyEntry(raw, 'a@b.com')))).toEqual(['c@d.com']);
});
