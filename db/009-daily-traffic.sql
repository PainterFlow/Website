BEGIN;
CREATE TABLE daily_traffic (
  day date NOT NULL,
  bot boolean NOT NULL,
  hits bigint NOT NULL CHECK (hits >= 0),
  PRIMARY KEY (day, bot)
);

-- Keep the daily series in the same transaction as the all-time counters.
CREATE FUNCTION record_daily_traffic() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO daily_traffic (day, bot, hits)
  VALUES ((now() AT TIME ZONE 'UTC')::date, NEW.bot, NEW.hits - OLD.hits)
  ON CONFLICT (day, bot) DO UPDATE SET hits = daily_traffic.hits + excluded.hits;
  RETURN NEW;
END;
$$;

CREATE TRIGGER count_daily_traffic AFTER UPDATE OF hits ON site_traffic
  FOR EACH ROW WHEN (NEW.hits > OLD.hits) EXECUTE FUNCTION record_daily_traffic();
COMMIT;
