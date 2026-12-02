CREATE TABLE IF NOT EXISTS staff_feedback (
  id VARCHAR(36) PRIMARY KEY,
  kind VARCHAR(12) NOT NULL,
  title VARCHAR(120) NOT NULL,
  details TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open',
  revision INTEGER NOT NULL DEFAULT 0,
  author VARCHAR(80) NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS staff_feedback_updates (
  feedback_id VARCHAR(36) NOT NULL,
  id VARCHAR(36) NOT NULL,
  author VARCHAR(80) NOT NULL,
  status VARCHAR(16),
  note TEXT NOT NULL,
  sequence_no INTEGER NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (feedback_id, id),
  UNIQUE (feedback_id, sequence_no),
  FOREIGN KEY (feedback_id) REFERENCES staff_feedback(id)
);
