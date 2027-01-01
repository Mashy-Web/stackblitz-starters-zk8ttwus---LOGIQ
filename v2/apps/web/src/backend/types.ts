import type { Confidence, Profile, Rating, SavedSession, StudentData } from '@arkendon/core';

export interface User {
  id: string;
  email: string;
}

export interface NewRating {
  topicId: string;
  confidence: Confidence;
}

export interface Backend {
  /** Practice mode: nothing leaves this browser and any password works. */
  readonly practice: boolean;
  /** The page was opened from a password reset link. */
  readonly recovery: boolean;
  /** Why an emailed link failed, if it did. */
  readonly linkError: string | null;

  /** Calls back with the current user straight away, then on every change. Returns an unsubscribe function. */
  onUserChange(callback: (user: User | null) => void): () => void;
  signUp(username: string, email: string, password: string): Promise<'signed-in' | 'verify-email'>;
  signIn(email: string, password: string): Promise<'signed-in' | 'verify-email'>;
  resendVerification(email: string): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;

  load(): Promise<StudentData>;
  updateProfile(userId: string, profile: Profile): Promise<void>;
  /** Existing ratings are kept unless `overwrite` is set. */
  saveSubjects(subjects: Record<string, string>, ratings: NewRating[], overwrite: boolean): Promise<void>;
  /** Returns null if the rating was changed elsewhere since `version` was read. */
  saveRating(rating: NewRating, version: number | null): Promise<Rating | null>;
  /** Safe to retry with the same session ID. */
  addSession(session: SavedSession): Promise<void>;
}
