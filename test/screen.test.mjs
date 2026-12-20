import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareScreen, quotaWindows, remaining, modelFamily } from '../ha/www/claude-code.js';

const now = new Date('2026-12-20T01:30:00Z');
const stamp = seconds => new Date(+now - seconds * 1000).toISOString();
const timeZone = 'America/Sao_Paulo';
const screen = (...sensors) => prepareScreen(sensors, now, timeZone);
const row = (model, seconds, effort = 'high', ctx = 500) =>
  ({ model, effort, last: stamp(seconds), ctx, window: 200000, state: 'working' });
const sensor = (machine, sessions, data = {}, age = 0) => ({
  attributes: { machine, sessions, sent_at: stamp(age), today: { day: '2026-12-19', ...data } },
});
const weekly = { minutes: 10080, pct: 19, resets_at: stamp(-86400) };

test('a missing or unavailable entity never looks live', () => {
  assert.equal(screen().connected, false);
  assert.equal(screen({state:'unavailable',attributes:{}}).online, false);
  assert.deepEqual(screen(sensor('A', [row('Opus', 1)], {}, 181)).visible, []);
});

test('one model across machines keeps each distinct effort and the newest context', () => {
  const first = sensor('Desktop', [row('Opus', 3, 'xhigh'), row('Opus', 5, 'xhigh')]);
  const second = sensor('Laptop', JSON.stringify([row('Opus', 2, 'medium', 1200)]));
  const { visible } = screen(first, second);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].ctx, 1200);
  assert.deepEqual(visible[0].efforts, [
    { key:'xhigh', level:4, machine:'Desktop' }, { key:'medium', level:2, machine:'Laptop' },
  ]);
});

test('only the three most recent active models are visible, with a stable display order', () => {
  const a = sensor('A', [row('Opus', 1),row('Fable', 6),row('Sonnet', 10),row('Opus', 12)],
    { codex: { active:[row('GPT', 4)] } });
  assert.deepEqual(screen(a).visible.map(m => m.name), ['Fable','Opus','GPT']);
});

test('a recent model is labelled as historical and does not crowd out active work', () => {
  const a = sensor('A', [{ ...row('Fable', 1),state:'waiting' },row('Haiku', 901)],
    { latest:row('Opus', 31), codex: { active:[row('GPT', 181)] } });
  assert.equal(screen(a).visible.length, 1);
  assert.equal(screen(a).visible[0].active, false);
  assert.equal(screen(a).visible[0].name, 'Opus');
  const b = sensor('B', [], { codex:{ active:[row('A', 33),row('B', 50),row('C', 100)] } });
  assert.ok(screen(a,b).visible.every(m => m.active));
});

test('local day, chart and offline machines use the requested zone', () => {
  const a = sensor('A', [], { byHour:[7,2], codex:{byHour:[1,2]} });
  const b = sensor('B', [], { byHour:[2,3] }, 800);
  const c = sensor('C', [], { day:'2026-12-18',byHour:[800] });
  a.attributes.today = JSON.stringify(a.attributes.today);
  const view = screen(a,b,c);
  assert.equal(view.hour,22);
  assert.deepEqual(view.hours.slice(0,2),[10,7]);
  assert.equal(view.hours.length,24);
  assert.equal(prepareScreen([b],now,'UTC').hours[0],0);
});

test('one newest quota per provider, without adding percentages from different PCs', () => {
  const a = sensor('A', [], { limits:[weekly], updatedAt:stamp(30) });
  const b = sensor('B', [], { limits:[{...weekly,pct:44}],updatedAt:stamp(5) });
  assert.deepEqual(screen(a,b).providers[0].limits.map(l => l.pct), [44]);
});

test('family limits only accompany that family and the main weekly window comes first', () => {
  const source = { updatedAt:stamp(0), limits:[{minutes:300,pct:5},{...weekly,family:'Fable'},weekly] };
  const limits = quotaWindows(source, ['Fable 5.2'], now);
  assert.deepEqual(limits.map(l=>l.minutes),[10080,300,10080]);
  assert.equal(limits[0].elapsed,86);
  assert.equal(remaining(limits[0].left),'1d 0h');
  assert.equal(quotaWindows(source, ['Opus'], now).length,2);
  assert.equal(modelFamily('Haiku 4.5'),'haiku');
  assert.equal(modelFamily('unknown'),'other');
});

test('expired, stale and missing percentages stay distinct from real zero', () => {
  const limits = [{...weekly,resets_at:stamp(1)}, {...weekly,pct:null}, {...weekly,pct:0}];
  const rows = quotaWindows({updatedAt: stamp(601), limits}, [], now);
  assert.ok(rows.every(l => l.stale));
  assert.equal(rows[0].expired,true);
  assert.deepEqual(rows.map(l=>l.pct), [null,null,0]);
  assert.equal(remaining(61),'1h01');
  assert.equal(remaining(45),'45 min');
});

test('weather expires after an hour', () => {
  const weather = {city:'Lisbon',celsius:20,code:1,time:stamp(60)};
  const s = sensor('A',[],{weather});
  assert.equal(screen(s).weather.city, 'Lisbon');
  weather.time = stamp(3601);
  assert.equal(screen(s).weather, undefined);
});
