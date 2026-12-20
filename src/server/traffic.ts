import { db } from "./db";

export async function trafficHistory() {
  const sql = db();
  const [schema] = await sql`SELECT to_regclass('daily_traffic') IS NOT NULL AS ready`;
  if (!schema.ready) return null;

  // PostgreSQL weeks start on Monday. Include the current partial period.
  return sql<{ period: string; start: string; views: number; bots: number }[]>`
    WITH periods AS (
      SELECT unit, (date_trunc(unit, now() AT TIME ZONE 'UTC') - n * step)::date AS start, step
      FROM (VALUES ('day', interval '1 day'), ('week', interval '1 week'),
                   ('month', interval '1 month')) AS units(unit, step)
      CROSS JOIN generate_series(0, 11) AS n
    )
    SELECT unit AS period, start::text,
      coalesce(sum(hits) FILTER (WHERE NOT bot), 0)::float8 AS views,
      coalesce(sum(hits) FILTER (WHERE bot), 0)::float8 AS bots
    FROM periods LEFT JOIN daily_traffic ON day >= start AND day < start + step
    GROUP BY unit, start ORDER BY start`;
}
