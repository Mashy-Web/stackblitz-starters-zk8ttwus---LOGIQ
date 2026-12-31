import { type Confidence, DEFAULT_CONFIDENCE, type LegacyProgress, curriculum } from '@arkendon/core';
import { type FormEvent, useState } from 'react';
import type { NewRating } from '../backend/types';
import { useAction } from '../useAction';
import { SubjectPicker, chosenOnly } from './SubjectPicker';

const LABELS: [Confidence, string][] = [
  [1, '1 - Very Low (High Priority)'],
  [2, '2 - Low'],
  [3, '3 - Medium'],
  [4, '4 - High'],
  [5, '5 - Very High (Low Priority)'],
];

interface Props {
  legacy: LegacyProgress | null;
  onImport: () => Promise<void>;
  onDeclineImport: () => void;
  onSave: (subjects: Record<string, string>, ratings: NewRating[], retentionDropDays: number) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function Onboarding({ legacy, onImport, onDeclineImport, onSave, onSignOut }: Props) {
  const [selection, setSelection] = useState<Record<string, string | undefined>>(() =>
    Object.fromEntries(curriculum.map((s) => [s.id, s.specifications[0]!.id])),
  );
  const [confidence, setConfidence] = useState<Record<string, Confidence>>({});
  const [retentionDropDays, setRetentionDropDays] = useState('3');
  const { busy, error, run } = useAction();

  const selectedSpecs = curriculum.flatMap((s) => s.specifications.filter((sp) => sp.id === selection[s.id]));

  function save(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      if (selectedSpecs.length === 0) throw new Error('Choose at least one subject.');
      const ratings = selectedSpecs
        .flatMap((spec) => spec.topics)
        .map((t) => ({ topicId: t.id, confidence: confidence[t.id] ?? DEFAULT_CONFIDENCE }));
      await onSave(chosenOnly(selection), ratings, Number(retentionDropDays));
    });
  }

  return (
    <main className="container">
      <section className="card">
        <h1>📚 Set Up Your GCSE Subjects</h1>
        <p className="subtitle">Select your subjects, exam boards, and initial confidence ratings.</p>
        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}

        {legacy && (
          <div className="import-box">
            <p>
              <strong>We found earlier progress on this device</strong> ({legacy.specificationIds.length}{' '}
              {legacy.specificationIds.length === 1 ? 'subject' : 'subjects'}).{' '}
              {!legacy.ownerKnown && "It isn't linked to an account, so only use it if it's yours."}
            </p>
            <button className="btn-sm" disabled={busy} onClick={() => run(onImport)}>
              {legacy.ownerKnown ? 'Use My Progress' : "It's Mine, Use It"}
            </button>{' '}
            <button className="btn-secondary" disabled={busy} onClick={onDeclineImport}>
              Start Fresh
            </button>
          </div>
        )}

        <form onSubmit={save}>
          {curriculum.map((subject) => {
            const spec = subject.specifications.find((s) => s.id === selection[subject.id]);
            return (
              <div className="onboarding-subject-card" key={subject.id}>
                <SubjectPicker
                  subject={subject}
                  specId={selection[subject.id]}
                  onChange={(id) => setSelection({ ...selection, [subject.id]: id })}
                />
                {spec && (
                  <details>
                    <summary>Rate Subtopic Confidence (Default: {DEFAULT_CONFIDENCE})</summary>
                    {spec.topics.map((topic) => (
                      <label key={topic.id} className="topic-rating">
                        {topic.name}
                        <select
                          value={confidence[topic.id] ?? DEFAULT_CONFIDENCE}
                          onChange={(e) =>
                            setConfidence({ ...confidence, [topic.id]: Number(e.target.value) as Confidence })
                          }
                        >
                          {LABELS.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </details>
                )}
              </div>
            );
          })}

          <RetentionField value={retentionDropDays} onChange={setRetentionDropDays} />
          <button className="btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save Subjects & Proceed to Dashboard'}
          </button>
        </form>
        <p className="auth-toggle-link">
          <button type="button" className="link-btn" onClick={() => run(onSignOut)}>
            Sign out
          </button>
        </p>
      </section>
    </main>
  );
}

export function RetentionField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="form-group">
      <label htmlFor="retention-days">Retention Drop Days (Ideally under 5)</label>
      <p className="help-text">Confidence drops by 1 each time this many days pass without a new rating.</p>
      <input
        id="retention-days"
        type="number"
        min="1"
        max="14"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
