import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, expect, it } from 'vitest';
import { curriculum } from '@arkendon/core';

// Runs the real migrations in an in-process PostgreSQL with a minimal stand-in for Supabase Auth.
const db = new PGlite();
const alice = '00000000-0000-4000-8000-00000000000a';
const bob = '00000000-0000-4000-8000-00000000000b';
const topic = 'maths-aqa/algebra';
const session = '00000000-0000-4000-8000-000000000001';

async function as(user: string | null, sql: string) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [user ?? '']);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return tx.query<Record<string, unknown>>(sql);
  });
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${alice}', 'alice@example.com', '{"username":"Alice"}');
  `);
  const dir = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(file, dir), 'utf8'));
  await db.exec(`insert into auth.users values ('${bob}', 'bob@example.com', null)`);
}, 60_000);

it('loads the same curriculum as the app', async () => {
  const { rows } = await as(null, 'select id, name from topics order by id');
  const expected = curriculum
    .flatMap((s) => s.specifications)
    .flatMap((s) => s.topics)
    .map(({ id, name }) => ({ id, name }));
  const byId = (a: { id?: unknown }, b: { id?: unknown }) => (String(a.id) < String(b.id) ? -1 : 1);
  expect(rows.sort(byId)).toEqual(expected.sort(byId));
});

it('creates profiles for existing and new accounts', async () => {
  const { rows } = await db.query('select username from profiles order by username');
  expect(rows).toEqual([{ username: 'Alice' }, { username: 'bob' }]);
});

it('keeps each student to their own data', async () => {
  await as(alice, `insert into topic_ratings (topic_id, confidence) values ('${topic}', 4)`);
  await as(alice, `insert into user_subjects (subject_id, specification_id) values ('maths', 'maths-aqa')`);
  await as(alice, `insert into study_sessions (id, topic_id, minutes) values ('${session}', '${topic}', 30)`);
  for (const table of ['topic_ratings', 'user_subjects', 'study_sessions']) {
    expect((await as(alice, `select * from ${table}`)).rows).toHaveLength(1);
    expect((await as(bob, `select * from ${table}`)).rows).toHaveLength(0);
    await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  }
  expect((await as(bob, 'select username from profiles')).rows).toEqual([{ username: 'bob' }]);
  expect((await as(bob, 'update topic_ratings set confidence = 1')).affectedRows).toBe(0);
  await expect(
    as(bob, `insert into topic_ratings (user_id, topic_id, confidence) values ('${alice}', 'maths-aqa/number', 1)`),
  ).rejects.toThrow(/row-level security/);
});

it('detects a stale rating update', async () => {
  const update = (confidence: number) =>
    as(alice, `update topic_ratings set confidence = ${confidence} where topic_id = '${topic}' and version = 1`);
  expect((await update(5)).affectedRows).toBe(1);
  expect((await update(2)).affectedRows).toBe(0);
});

it('counts a retried session once', async () => {
  await as(alice, `insert into study_sessions (id, topic_id, minutes)
    values ('${session}', '${topic}', 30) on conflict do nothing`);
  expect((await as(alice, 'select * from study_sessions')).rows).toHaveLength(1);
});

it('rejects invalid data and curriculum edits', async () => {
  await expect(
    as(alice, `insert into topic_ratings (topic_id, confidence) values ('maths-aqa/number', 6)`),
  ).rejects.toThrow(/check constraint/);
  await expect(
    as(alice, `insert into user_subjects (subject_id, specification_id) values ('history', 'maths-aqa')`),
  ).rejects.toThrow(/foreign key/);
  await expect(as(alice, 'delete from topics')).rejects.toThrow(/permission denied/);
});

it('accepts the upserts the app sends', async () => {
  const upsert = (confidence: number, action: string) =>
    as(bob, `insert into topic_ratings (topic_id, confidence) values ('${topic}', ${confidence})
      on conflict (user_id, topic_id) do ${action} returning confidence, version`);
  const overwrite = 'update set topic_id = excluded.topic_id, confidence = excluded.confidence';
  expect((await upsert(2, 'nothing')).rows).toEqual([{ confidence: 2, version: 1 }]);
  expect((await upsert(5, 'nothing')).rows).toEqual([]);
  expect((await upsert(5, overwrite)).rows).toEqual([{ confidence: 5, version: 2 }]);

  for (const spec of ['geography-aqa', 'geography-edexcel-spec-a']) {
    await as(bob, `insert into user_subjects (subject_id, specification_id) values ('geography', '${spec}')
      on conflict (user_id, subject_id) do update
      set subject_id = excluded.subject_id, specification_id = excluded.specification_id`);
  }
  const { rows } = await as(bob, 'select specification_id from user_subjects');
  expect(rows).toEqual([{ specification_id: 'geography-edexcel-spec-a' }]);
});
