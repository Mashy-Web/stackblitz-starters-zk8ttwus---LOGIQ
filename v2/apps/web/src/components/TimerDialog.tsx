import type { Confidence, Dashboard, SavedSession } from '@arkendon/core';
import { useEffect, useState } from 'react';
import { useAction } from '../useAction';
import { Modal } from './Modal';

const RATINGS: [Confidence, string][] = [
  [1, 'Weak'],
  [2, 'Needs Work'],
  [3, 'Fair'],
  [4, 'Good'],
  [5, 'Mastered'],
];

type Timer =
  | { status: 'ready' }
  | { status: 'running'; endsAt: number }
  | { status: 'paused'; remainingMs: number }
  | { status: 'finished'; session: SavedSession; saved: boolean };

interface Props {
  subjects: Dashboard['subjects'];
  initialTopicId?: string;
  onSession: (session: SavedSession) => Promise<void>;
  onRate: (topicId: string, confidence: Confidence) => Promise<void>;
  onClose: () => void;
}

const isValid = (minutes: number) => Number.isInteger(minutes) && minutes >= 5 && minutes <= 120;

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export function TimerDialog({ subjects, initialTopicId, onSession, onRate, onClose }: Props) {
  const initialSubject = subjects.find((s) => s.topics.some((t) => t.id === initialTopicId)) ?? subjects[0]!;
  const [subjectId, setSubjectId] = useState(initialSubject.id);
  const [topicId, setTopicId] = useState(initialTopicId ?? initialSubject.topics[0]!.id);
  const [minutesText, setMinutesText] = useState('30');
  const [timer, setTimer] = useState<Timer>({ status: 'ready' });
  const [now, setNow] = useState(Date.now);
  const { busy, error, run } = useAction();

  const subject = subjects.find((s) => s.id === subjectId)!;
  const topic = subject.topics.find((t) => t.id === topicId)!;
  const minutes = Number(minutesText);
  const started = timer.status !== 'ready';

  const saveSession = (session: SavedSession) =>
    run(async () => {
      await onSession(session);
      setTimer({ status: 'finished', session, saved: true });
    });

  const endsAt = timer.status === 'running' ? timer.endsAt : null;
  useEffect(() => {
    if (endsAt === null) return;
    const interval = setInterval(() => {
      setNow(Date.now());
      if (Date.now() < endsAt) return;
      clearInterval(interval);
      // Use the real end time: a sleeping laptop may notice much later.
      const session = { id: crypto.randomUUID(), topicId, minutes, completedAt: new Date(endsAt) };
      setTimer({ status: 'finished', session, saved: false });
      void saveSession(session);
    }, 250);
    return () => clearInterval(interval);
    // The topic and duration can't change while the timer is running.
  }, [endsAt]);

  function start(ms: number) {
    setNow(Date.now());
    setTimer({ status: 'running', endsAt: Date.now() + ms });
  }

  function close() {
    if (started && !confirm("End this session? Its time won't be counted.")) return;
    onClose();
  }

  if (timer.status === 'finished') {
    return (
      <Modal title="🎉 Session Complete!">
        {timer.saved ? (
          <>
            <p>
              Great focus! How confident do you feel in{' '}
              <strong>
                {subject.name} - {topic.name}
              </strong>{' '}
              now?
            </p>
            <div className="rating-buttons">
              {RATINGS.map(([level, label]) => (
                <button
                  key={level}
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await onRate(topicId, level);
                      onClose();
                    })
                  }
                >
                  {level} - {label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>{error ? "Your session hasn't been saved yet." : 'Saving your session…'}</p>
        )}
        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}
        {error && !timer.saved && (
          <button className="btn-primary" onClick={() => saveSession(timer.session)}>
            Try Again
          </button>
        )}
      </Modal>
    );
  }

  const remainingMs =
    timer.status === 'running'
      ? timer.endsAt - now
      : timer.status === 'paused'
        ? timer.remainingMs
        : (isValid(minutes) ? minutes : 0) * 60_000;

  return (
    <Modal title="⏱️ Study Session Timer" onClose={close}>
      <div className="timer-display" role="timer">
        {formatClock(remainingMs)}
      </div>
      <div className="form-group">
        <label htmlFor="timer-minutes">Set Duration (5 - 120 mins)</label>
        <input
          id="timer-minutes"
          type="number"
          min="5"
          max="120"
          disabled={started}
          value={minutesText}
          onChange={(e) => setMinutesText(e.target.value)}
        />
      </div>
      <div className="form-group">
        <label htmlFor="timer-subject">Target Subject</label>
        <select
          id="timer-subject"
          disabled={started}
          value={subjectId}
          onChange={(e) => {
            const next = subjects.find((s) => s.id === e.target.value)!;
            setSubjectId(next.id);
            setTopicId(next.topics[0]!.id);
          }}
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="timer-topic">Target Subtopic</label>
        <select id="timer-topic" disabled={started} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
          {subject.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {timer.status === 'running' ? (
        <button
          className="btn-primary"
          onClick={() => setTimer({ status: 'paused', remainingMs: Math.max(0, timer.endsAt - Date.now()) })}
        >
          Pause Timer
        </button>
      ) : (
        <button className="btn-primary" disabled={!isValid(minutes)} onClick={() => start(remainingMs)}>
          {timer.status === 'paused' ? 'Resume Timer' : 'Start Timer'}
        </button>
      )}
      {started && (
        <button className="btn-secondary timer-reset" onClick={() => setTimer({ status: 'ready' })}>
          Reset
        </button>
      )}
    </Modal>
  );
}
