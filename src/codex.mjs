import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { TranscriptReader } from './reader.mjs';
import { localDay } from './activity.mjs';

const displayName = (id) => String(id ?? '').replace(/^gpt-/i, 'GPT ').replace(/-([a-z])/g, (_, c) => ' ' + c.toUpperCase());

function limitsOf(r) {
  if (!r || (r.limit_id && r.limit_id !== 'codex')) return [];
  return [r.primary, r.secondary].filter(w => Number.isFinite(w?.used_percent) && w.window_minutes > 0)
    .map(w => ({
      minutes: w.window_minutes, pct: w.used_percent,
      resets_at: Number.isFinite(w.resets_at) ? new Date(w.resets_at * 1000).toISOString() : null,
    }));
}

export function applyCodex(s, line) {
  const { type, payload: p, timestamp } = line ?? {};
  const t = Date.parse(timestamp);
  if (!p || !Number.isFinite(t)) return;
  if (type === 'turn_context') {
    s.model = displayName(p.model);
    s.effort = p.effort ?? null;
    s.last = t;
  } else if (type === 'event_msg') {
    if (p.type === 'task_started') {
      s.active = true;
      s.model = null;
      s.ctx = 0;
      s.window = null;
      s.effort = null;
    }
    if (['task_complete', 'turn_aborted', 'task_aborted'].includes(p.type)) s.active = false;
    if (p.type === 'token_count') {
      const window = p.info?.model_context_window;
      const ctx = p.info?.last_token_usage?.total_tokens;
      if (Number.isFinite(window) && window > 0 && Number.isFinite(ctx)) {
        s.window = window;
        s.ctx = ctx;
      }
      // Older rollouts only have cumulative usage. Repeated snapshots add nothing.
      const total = p.info?.total_token_usage?.output_tokens;
      if (Number.isFinite(total) && total >= 0) {
        const delta = Math.max(0, total - (s.total ?? 0));
        s.total = total;
        const day = s.days[localDay(t)] ??= new Map();
        day.fallback ??= Array(24).fill(0);
        day.fallback[new Date(t).getHours()] += delta;
      }
      const limits = limitsOf(p.rate_limits);
      if (limits.length) s.quota = { limits, updatedAt: timestamp };
    }
    s.last = t;
  } else if (type === 'token_usage_record') {
    // The same response appears in token_count. Count individual records only.
    const output = p.usage?.output_tokens;
    if (!p.response_id || !Number.isFinite(output) || output < 0) return;
    const day = s.days[localDay(t)] ??= new Map();
    day.set(p.response_id, { output, hour: new Date(t).getHours() });
    s.last = t;
  }
}

export class CodexReader extends TranscriptReader {
  apply(s, line) { applyCodex(s, line); }

  accepts(path) {
    return /^\d{4}\/\d{2}\/\d{2}\/rollout-[^/]+\.jsonl$/.test(relative(this.root, path).split(sep).join('/'));
  }

  async readAll(now = new Date()) {
    // Resumed threads still live in their original date directory.
    const today = localDay(now);
    const files = await readdir(this.root, { recursive: true }).catch(() => []);
    let changed = false;
    for (const file of files) {
      const c = join(this.root, file);
      if (!this.accepts(c)) continue;
      try {
        const { mtimeMs } = await stat(c);
        if (localDay(mtimeMs) === today || now - mtimeMs <= 180_000) changed = await this.read(c) || changed;
      } catch { /* moved or archived */ }
    }
    return changed;
  }

  snapshot(now = new Date()) {
    const active = [];
    const byHour = Array(24).fill(0);
    const day = localDay(now);
    let quota = null;
    for (const { session: s } of this.files.values()) {
      if (s.active && s.model && now - s.last <= 180_000) {
        active.push({ model: s.model, effort: s.effort, ctx: s.ctx, window: s.window, last: new Date(s.last).toISOString() });
      }
      const records = s.days[day];
      if (!records?.size) records?.fallback?.forEach((n, hour) => { byHour[hour] += n; });
      for (const { output, hour } of records?.values() ?? []) {
        byHour[hour] += output;
      }
      if (s.quota && (!quota || Date.parse(s.quota.updatedAt) > Date.parse(quota.updatedAt))) quota = s.quota;
    }
    return { active, byHour, latest: this.latestModel(), ...quota };
  }
}
