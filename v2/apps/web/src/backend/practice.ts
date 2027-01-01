import type { StudentData } from '@arkendon/core';
import type { Backend, User } from './types';

const KEY = 'arkendon_practice';

interface Store {
  currentEmail: string | null;
  students: Record<string, StudentData>;
}

const DATE_FIELDS = new Set(['ratedAt', 'completedAt']);

function read(): Store {
  const raw = localStorage.getItem(KEY);
  if (!raw) return { currentEmail: null, students: {} };
  return JSON.parse(raw, (key, value) => (DATE_FIELDS.has(key) ? new Date(value) : value));
}

/** Lets developers use the app without Supabase. Passwords are neither checked nor stored. */
export function createPracticeBackend(): Backend {
  const listeners = new Set<(user: User | null) => void>();

  const currentUser = (): User | null => {
    const email = read().currentEmail;
    return email ? { id: email, email } : null;
  };

  function update(change: (store: Store) => void) {
    const store = read();
    change(store);
    localStorage.setItem(KEY, JSON.stringify(store));
  }

  function updateStudent(change: (student: StudentData) => void) {
    update((store) => change(store.students[store.currentEmail!]!));
  }

  function setCurrentEmail(email: string | null) {
    update((store) => {
      store.currentEmail = email;
    });
    for (const listener of listeners) listener(currentUser());
  }

  return {
    practice: true,
    recovery: false,
    linkError: null,

    onUserChange(callback) {
      listeners.add(callback);
      callback(currentUser());
      return () => listeners.delete(callback);
    },

    async signUp(username, email) {
      if (read().students[email]) throw new Error('That practice account already exists. Sign in instead.');
      update((store) => {
        store.students[email] = {
          profile: { username, retentionDropDays: 3, timezone: 'Europe/London' },
          subjects: {},
          ratings: {},
          sessions: [],
        };
      });
      setCurrentEmail(email);
      return 'signed-in';
    },

    async signIn(email) {
      if (!read().students[email]) throw new Error('No practice account with that email. Create one first.');
      setCurrentEmail(email);
      return 'signed-in';
    },

    async resendVerification() {},

    async signOut() {
      setCurrentEmail(null);
    },

    async requestPasswordReset() {
      throw new Error("Practice mode doesn't send email. Any password works, so just sign in.");
    },
    async updatePassword() {},

    async load() {
      const store = read();
      return store.students[store.currentEmail!]!;
    },

    async updateProfile(_userId, profile) {
      updateStudent((student) => {
        student.profile = profile;
      });
    },

    async saveSubjects(subjects, ratings, overwrite) {
      updateStudent((student) => {
        student.subjects = subjects;
        for (const { topicId, confidence } of ratings) {
          const existing = student.ratings[topicId];
          if (existing && !overwrite) continue;
          const version = (existing?.version ?? 0) + 1;
          student.ratings[topicId] = { confidence, ratedAt: new Date(), version };
        }
      });
    },

    async saveRating({ topicId, confidence }, version) {
      const current = read().students[read().currentEmail!]!.ratings[topicId];
      if ((current?.version ?? null) !== version) return null;
      const rating = { confidence, ratedAt: new Date(), version: (version ?? 0) + 1 };
      updateStudent((student) => {
        student.ratings[topicId] = rating;
      });
      return rating;
    },

    async addSession(session) {
      updateStudent((student) => {
        if (!student.sessions.some((s) => s.id === session.id)) student.sessions.push(session);
      });
    },
  };
}
