const FEATURES = [
  ['📊', 'Smart Tracking', 'Monitor your progress across every subject and topic in real-time.'],
  ['🎯', 'Targeted Focus', 'Zero in on your weak spots before mock exams sneak up on you.'],
  ['🚀', 'Reduced Stress', 'Clean interface built by a student, for students.'],
] as const;

export function Landing({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  return (
    <main className="landing-container">
      <section className="hero">
        <div className="hero-badge">⚡ GCSE Revision, Simplified</div>
        <h1>Arkendon</h1>
        <p className="hero-tagline">Don't worry, I got it</p>
        <p className="hero-description">
          The one place where you know exactly what to study instead of spending hours on one chapter, only
          to realise that you just revisited it yesterday! Anyways...
        </p>
        <div className="hero-cta">
          <button className="primary-btn" onClick={onStart}>
            Get Started
          </button>
          <button className="btn-secondary" onClick={onSignIn}>
            Sign In
          </button>
        </div>
      </section>
      <section className="features-grid">
        {FEATURES.map(([icon, title, text]) => (
          <div className="feature-card" key={title}>
            <span className="icon">{icon}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
