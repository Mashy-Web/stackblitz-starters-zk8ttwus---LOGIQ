import { useEffect, useState } from 'react';
import type { Backend, User } from './backend';
import { AuthScreens, NewPassword } from './components/AuthScreens';
import { StudentApp } from './components/StudentApp';

const FEEDBACK_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdiah6yunE_2XIboLQyQsCJFOz3Hpo84AYqn-oEl8XviqXe0A/viewform';

export function App({ backend }: { backend: Backend }) {
  const [user, setUser] = useState<User | null>();
  const [recovering, setRecovering] = useState(backend.recovery);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => backend.onUserChange(setUser), [backend]);

  function screen() {
    if (user === undefined) return <p className="container">Loading…</p>;
    if (user === null) return <AuthScreens backend={backend} startAtSignIn={signedOut} />;
    if (recovering) return <NewPassword backend={backend} onDone={() => setRecovering(false)} />;
    return (
      <StudentApp
        key={user.id}
        backend={backend}
        user={user}
        onSignOut={async () => {
          setSignedOut(true);
          await backend.signOut();
        }}
      />
    );
  }

  return (
    <>
      {backend.practice && (
        <p className="practice-banner">Practice mode: data stays in this browser and any password works.</p>
      )}
      {screen()}
      <footer>
        <a href={FEEDBACK_URL} target="_blank" rel="noreferrer">
          Hate Arkendon or adore it? Any suggestions? (PS: Yeah, it's a feedback form)
        </a>
      </footer>
    </>
  );
}
