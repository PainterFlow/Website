import { db } from "./db";

export async function trafficHistory() {
  const sql = db();
  const [schema] = await sql`SELECT to_regclass('daily_traffic') IS NOT NULL AS ready`;
  if (!schema.ready) return null;
  const hourly = await hasHourlyTraffic();

  // All ranges use UTC and an exclusive upper bound. Weeks start on Monday.
  const rows = await sql<{ label: string; stamp: string; end: string; views: number; bots: number; country: string | null }[]>`
    WITH clock AS (
      SELECT now() AT TIME ZONE 'UTC' AS current_hour
    ), dates AS (
      SELECT date_trunc('day', current_hour) AS today, date_trunc('week', current_hour) AS monday,
        date_trunc('month', current_hour) AS month_start, date_trunc('year', current_hour) AS year_start,
        date_trunc('hour', current_hour) AS latest
      FROM clock
    ), ranges AS (
      SELECT r.* FROM dates CROSS JOIN LATERAL (VALUES
        (0, 'This month', month_start, today, interval '1 day'),
        (1, 'This week', monday, today, interval '1 day'),
        (2, 'Last week', monday - interval '7 days', monday - interval '1 day', interval '1 day'),
        (3, 'Today', today, latest, interval '1 hour'),
        (4, 'Last 24 hours', latest - interval '23 hours', latest, interval '1 hour'),
        (5, 'Last month', month_start - interval '1 month', month_start - interval '1 day', interval '1 day'),
        (6, 'This year', year_start, today, interval '1 day'),
        (7, 'All time', coalesce((SELECT min(day)::timestamp FROM daily_traffic), today), today, interval '1 day')
      ) r(id, label, first, last, step)
    ), buckets AS (
      SELECT id, label, step, generate_series(first, last, step) AS stamp FROM ranges
    ), hourly AS (
      ${hourly ? sql`SELECT * FROM hourly_traffic` : sql`SELECT null::timestamp AS hour_utc,
        false AS bot, '' AS country, 0 AS hits WHERE false`}
    ), countries AS (
      SELECT DISTINCT ON (id) id, country FROM ranges JOIN hourly
        ON hour_utc >= first AND hour_utc < last + step
      WHERE NOT bot AND country <> ''
      GROUP BY id, country ORDER BY id, sum(hits) DESC, country
    ), series AS (
      SELECT id, label, stamp, bot, hits FROM buckets LEFT JOIN daily_traffic
        ON day >= stamp AND day < stamp + step WHERE step <> interval '1 hour'
      UNION ALL
      SELECT id, label, stamp, bot, hits FROM buckets LEFT JOIN hourly
        ON hour_utc = stamp WHERE step = interval '1 hour'
    )
    SELECT label, to_char(min(stamp), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS stamp,
      to_char(max(stamp), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS end, country,
      coalesce(sum(hits) FILTER (WHERE NOT bot), 0)::float8 AS views,
      coalesce(sum(hits) FILTER (WHERE bot), 0)::float8 AS bots
    FROM series LEFT JOIN countries USING (id)
    GROUP BY id, label, country, CASE WHEN id IN (6, 7) THEN date_trunc('week', stamp) ELSE stamp END
    ORDER BY id, min(stamp)`;

  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return Array.from(new Set(rows.map(row => row.label)), label => {
    const points = rows.filter(row => row.label === label);
    const code = points[0].country;
    return { label, points, country: code ? names.of(code) : undefined, unavailable: !hourly && (label === "Today" || label === "Last 24 hours") };
  });
}

let hourlyReady = false;
export async function hasHourlyTraffic() {
  if (!hourlyReady) {
    const [row] = await db()`SELECT to_regclass('hourly_traffic') IS NOT NULL AS ready`;
    hourlyReady = row.ready;
  }
  return hourlyReady;
}
