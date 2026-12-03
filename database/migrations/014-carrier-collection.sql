CREATE TABLE IF NOT EXISTS carrier_collection_state (
  id VARCHAR(8) PRIMARY KEY, run_day VARCHAR(10) NOT NULL, status VARCHAR(16) NOT NULL,
  last_success BIGINT NOT NULL, plan_count INTEGER NOT NULL, support_count INTEGER NOT NULL
);
INSERT INTO carrier_collection_state SELECT 'SKT','','waiting',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM carrier_collection_state WHERE id='SKT');
INSERT INTO carrier_collection_state SELECT 'KT','','waiting',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM carrier_collection_state WHERE id='KT');
INSERT INTO carrier_collection_state SELECT 'LGU','','waiting',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM carrier_collection_state WHERE id='LGU');

CREATE TABLE IF NOT EXISTS carrier_plan_details (
  id VARCHAR(64) PRIMARY KEY, networks VARCHAR(16) NOT NULL, allowance VARCHAR(500) NOT NULL,
  source VARCHAR(100) NOT NULL, collected_at BIGINT NOT NULL,
  FOREIGN KEY(id) REFERENCES plans(id) ON DELETE CASCADE
);
