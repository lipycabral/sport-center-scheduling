ALTER TABLE customers DROP CONSTRAINT customers_phone_format;
ALTER TABLE customers ADD CONSTRAINT customers_phone_format
  CHECK (anonymized_at IS NOT NULL OR phone_normalized ~ '^\+55[1-9][0-9]9[0-9]{8}$');
