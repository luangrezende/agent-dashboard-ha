import { localDay } from './activity.mjs';

export const MAX_SESSIONS = 8;

function modelFields(s, window) {
  if (!s) return null;
  return { model: s.model, effort: s.effort, ctx: s.ctx, window, last: s.last };
}

export function buildPayload({
  label, version, sessions, today, latest, claudeWindow, quota, codex, weather, now = new Date(),
}) {
  const working = sessions.filter(s => s.state === 'working');
  const list = working.slice(0, MAX_SESSIONS).map(s => ({ ...modelFields(s, claudeWindow), state: 'working' }));
  return {
    state: working.length + (codex?.active.length ?? 0),
    machine: label,
    version,
    sessions: list,
    today: {
      ...today, day: localDay(now), latest: modelFields(latest, claudeWindow),
      ...quota, codex, weather,
    },
    // Older webhook templates still reference this attribute.
    status: null,
  };
}
