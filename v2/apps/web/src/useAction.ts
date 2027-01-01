import { useState } from 'react';

function describe(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const code = error instanceof Error && 'code' in error ? error.code : undefined;
  if (/fetch|network/i.test(message)) {
    return "We can't reach the server. Check your connection and try again.";
  }
  if (code === 'over_email_send_rate_limit') {
    return 'Too many emails have been sent recently. Please wait a while and try again.';
  }
  if (/error sending .*email/i.test(message)) {
    return "We couldn't send your email because of a problem on our side. Please try again later.";
  }
  return message;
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
