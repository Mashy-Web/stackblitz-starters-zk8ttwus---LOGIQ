import { type FormEvent, type ReactNode, useState } from 'react';
import type { Backend } from '../backend';
import { useAction } from '../useAction';
import { Landing } from './Landing';

type View = 'landing' | 'signup' | 'signin' | 'forgot' | 'verify';

function PasswordField({ label, isNew }: { label: string; isNew?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="form-group">
      <label htmlFor="password">{label}</label>
      <div className="password-input-wrapper">
        <input
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? 6 : undefined}
          required
        />
        <button
          type="button"
          className="toggle-password-btn"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? '🙈' : '👁️'}
        </button>
      </div>
    </div>
  );
}

function EmailField() {
  return (
    <div className="form-group">
      <label htmlFor="email">Email Address</label>
      <input id="email" name="email" type="email" autoComplete="email" placeholder="alex@school.com" required />
    </div>
  );
}

interface AuthFormProps {
  title: string;
  subtitle: string;
  submitLabel: string;
  initialError?: string;
  onSubmit: (field: (name: string) => string) => Promise<void>;
  children: ReactNode;
}

function AuthForm({ title, subtitle, submitLabel, initialError, onSubmit, children }: AuthFormProps) {
  const { busy, error, run } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => onSubmit((name) => String(form.get(name) ?? '')));
  }
  const message = error || initialError;
  return (
    <>
      <h1>{title}</h1>
      <p className="subtitle">{subtitle}</p>
      {message && (
        <p className="error-msg" role="alert">
          {message}
        </p>
      )}
      <form onSubmit={submit}>
        {children}
        <button className="btn-primary" disabled={busy}>
          {busy ? 'Please wait…' : submitLabel}
        </button>
      </form>
    </>
  );
}

const cleanEmail = (value: string) => value.trim().toLowerCase();

export function AuthScreens({ backend, startAtSignIn }: { backend: Backend; startAtSignIn: boolean }) {
  const [view, setView] = useState<View>(startAtSignIn || backend.linkError ? 'signin' : 'landing');
  const [email, setEmail] = useState('');

  if (view === 'landing') return <Landing onStart={() => setView('signup')} onSignIn={() => setView('signin')} />;

  const link = (target: View, text: string) => (
    <button type="button" className="link-btn" onClick={() => setView(target)}>
      {text}
    </button>
  );

  return (
    <main className="container">
      <section className="card">
        {view === 'signup' && (
          <>
            <AuthForm
              key="signup"
              title="Create an Arkendon Student Account"
              subtitle="Join Arkendon to personalise your GCSE revision plans"
              submitLabel="Continue to Subject Setup"
              onSubmit={async (field) => {
                const address = cleanEmail(field('email'));
                const username = field('username').trim();
                if (!username) throw new Error('Please enter a username.');
                const result = await backend.signUp(username, address, field('password'));
                if (result === 'verify-email') {
                  setEmail(address);
                  setView('verify');
                }
              }}
            >
              <div className="form-group">
                <label htmlFor="username">Username</label>
                <input id="username" name="username" placeholder="e.g. AlexGCSE" maxLength={50} required />
              </div>
              <EmailField />
              <PasswordField label="Password" isNew />
            </AuthForm>
            <p className="auth-toggle-link">Already registered? {link('signin', 'Sign in here')}</p>
          </>
        )}

        {view === 'signin' && (
          <>
            <AuthForm
              key="signin"
              title="Sign In to Arkendon"
              subtitle="Welcome back! Please enter your details."
              submitLabel="Sign In"
              initialError={backend.linkError ? `${backend.linkError}. Please request a new link.` : undefined}
              onSubmit={async (field) => {
                const address = cleanEmail(field('email'));
                if ((await backend.signIn(address, field('password'))) === 'verify-email') {
                  setEmail(address);
                  setView('verify');
                }
              }}
            >
              <EmailField />
              <PasswordField label="Password" />
            </AuthForm>
            <p className="auth-toggle-link">Need an account? {link('signup', 'Register here')}</p>
            <p className="auth-toggle-link">{link('forgot', 'Forgot password?')}</p>
          </>
        )}

        {view === 'forgot' && (
          <>
            <AuthForm
              key="forgot"
              title="Reset Password"
              subtitle="We'll email you a link to choose a new password."
              submitLabel="Send Reset Link"
              onSubmit={async (field) => {
                const address = cleanEmail(field('email'));
                await backend.requestPasswordReset(address);
                setEmail(address);
              }}
            >
              <EmailField />
            </AuthForm>
            {email && (
              <p className="success-msg" role="status">
                If {email} has an account, we've sent it a reset link.
              </p>
            )}
            <p className="auth-toggle-link">{link('signin', 'Back to sign in')}</p>
          </>
        )}

        {view === 'verify' && (
          <>
            <VerifyEmail email={email} onResend={() => backend.resendVerification(email)} />
            <p className="auth-toggle-link">{link('signin', 'Back to sign in')}</p>
          </>
        )}
      </section>
    </main>
  );
}

function VerifyEmail({ email, onResend }: { email: string; onResend: () => Promise<void> }) {
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  function resend() {
    setSent(false);
    void run(async () => {
      await onResend();
      setSent(true);
    });
  }
  return (
    <>
      <h1>Check Your Inbox</h1>
      <p>
        Please click the verification link sent to <strong>{email}</strong>.
      </p>
      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}
      {sent && (
        <p className="success-msg" role="status">
          Email sent. Check your spam folder too.
        </p>
      )}
      <button type="button" className="btn-primary" disabled={busy} onClick={resend}>
        Resend Email
      </button>
    </>
  );
}

export function NewPassword({ backend, onDone }: { backend: Backend; onDone: () => void }) {
  return (
    <main className="container">
      <section className="card">
        <AuthForm
          title="Choose a New Password"
          subtitle="You'll stay signed in on this device."
          submitLabel="Save New Password"
          onSubmit={async (field) => {
            await backend.updatePassword(field('password'));
            onDone();
          }}
        >
          <PasswordField label="New Password" isNew />
        </AuthForm>
      </section>
    </main>
  );
}
