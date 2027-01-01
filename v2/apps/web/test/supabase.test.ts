// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { createSupabaseBackend } from '../src/backend/supabase';

// Checks the requests we send. The database side is covered by supabase/tests.
interface Call {
  method: string;
  url: URL;
  body: unknown;
  prefer: string;
}
let calls: Call[];
let reply: (call: Call) => unknown;

beforeEach(() => {
  calls = [];
  reply = () => [];
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    const call = {
      method: init.method ?? 'GET',
      url: new URL(input),
      body: init.body ? JSON.parse(String(init.body)) : null,
      prefer: new Headers(init.headers).get('prefer') ?? '',
    };
    calls.push(call);
    return new Response(JSON.stringify(reply(call)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
});

const backend = () => createSupabaseBackend('https://test.supabase.co', 'key', 'https://site.test/');
const row = { topic_id: 't', confidence: 4, rated_at: '2026-01-01T00:00:00Z', version: 2 };

it('loads every page of sessions', async () => {
  const session = { id: 's', topic_id: 't', minutes: 5, completed_at: '2026-01-01T00:00:00Z' };
  reply = ({ url }) => {
    if (url.pathname.endsWith('/profiles')) return { username: 'Al', retention_drop_days: 3, timezone: 'UTC' };
    if (url.pathname.endsWith('/user_subjects')) return [{ subject_id: 'maths', specification_id: 'maths-aqa' }];
    if (url.pathname.endsWith('/topic_ratings')) return [row];
    return Array(url.searchParams.get('offset') === '1000' ? 1 : 1000).fill(session);
  };
  const data = await backend().load();
  expect(data.sessions).toHaveLength(1001);
  expect(data.subjects).toEqual({ maths: 'maths-aqa' });
  expect(data.ratings.t).toEqual({ confidence: 4, ratedAt: new Date('2026-01-01'), version: 2 });
});

it('only updates the rating version it read, and reports a conflict', async () => {
  reply = () => [row];
  expect(await backend().saveRating({ topicId: 't', confidence: 4 }, 1)).toMatchObject({ version: 2 });
  expect(calls[0]).toMatchObject({ method: 'PATCH', body: { confidence: 4 } });
  expect(calls[0]!.url.searchParams.get('version')).toBe('eq.1');
  expect(calls[0]!.url.searchParams.get('topic_id')).toBe('eq.t');
  reply = () => [];
  expect(await backend().saveRating({ topicId: 't', confidence: 4 }, 1)).toBeNull();
});

it('saves ratings before subjects, and removes only subjects no longer taken', async () => {
  await backend().saveSubjects({ maths: 'maths-aqa' }, [{ topicId: 't', confidence: 2 }], false);
  expect(calls.map((c) => [c.method, c.url.pathname.split('/').pop()])).toEqual([
    ['POST', 'topic_ratings'],
    ['POST', 'user_subjects'],
    ['DELETE', 'user_subjects'],
  ]);
  expect(calls[0]!.prefer).toContain('ignore-duplicates');
  expect(calls[1]!.prefer).toContain('merge-duplicates');
  expect(calls[2]!.url.searchParams.get('subject_id')).toBe('not.in.(maths)');
});

it('sends reset links to the website', async () => {
  reply = () => ({});
  await backend().requestPasswordReset('a@b.com');
  expect(calls[0]!.url.searchParams.get('redirect_to')).toBe('https://site.test/');
});

it('says when an email is already registered', async () => {
  reply = () => ({ id: 'u', email: 'a@b.com', identities: [] });
  await expect(backend().signUp('Al', 'a@b.com', 'secret1')).rejects.toThrow(/already registered/);
  reply = () => ({ id: 'u', email: 'a@b.com', identities: [{ id: 'i' }] });
  expect(await backend().signUp('Al', 'a@b.com', 'secret1')).toBe('verify-email');
});
