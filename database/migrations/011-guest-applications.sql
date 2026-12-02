CREATE TABLE IF NOT EXISTS guest_applications (
  lead_id VARCHAR(64) PRIMARY KEY, session_hash VARCHAR(64) NOT NULL, expires_at BIGINT NOT NULL,
  FOREIGN KEY(lead_id) REFERENCES leads(id) ON DELETE CASCADE
);
