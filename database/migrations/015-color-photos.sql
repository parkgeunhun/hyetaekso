CREATE TABLE IF NOT EXISTS color_photos (
  color_id VARCHAR(64) NOT NULL,
  sort_order INTEGER NOT NULL,
  image VARCHAR(1000) NOT NULL,
  PRIMARY KEY (color_id, sort_order),
  FOREIGN KEY (color_id) REFERENCES colors(id) ON DELETE CASCADE
);
