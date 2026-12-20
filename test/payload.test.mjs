import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPayload, MAX_SESSIONS } from '../src/payload.mjs';

test('outbound Claude rows exclude projects, titles, tool descriptions and inactive work', () => {
  const row = { state: 'working', project: 'PRIVATE', title: 'PRIVATE', text: 'PRIVATE', model: 'Opus', ctx: 1 };
  const report = buildPayload({
    sessions: [row, { ...row, state: 'waiting' }], today: {}, label: 'desktop',
    codex: { active: [{ model: 'GPT' }] }, claudeWindow: 200000, latest: row,
  });
  assert.equal(report.state, 2);
  assert.equal(report.sessions.length, 1);
  assert.equal(report.today.latest.window, 200000);
  assert.equal(JSON.stringify(report).includes('PRIVATE'), false);
  assert.match(report.today.day, /^\d{4}-\d{2}-\d{2}$/);
});

test('the row limit does not change the sensor count', () => {
  const sessions = Array(MAX_SESSIONS + 1).fill({ state: 'working' });
  const report = buildPayload({ sessions });
  assert.equal(report.state, sessions.length);
  assert.equal(report.sessions.length, MAX_SESSIONS);
  assert.equal(report.status, null);
});
