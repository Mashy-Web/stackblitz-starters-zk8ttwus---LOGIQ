import type { Profile } from '@arkendon/core';
import { type FormEvent, useState } from 'react';
import { useAction } from '../useAction';
import { Modal } from './Modal';
import { RetentionField } from './Onboarding';

interface Props {
  email: string;
  profile: Profile;
  onSave: (profile: Profile) => Promise<void>;
  onClose: () => void;
}

export function Settings({ email, profile, onSave, onClose }: Props) {
  const [username, setUsername] = useState(profile.username);
  const [days, setDays] = useState(String(profile.retentionDropDays));
  const { busy, error, run } = useAction();

  function save(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const name = username.trim();
      if (!name) throw new Error('Please enter a username.');
      await onSave({ ...profile, username: name, retentionDropDays: Number(days) });
    });
  }

  return (
    <Modal title="⚙️ Account Settings" onClose={onClose}>
      <form onSubmit={save}>
        <p className="help-text">Account email: {email}</p>
        <div className="form-group">
          <label htmlFor="settings-username">Username</label>
          <input
            id="settings-username"
            maxLength={50}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <RetentionField value={days} onChange={setDays} />
        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}
        <button className="btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save & Close'}
        </button>
      </form>
    </Modal>
  );
}
