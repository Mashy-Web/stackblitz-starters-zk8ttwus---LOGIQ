import type { Confidence, Rating, SavedSession } from '@arkendon/core';
import { createClient } from '@supabase/supabase-js';
import type { Backend } from './types';

const PAGE_SIZE = 1000;

interface RatingRow {
  topic_id: string;
  confidence: Confidence;
  rated_at: string;
  version: number;
}

const toRating = (row: RatingRow): Rating => ({
  confidence: row.confidence,
  ratedAt: new Date(row.rated_at),
  version: row.version,
});

export function createSupabaseBackend(url: string, key: string, siteUrl: string): Backend {
  // Read before createClient, which clears these details from the address.
  const link = new URLSearchParams(window.location.hash.slice(1));
  const client = createClient(url, key);
  const { auth } = client;

  async function loadSessions(): Promise<SavedSession[]> {
    const sessions: SavedSession[] = [];
    for (;;) {
      const { data } = await client
        .from('study_sessions')
        .select('id, topic_id, minutes, completed_at')
        .order('completed_at', { ascending: false })
        .order('id')
        .range(sessions.length, sessions.length + PAGE_SIZE - 1)
        .throwOnError();
      sessions.push(
        ...data.map((row) => ({
          id: row.id as string,
          topicId: row.topic_id as string,
          minutes: row.minutes as number,
          completedAt: new Date(row.completed_at),
        })),
      );
      if (data.length < PAGE_SIZE) return sessions;
    }
  }

  return {
    practice: false,
    recovery: link.get('type') === 'recovery',
    linkError: link.get('error_description'),

    onUserChange(callback) {
      // Don't call other auth methods inside this callback: supabase-js can deadlock.
      const { data } = auth.onAuthStateChange((_event, session) => {
        callback(session ? { id: session.user.id, email: session.user.email ?? '' } : null);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp(username, email, password) {
      const { data, error } = await auth.signUp({
        email,
        password,
        options: { data: { username }, emailRedirectTo: siteUrl },
      });
      if (error) throw error;
      // Supabase reports an existing account as a user with no identities, and sends no email.
      if (data.user?.identities?.length === 0) {
        throw new Error(
          "That email is already registered. Sign in, or reset your password if you've forgotten it.",
        );
      }
      return data.session ? 'signed-in' : 'verify-email';
    },

    async signIn(email, password) {
      const { error } = await auth.signInWithPassword({ email, password });
      if (error?.code === 'email_not_confirmed') return 'verify-email';
      if (error) throw error;
      return 'signed-in';
    },

    async resendVerification(email) {
      const { error } = await auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: siteUrl },
      });
      if (error) throw error;
    },

    async signOut() {
      const { error } = await auth.signOut({ scope: 'local' });
      if (!error) return;
      // Offline: supabase-js may keep the session, so clear it from this device.
      for (const name of Object.keys(localStorage)) {
        if (name.startsWith('sb-') && name.includes('-auth-token')) localStorage.removeItem(name);
      }
      window.location.reload();
    },

    async requestPasswordReset(email) {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: siteUrl });
      if (error) throw error;
    },

    async updatePassword(password) {
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
    },

    // Row Level Security limits every query to the signed-in student.
    async load() {
      const [profile, subjects, ratings, sessions] = await Promise.all([
        client.from('profiles').select('username, retention_drop_days, timezone').single().throwOnError(),
        client.from('user_subjects').select('subject_id, specification_id').throwOnError(),
        client.from('topic_ratings').select('topic_id, confidence, rated_at, version').throwOnError(),
        loadSessions(),
      ]);
      return {
        profile: {
          username: profile.data.username,
          retentionDropDays: profile.data.retention_drop_days,
          timezone: profile.data.timezone,
        },
        subjects: Object.fromEntries(subjects.data.map((r) => [r.subject_id, r.specification_id])),
        ratings: Object.fromEntries((ratings.data as RatingRow[]).map((r) => [r.topic_id, toRating(r)])),
        sessions,
      };
    },

    async updateProfile(userId, profile) {
      await client
        .from('profiles')
        .update({
          username: profile.username,
          retention_drop_days: profile.retentionDropDays,
          timezone: profile.timezone,
        })
        .eq('id', userId)
        .throwOnError();
    },

    // Ordered so that a failure part-way loses nothing and can simply be retried.
    async saveSubjects(subjects, ratings, overwrite) {
      if (ratings.length > 0) {
        await client
          .from('topic_ratings')
          .upsert(
            ratings.map((r) => ({ topic_id: r.topicId, confidence: r.confidence })),
            { onConflict: 'user_id,topic_id', ignoreDuplicates: !overwrite },
          )
          .throwOnError();
      }
      await client
        .from('user_subjects')
        .upsert(
          Object.entries(subjects).map(([subject_id, specification_id]) => ({ subject_id, specification_id })),
          { onConflict: 'user_id,subject_id' },
        )
        .throwOnError();
      await client
        .from('user_subjects')
        .delete()
        .not('subject_id', 'in', `(${Object.keys(subjects).join(',')})`)
        .throwOnError();
    },

    async saveRating({ topicId, confidence }, version) {
      const table = client.from('topic_ratings');
      const columns = 'topic_id, confidence, rated_at, version';
      const { data } =
        version === null
          ? await table
              .upsert(
                { topic_id: topicId, confidence },
                { onConflict: 'user_id,topic_id', ignoreDuplicates: true },
              )
              .select(columns)
              .throwOnError()
          : await table
              .update({ confidence })
              .eq('topic_id', topicId)
              .eq('version', version)
              .select(columns)
              .throwOnError();
      const row = (data as RatingRow[])[0];
      return row ? toRating(row) : null;
    },

    async addSession(session) {
      await client
        .from('study_sessions')
        .upsert(
          {
            id: session.id,
            topic_id: session.topicId,
            minutes: session.minutes,
            completed_at: session.completedAt.toISOString(),
          },
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .throwOnError();
    },
  };
}
