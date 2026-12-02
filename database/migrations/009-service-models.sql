CREATE TABLE IF NOT EXISTS service_models (
  id VARCHAR(64) PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  manufacturer VARCHAR(80) NOT NULL,
  model VARCHAR(100) NOT NULL,
  category VARCHAR(100) NOT NULL,
  tags VARCHAR(240) NOT NULL,
  model_year VARCHAR(4) NOT NULL,
  status VARCHAR(16) NOT NULL,
  UNIQUE(kind,manufacturer,model,model_year)
);

INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-0','mobility','현대','','','국산차,전기차,SUV,승용차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-0');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-1','mobility','기아','','','국산차,전기차,하이브리드,승합차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-1');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-2','mobility','제네시스','','','국산차,SUV,승용차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-2');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-3','mobility','쉐보레','','','국산차,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-3');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-4','mobility','르노코리아','','','국산차,하이브리드,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-4');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-5','mobility','KG모빌리티','','','국산차,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-5');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-6','mobility','BMW','','','수입차,전기차,SUV,승용차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-6');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-7','mobility','벤츠','','','수입차,전기차,승용차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-7');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-8','mobility','아우디','','','수입차,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-8');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-9','mobility','폭스바겐','','','수입차,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-9');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-10','mobility','테슬라','','','수입차,전기차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-10');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-11','mobility','볼보','','','수입차,하이브리드','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-11');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-12','mobility','렉서스','','','수입차,하이브리드','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-12');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-13','mobility','토요타','','','수입차,하이브리드','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-13');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-14','mobility','포르쉐','','','수입차,승용차','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-14');
INSERT INTO service_models(id,kind,manufacturer,model,category,tags,model_year,status)
SELECT 'legacy-brand-15','mobility','랜드로버','','','수입차,SUV','','published'
WHERE NOT EXISTS (SELECT 1 FROM service_models WHERE id='legacy-brand-15');
