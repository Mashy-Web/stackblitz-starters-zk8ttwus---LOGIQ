import { useState } from 'react';

function describe(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return /fetch|network/i.test(message)
    ? "We can't reach the server. Check your connection and try again."
    : message;
}

/** Tracks progress and errors for something the user started. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}
