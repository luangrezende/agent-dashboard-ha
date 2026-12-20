import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, mkdir, rm, writeFile, appendFile } from 'node:fs/promises';
import { CodexReader } from '../src/codex.mjs';
import { fetchWeather } from '../src/weather.mjs';
import { fromStatusLine } from '../src/limits.mjs';

const now = new Date();
const line = (type,payload) => JSON.stringify({timestamp:now.toISOString(),type,payload}) + '\n';
const event = (type,extra) => line('event_msg',{type,...extra});
const tick = event('token_count', {
  info:{model_context_window:256000,last_token_usage:{total_tokens:61000},total_token_usage:{output_tokens:99}},
  rate_limits:{ primary:{window_minutes:300,used_percent:12,resets_at:1800000000} },
});

test('Codex reads resumed threads incrementally, including partial lines and repeated usage records', async t => {
  const root = await mkdtemp(join(tmpdir(),'codex-ha-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const path = join(root,'2025','12','01');
  await mkdir(path,{recursive:true});
  const file = join(path,'rollout-1.jsonl');
  const usage = line('token_usage_record',{model:'gpt-5.4',response_id:'a',usage:{output_tokens:27}});
  const reader = new CodexReader(root);
  assert.equal(reader.accepts(join(path,'notes.jsonl')),false);
  await writeFile(file,event('task_started') + line('turn_context',{model:'gpt-5.4',effort:'high'}) +
    event('user_message',{message:'PRIVATE'}) + tick + tick + usage.slice(0,-1));
  await reader.readAll();
  assert.equal(reader.snapshot(now).byHour[now.getHours()],99);
  await appendFile(file,'\n' + usage + tick);
  await reader.read(file);
  const data = reader.snapshot(now);
  assert.equal(data.active[0].model,'GPT 5.4');
  assert.equal(data.active[0].window,256000);
  assert.equal(data.active[0].ctx,61000);
  assert.equal(data.byHour[now.getHours()],27);
  assert.equal(data.limits[0].pct,12);
  assert.equal(JSON.stringify(data).includes('PRIVATE'),false);
  assert.equal(reader.snapshot(new Date(+now + 181000)).active.length,0);
  await appendFile(file,event('task_complete'));
  await reader.read(file);
  assert.equal(reader.snapshot(now).active.length,0);
  assert.equal(reader.snapshot(now).latest.model,'GPT 5.4');
});

test('Claude status line reads optional limits without retaining extra fields', () => {
  assert.deepEqual(fromStatusLine({}).limits,[]);
  const result = fromStatusLine({rate_limits:{
    seven_day:{used_percentage:0,resets_at:1800000000,private:'PRIVATE'},
    five_hour:{used_percentage:12.5}, seven_day_fable:{used_percentage:7},
  }});
  assert.deepEqual(result.limits.map(w=>w.pct),[0,12.5,7]);
  assert.equal(result.limits[0].resets_at,new Date(1800000000000).toISOString());
  assert.equal(result.limits[2].family,'Fable');
  assert.equal(JSON.stringify(result).includes('PRIVATE'),false);
});

test('optional weather sends only coordinates and public parameters, preserving zero degrees', async () => {
  const city = {city:'Example',latitude:41,longitude:-7};
  const result = await fetchWeather(city,async (url,options) => {
    assert.equal(url.origin,'https://api.open-meteo.com');
    assert.deepEqual([...url.searchParams.keys()],['latitude','longitude','current','timeformat']);
    assert.equal(options.redirect,'error');
    return {ok:true,json:async()=>({current:{time:1800000000,temperature_2m:0,weather_code:0,is_day:0}})};
  });
  assert.equal(result.celsius,0);
  assert.equal(result.day,false);
  assert.equal(await fetchWeather({ ...city, latitude:91 },assert.fail),null);
  await assert.rejects(fetchWeather(city,async()=>({ok:false,status:503})),/503/);
});
