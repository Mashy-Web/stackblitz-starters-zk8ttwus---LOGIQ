import { curriculum } from '@arkendon/core';
import { useState } from 'react';
import { useAction } from '../useAction';
import { Modal } from './Modal';
import { SubjectPicker, chosenOnly } from './SubjectPicker';

interface Props {
  current: Record<string, string>;
  onSave: (subjects: Record<string, string>) => Promise<void>;
  onClose: () => void;
}

export function ManageSubjects({ current, onSave, onClose }: Props) {
  const [selection, setSelection] = useState<Record<string, string | undefined>>(current);
  const { busy, error, run } = useAction();

  function save() {
    void run(async () => {
      const subjects = chosenOnly(selection);
      if (Object.keys(subjects).length === 0) throw new Error('Keep at least one subject.');
      await onSave(subjects);
    });
  }

  return (
    <Modal title="📚 Manage Subjects" onClose={onClose}>
      <p className="help-text">Ratings are kept if you remove a subject or change its board.</p>
      {curriculum.map((subject) => (
        <SubjectPicker
          key={subject.id}
          subject={subject}
          specId={selection[subject.id]}
          onChange={(id) => setSelection({ ...selection, [subject.id]: id })}
        />
      ))}
      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}
      <button className="btn-primary" disabled={busy} onClick={save}>
        {busy ? 'Saving…' : 'Save Changes'}
      </button>
    </Modal>
  );
}
