CREATE TABLE IF NOT EXISTS media_trash (
  file_id VARCHAR(48) PRIMARY KEY,
  archived_at BIGINT NOT NULL,
  FOREIGN KEY(file_id) REFERENCES media_files(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS media_originals (
  file_id VARCHAR(48) PRIMARY KEY, size INTEGER NOT NULL,
  FOREIGN KEY(file_id) REFERENCES media_files(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS media_original_chunks (
  file_id VARCHAR(48) NOT NULL, part INTEGER NOT NULL, payload MEDIUMBLOB NOT NULL,
  PRIMARY KEY(file_id,part), FOREIGN KEY(file_id) REFERENCES media_originals(file_id) ON DELETE CASCADE
);
