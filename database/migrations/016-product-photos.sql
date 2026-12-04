CREATE TABLE IF NOT EXISTS product_photos (
  product_id VARCHAR(64) NOT NULL,
  sort_order INTEGER NOT NULL,
  image VARCHAR(1000) NOT NULL,
  PRIMARY KEY (product_id, sort_order),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);
