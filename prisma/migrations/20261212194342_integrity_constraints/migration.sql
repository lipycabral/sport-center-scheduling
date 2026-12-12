CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Bookings: no two non-cancelled bookings may overlap on the same court (buffer included).
CREATE FUNCTION bookings_set_occupied_range() RETURNS trigger AS $$
BEGIN
  NEW.occupied_range := tstzrange(NEW.start_at, NEW.end_at + make_interval(mins => NEW.buffer_minutes), '[)');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bookings_occupied_range
BEFORE INSERT OR UPDATE OF start_at, end_at, buffer_minutes ON bookings
FOR EACH ROW EXECUTE FUNCTION bookings_set_occupied_range();

ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (court_id WITH =, occupied_range WITH &&)
  WHERE (status <> 'CANCELLED');

ALTER TABLE bookings
  ADD CONSTRAINT bookings_time_order CHECK (end_at > start_at),
  ADD CONSTRAINT bookings_amount_non_negative CHECK (total_amount >= 0),
  ADD CONSTRAINT bookings_buffer_non_negative CHECK (buffer_minutes >= 0);

-- Blocks: no overlapping blocks on the same court.
ALTER TABLE court_blocks
  ADD CONSTRAINT court_blocks_no_overlap
  EXCLUDE USING gist (court_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&),
  ADD CONSTRAINT court_blocks_time_order CHECK (end_at > start_at);

ALTER TABLE courts
  ADD CONSTRAINT courts_price_non_negative CHECK (hourly_price >= 0),
  ADD CONSTRAINT courts_durations_valid CHECK (
    min_duration_minutes > 0
    AND max_duration_minutes >= min_duration_minutes
    AND default_duration_minutes BETWEEN min_duration_minutes AND max_duration_minutes
  ),
  ADD CONSTRAINT courts_buffer_non_negative CHECK (buffer_minutes >= 0);

ALTER TABLE court_schedules
  ADD CONSTRAINT court_schedules_day_valid CHECK (day_of_week BETWEEN 0 AND 6),
  ADD CONSTRAINT court_schedules_minutes_valid CHECK (
    opening_minute >= 0 AND closing_minute <= 1440 AND closing_minute > opening_minute
  );

ALTER TABLE customers
  ADD CONSTRAINT customers_phone_format CHECK (phone_normalized ~ '^\+55[1-9][0-9]9[0-9]{8}$');

ALTER TABLE users
  ADD CONSTRAINT users_tenant_required CHECK (tenant_id IS NOT NULL OR is_platform_admin),
  ADD CONSTRAINT users_email_lowercase CHECK (email = lower(email));

ALTER TABLE tenant_domains
  ADD CONSTRAINT tenant_domains_lowercase CHECK (domain = lower(domain));
