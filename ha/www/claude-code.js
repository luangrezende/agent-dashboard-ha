const MIN = 60_000;
const levels = new Map(Object.entries({ none: 0, minimal: 1, low: 1, medium: 2, high: 3, xhigh: 4, max: 5, auto: 0 }));
const fresh = (iso, now, minutes) => Math.abs(now - Date.parse(iso)) <= minutes * MIN;
const parse = v => {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return null; }
};
const list = v => Array.isArray(v) ? v : [];
const dayKey = (date, timeZone) => date.toLocaleDateString('sv-SE', { timeZone });
const byLatest = (a, b) => Date.parse(b.last) - Date.parse(a.last);

export function modelFamily(name) {
  return /opus|sonnet|haiku|fable/i.exec(name ?? '')?.[0].toLowerCase() ?? 'other';
}

export function quotaWindows(source, names, now) {
  const stale = !fresh(source?.updatedAt, now, 10);
  return list(source?.limits).filter(l => l && Number.isFinite(l.minutes) && l.minutes > 0 &&
    (!l.family || names.some(name => modelFamily(name) === String(l.family).toLowerCase())))
    .sort((a,b) => Number(!!a.family) - Number(!!b.family) || b.minutes - a.minutes)
    .map(l => {
      const end = Date.parse(l.resets_at);
      const expired = end <= now;
      const left = end > now ? Math.max(1, Math.round((end - now) / MIN)) : null;
      const pct = expired || !Number.isFinite(l.pct) ? null : Math.max(0, Math.min(l.pct, 100));
      const elapsed = left ? Math.max(0, Math.round(100 * (1 - left / l.minutes))) : null;
      return { family: l.family, minutes: l.minutes, pct, stale, expired, left, elapsed,
        reset: Number.isFinite(end) ? new Date(Math.round(end / MIN) * MIN) : null };
    });
}

export function remaining(minutes) {
  if (!minutes) return '';
  if (minutes < 60) return minutes + ' min';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h' + String(minutes % 60).padStart(2, '0');
  return Math.floor(hours / 24) + 'd ' + hours % 24 + 'h';
}

function groupModels(provider, active, latest) {
  const groups = new Map();
  // Keep the most recent context. Independent context windows cannot be summed.
  for (const row of active.sort(byLatest)) {
    if (!groups.has(row.model)) groups.set(row.model, []);
    groups.get(row.model).push(row);
  }
  if (!groups.size && latest) groups.set(latest.model, [latest]);
  const result = [];
  for (const [name, rows] of groups) {
    const byEffort = new Map();
    for (const { effort, machine } of rows) {
      if (!levels.has(effort)) continue;
      if (!byEffort.has(effort)) byEffort.set(effort, new Set());
      if (machine) byEffort.get(effort).add(machine);
    }
    const efforts = [...byEffort].map(([key, machines]) => ({
      key, level: levels.get(key), machine: [...machines].sort().join(' / '),
    })).sort((a,b) => a.machine.localeCompare(b.machine) || a.level - b.level);
    const { ctx, window, last } = rows[0];
    result.push({ name, provider, efforts, last, active: active.length > 0,
      ctx: Number.isFinite(ctx) && ctx > 0 ? ctx : null,
      window: Number.isFinite(window) && window > 0 ? window : null });
  }
  return result;
}

function summarize(provider, sources, now, today) {
  const byHour = Array(24).fill(0);
  const active = [];
  let latest, quota;
  for (const { attrs, data, live, day } of sources) {
    const claude = provider === 'Claude';
    const stats = claude ? data : data.codex;
    if (day === today) list(stats?.byHour).slice(0,24).forEach((n,i) => {
      if (Number.isFinite(n) && n >= 0) byHour[i] += n;
    });
    if (list(stats?.limits).length && Number.isFinite(Date.parse(stats.updatedAt)) &&
        (!quota || Date.parse(stats.updatedAt) > Date.parse(quota.updatedAt))) quota = stats;
    if (stats?.latest?.model && Number.isFinite(Date.parse(stats.latest.last)) &&
        (!latest || byLatest(stats.latest, latest) < 0)) latest = stats.latest;
    if (!live) continue;
    const rows = claude ? list(parse(attrs.sessions)).filter(s => s?.state === 'working') : list(stats?.active);
    for (const row of rows) {
      if (typeof row?.model === 'string' && row.model && fresh(row.last, now, claude ? 15 : 3)) {
        active.push({ ...row, machine: attrs.machine });
      }
    }
  }
  return { provider, byHour, models: groupModels(provider, active, latest),
    limits: quotaWindows(quota, active.map(s => s.model), now) };
}

export function prepareScreen(sensors, now = new Date(), timeZone) {
  const today = dayKey(now, timeZone);
  const sources = sensors.filter(s => s?.attributes && !['unavailable','unknown'].includes(s.state)).map(s => {
    const attrs = s.attributes;
    const data = parse(attrs.today) ?? {};
    return { attrs, data, day: data.day, live: fresh(attrs.sent_at, now, 3) };
  });
  const providers = ['Claude', 'Codex'].map(p => summarize(p, sources, now, today));
  const weather = sources.map(s => s.data.weather)
    .filter(w => Number.isFinite(w?.celsius) && Number.isInteger(w.code) && fresh(w.time, now, 60))
    .sort((a,b) => Date.parse(b.time) - Date.parse(a.time))[0];
  const rows = providers.flatMap(p => p.models);
  // Pick the latest three without reshuffling the screen on every tool call.
  const visible = rows.sort((a,b) => Number(b.active) - Number(a.active) || byLatest(a,b)).slice(0,3);
  visible.sort((a,b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
  const hours = providers[0].byHour.map((n,i) => n + providers[1].byHour[i]);
  const hour = Number(now.toLocaleTimeString('en-GB',{ timeZone, hour: '2-digit', hourCycle: 'h23' }));
  return { providers, visible, weather, hours, hour, online: sources.some(s => s.live), connected: !!sources.length };
}
