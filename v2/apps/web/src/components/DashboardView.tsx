import { type Confidence, type Dashboard, reviewPriority } from '@arkendon/core';

const LEVELS: Confidence[] = [1, 2, 3, 4, 5];

interface Props {
  dashboard: Dashboard;
  busy: boolean;
  message: string;
  onRate: (topicId: string, confidence: Confidence) => void;
  onReview: (topicId: string) => void;
  onManageSubjects: () => void;
}

export function DashboardView({ dashboard, busy, message, onRate, onReview, onManageSubjects }: Props) {
  const { queue, subjects, percent, streak } = dashboard;
  const stats = [
    ['🔥', `${streak} ${streak === 1 ? 'Day' : 'Days'}`, 'Study Streak'],
    ['⚡', `${queue.length} ${queue.length === 1 ? 'Topic' : 'Topics'}`, 'Needs Review'],
    ['🎯', `${percent}%`, 'Overall Retention'],
  ] as const;

  return (
    <main className="container container-wide">
      <section className="dashboard-card">
        <div className="dashboard-header">
          <h1>GCSE Retention Matrix</h1>
          <p className="subtitle">Track your recall strength and hit your daily targets.</p>
        </div>
        {message && (
          <p className="error-msg" role="alert">
            {message}
          </p>
        )}

        <div className="stats-grid">
          {stats.map(([icon, value, label]) => (
            <div className="stat-card" key={label}>
              <span className="stat-icon">{icon}</span>
              <div>
                <span className="stat-value">{value}</span>
                <span className="stat-label">{label}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="dashboard-section">
          <h2>⏱️ Needs Review</h2>
          <div className="review-list">
            {queue.length === 0 && <p>🎉 All caught up! No topics currently need review.</p>}
            {queue.map((item, index) => {
              const priority = reviewPriority(item.confidence)!;
              return (
                <div
                  key={item.topicId}
                  className={`review-item ${index === 0 ? 'spotlight-review-item' : ''}`}
                >
                  <div>
                    <span className="review-subject">
                      {item.subjectName} {index === 0 && '— ⭐ Recommended Focus Today'}
                    </span>
                    <strong className="review-topic">{item.topicName}</strong>
                  </div>
                  <div className="review-actions">
                    <span className={`badge badge-${priority}`}>
                      {priority === 'high' ? 'High' : 'Medium'} Priority
                    </span>
                    <button className="btn-sm" onClick={() => onReview(item.topicId)}>
                      Review Now
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="dashboard-section">
          <div className="section-title-row">
            <h2>📚 Subject Retention Matrix</h2>
            <button className="btn-sm" onClick={onManageSubjects}>
              + Manage Subjects
            </button>
          </div>
          <div className="subject-grid">
            {subjects.map((subject) => (
              <details className="subject-card-details" key={subject.id}>
                <summary>
                  <div className="subject-card-header">
                    <h3>
                      {subject.name} ({subject.specName})
                    </h3>
                    <span className="due-badge">{subject.needsReview} needs review</span>
                  </div>
                  <div className="progress-bar-container">
                    <div className="progress-bar" style={{ width: `${subject.percent}%` }} />
                  </div>
                  <div className="subject-card-footer">
                    <span>{subject.percent}% Retained</span>
                    <span aria-hidden>▼</span>
                  </div>
                </summary>
                <div className="subtopics-dropdown-list">
                  <h4>Subtopics & Confidence</h4>
                  {subject.topics.map((topic) => (
                    <div className="subtopic-row" key={topic.id} role="group" aria-label={topic.name}>
                      <span>{topic.name}</span>
                      <div className="confidence-selector">
                        {LEVELS.map((level) => (
                          <button
                            key={level}
                            className={`conf-btn ${topic.confidence === level ? 'active' : ''}`}
                            aria-pressed={topic.confidence === level}
                            disabled={busy}
                            onClick={() => onRate(topic.id, level)}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
