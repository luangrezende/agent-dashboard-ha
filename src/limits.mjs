import { readFileSync } from 'node:fs';

function reset(seconds) {
  const d = new Date(seconds * 1000);
  return Number.isFinite(seconds) && Number.isFinite(+d) ? d.toISOString() : null;
}

export function fromStatusLine(input, now = new Date()) {
  const limits = [];
  for (const [field, minutes, family] of [
    ['seven_day', 10080], ['five_hour', 300], ['seven_day_fable', 10080, 'Fable'],
  ]) {
    const value = input?.rate_limits?.[field];
    if (!Number.isFinite(value?.used_percentage)) continue;
    limits.push({ minutes, pct: value.used_percentage, resets_at: reset(value.resets_at), ...(family && { family }) });
  }
  return { updatedAt: now.toISOString(), limits };
}

// Keep the outbound schema narrow even when a third-party status line writes this file.
export function readLimits(path) {
  try {
    const { updatedAt, limits } = JSON.parse(readFileSync(path, 'utf8'));
    if (!Number.isFinite(Date.parse(updatedAt)) || !Array.isArray(limits)) return {};
    return {
      updatedAt: new Date(updatedAt).toISOString(),
      limits: limits.filter(v => [300, 10080].includes(v?.minutes) && Number.isFinite(v.pct))
        .map(v => ({
          minutes: v.minutes, pct: v.pct,
          resets_at: Number.isFinite(Date.parse(v.resets_at)) ? new Date(v.resets_at).toISOString() : null,
          ...(v.family === 'Fable' && { family: v.family }),
        })),
    };
  } catch { return {}; }
}
