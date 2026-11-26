import type { Env } from "./util";
import { purgeRateLimits } from "./util";
import { deleteTransfer } from "./transfers";

interface ExpiredRow {
  id: string;
  files: string;
}

/**
 * Cron (hourly): delete expired transfers from R2 + D1, reap old sessions,
 * rooms and rate-limit rows. R2 DeleteObject is free, cron triggers are free.
 */
export async function handleScheduled(_event: ScheduledEvent, env: Env): Promise<void> {
  const now = Math.floor(Date.now() / 1000);

  const expired = await env.DB.prepare(
    `SELECT id, files FROM transfers WHERE expires_at <= ? LIMIT 200`,
  )
    .bind(now)
    .all<ExpiredRow>();

  for (const row of expired.results) {
    await deleteTransfer(env, row);
  }

  await env.DB.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).bind(now).run();
  await env.DB.prepare(`DELETE FROM rooms WHERE expires_at <= ?`).bind(now).run();
  await purgeRateLimits(env.DB);
}
