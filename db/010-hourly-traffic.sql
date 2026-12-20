CREATE TABLE hourly_traffic (
  hour_utc timestamp NOT NULL,
  bot boolean NOT NULL,
  country text NOT NULL CHECK (country = '' OR country ~ '^[A-Z]{2}$'),
  hits bigint NOT NULL,
  PRIMARY KEY (hour_utc, bot, country)
);
