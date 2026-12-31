import {
  ADDED_CONFIDENCE,
  type Confidence,
  LEGACY_STORAGE_KEY,
  type Profile,
  type SavedSession,
  type StudentData,
  buildDashboard,
  curriculum,
  readLegacyProgress,
  removeLegacyEntry,
} from '@arkendon/core';
import { useCallback, useEffect, useState } from 'react';
import type { Backend, User } from '../backend';
import type { NewRating } from '../backend/types';
import { useAction } from '../useAction';
import { DashboardView } from './DashboardView';
import { ManageSubjects } from './ManageSubjects';
import { Onboarding } from './Onboarding';
import { Settings } from './Settings';
import { TimerDialog } from './TimerDialog';

interface Props {
  backend: Backend;
  user: User;
  onSignOut: () => Promise<void>;
}

type Dialog = { name: 'timer'; topicId?: string } | { name: 'subjects' } | { name: 'settings' };

function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';
}

export function StudentApp({ backend, user, onSignOut }: Props) {
  const [data, setData] = useState<StudentData>();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');
  const [legacy, setLegacy] = useState(() =>
    readLegacyProgress(localStorage.getItem(LEGACY_STORAGE_KEY), user.email),
  );
  const { busy, error, run } = useAction();

  const reload = useCallback(async () => setData(await backend.load()), [backend]);
  useEffect(() => {
    void run(reload);
    // `run` only sets state, so it doesn't need to trigger a reload.
  }, [reload]);

  if (!data) {
    return (
      <main className="container">
        {error ? (
          <>
            <p className="error-msg" role="alert">
              {error}
            </p>
            <button className="btn-primary" disabled={busy} onClick={() => run(reload)}>
              Try Again
            </button>
            <button className="btn-secondary" onClick={() => run(onSignOut)}>
              Sign Out
            </button>
          </>
        ) : (
          <p>Loading your subjects…</p>
        )}
      </main>
    );
  }

  async function setUp(subjects: Record<string, string>, ratings: NewRating[], retentionDropDays: number) {
    await backend.updateProfile(user.id, {
      ...data!.profile,
      retentionDropDays,
      timezone: browserTimezone(),
    });
    await backend.saveSubjects(subjects, ratings, true);
    await reload();
  }

  async function importLegacy() {
    if (!legacy) return;
    const subjects = Object.fromEntries(
      curriculum.flatMap((s) =>
        s.specifications.filter((sp) => legacy.specificationIds.includes(sp.id)).map((sp) => [s.id, sp.id]),
      ),
    );
    await setUp(subjects, legacy.ratings, legacy.retentionDropDays);
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      removeLegacyEntry(localStorage.getItem(LEGACY_STORAGE_KEY), legacy.key),
    );
    setLegacy(null);
  }

  async function changeSubjects(subjects: Record<string, string>) {
    const ratings = curriculum
      .flatMap((s) => s.specifications)
      .filter((spec) => Object.values(subjects).includes(spec.id))
      .flatMap((spec) => spec.topics)
      .filter((topic) => !data!.ratings[topic.id])
      .map((topic) => ({ topicId: topic.id, confidence: ADDED_CONFIDENCE }));
    await backend.saveSubjects(subjects, ratings, false);
    await reload();
    setDialog(null);
  }

  async function rate(topicId: string, confidence: Confidence) {
    setNotice('');
    const rating = await backend.saveRating({ topicId, confidence }, data!.ratings[topicId]?.version ?? null);
    if (rating) {
      setData((d) => d && { ...d, ratings: { ...d.ratings, [topicId]: rating } });
    } else {
      await reload();
      setNotice('That topic was changed on another device. Showing the latest rating; please rate it again.');
    }
  }

  async function addSession(session: SavedSession) {
    await backend.addSession(session);
    setData((d) => d && { ...d, sessions: [...d.sessions.filter((s) => s.id !== session.id), session] });
  }

  async function saveProfile(profile: Profile) {
    await backend.updateProfile(user.id, profile);
    setData((d) => d && { ...d, profile });
    setDialog(null);
  }

  if (Object.keys(data.subjects).length === 0) {
    return (
      <Onboarding
        legacy={legacy}
        onImport={importLegacy}
        onDeclineImport={() => setLegacy(null)}
        onSave={setUp}
        onSignOut={onSignOut}
      />
    );
  }

  const dashboard = buildDashboard(data, new Date());
  return (
    <>
      <header className="top-navbar">
        <span className="brand-logo">Arkendon</span>
        <div className="nav-center">
          <span className="user-display">{data.profile.username}</span>{' '}
          <span className="study-time-badge">
            ⏱️ Today: <strong>{dashboard.minutesToday}</strong> mins
          </span>
        </div>
        <div className="nav-right">
          <button className="icon-btn" onClick={() => setDialog({ name: 'timer' })}>
            ⏱️ Study Timer
          </button>
          <button className="icon-btn" onClick={() => setDialog({ name: 'settings' })}>
            ⚙️ Settings
          </button>
          <button className="btn-secondary" onClick={() => run(onSignOut)}>
            Sign Out
          </button>
        </div>
      </header>

      <DashboardView
        dashboard={dashboard}
        busy={busy}
        message={error || notice}
        onRate={(topicId, confidence) => run(() => rate(topicId, confidence))}
        onReview={(topicId) => setDialog({ name: 'timer', topicId })}
        onManageSubjects={() => setDialog({ name: 'subjects' })}
      />

      {dialog?.name === 'timer' && (
        <TimerDialog
          subjects={dashboard.subjects}
          initialTopicId={dialog.topicId}
          onSession={addSession}
          onRate={rate}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.name === 'subjects' && (
        <ManageSubjects current={data.subjects} onSave={changeSubjects} onClose={() => setDialog(null)} />
      )}
      {dialog?.name === 'settings' && (
        <Settings
          email={user.email}
          profile={data.profile}
          onSave={saveProfile}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
