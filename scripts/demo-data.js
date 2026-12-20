// Browser-only fixture. No collector, credentials or Home Assistant connection.
const at = minutes => new Date(Date.now() + minutes * 60_000).toISOString();
const sample = (model, effort, ctx, window) => ({ model, effort, ctx, window, last: at(0), state: 'working' });
const windowOf = (pct, minutes, left, family) => ({ pct, minutes, resets_at: at(left), family });
const day = new Date().toLocaleDateString('sv-SE');
const hour = new Date().getHours();
const byHour = scale => Array.from({ length:24 }, (_, i) =>
  i > hour ? 0 : Math.round(scale * (i < 6 ? 0.04 : (1 + (i * 7) % 9) / 10)));
const main = {
  machine: 'Desktop', sent_at: at(0),
  sessions: [sample('Opus 5.5', 'xhigh', 233000, 1000000), sample('Fable 5.2', 'high', 154000, 1000000)],
  today: {
    day, byHour: byHour(120000), updatedAt: at(0),
    limits: [windowOf(34, 10080, 3900), windowOf(17, 10080, 3900, 'Fable')],
    weather: { city: 'Lisbon', celsius: 21, day: true, code: 2, time: at(0) },
    codex: {
      active: [sample('GPT 5.4', 'high', 94000, 256000)], byHour: byHour(17000),
      updatedAt: at(0), limits: [windowOf(22, 10080, 6000), windowOf(46, 300, 125)],
    },
  },
};
const laptop = {
  machine: 'Laptop', sent_at: at(0), sessions: [sample('Opus 5.5', 'medium', 92000, 1000000)],
  today: { day, byHour: byHour(24000) },
};
document.querySelector('home-assistant').hass = {
  connected: true,
  states: {
    'sensor.claude_code_main': { attributes: main },
    'sensor.claude_code_laptop': { attributes: laptop },
  },
};
