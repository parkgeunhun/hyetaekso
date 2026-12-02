CREATE TABLE IF NOT EXISTS product_activity_daily (
  product_id VARCHAR(64) NOT NULL, day VARCHAR(10) NOT NULL,
  views INTEGER NOT NULL DEFAULT 0, configurations INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(product_id,day)
);
