ALTER TABLE artifacts DROP CONSTRAINT artifacts_kind_check;
ALTER TABLE artifacts ADD CONSTRAINT artifacts_kind_check
  CHECK (kind IN ('asset','model','calculation','evidence','knowledge','decision','document','source',
                'dome','site','borehole','weather','energy','activity','report'));
