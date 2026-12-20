import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { demoServer } from '../scripts/demo.mjs';
import { prepareScreen } from '../ha/www/claude-code.js';

async function serve(t, server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return 'http://127.0.0.1:' + server.address().port;
}

function run(args, env, input = '') {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, args, {
      env, cwd:fileURLToPath(new URL('../', import.meta.url)), windowsHide:true, timeout:30000,
    });
    p.stdout.resume();
    let stderr = '';
    p.stderr.on('data', data => { stderr += data; });
    p.once('error',reject);
    p.once('close', code => code === 0 ? resolve() : reject(Error('Child failed ' + code + ' ' + stderr)));
    p.stdin.end(input);
  });
}

test('one-shot report to loopback carries Claude and Codex, without private text', async t => {
  const root = await mkdtemp(join(tmpdir(),'claude code ha '));
  t.after(() => rm(root,{recursive:true,force:true}));
  const requests = [];
  const url = await serve(t, createServer(async (req,res) => {
    let raw = '';
    for await (const part of req) raw += part;
    requests.push({path:req.url,raw});
    res.writeHead(200).end();
  }));
  const env = { ...process.env, CLAUDE_CODE_HA_HOME:root, CLAUDE_CODE_HA_URL:url,
    CLAUDE_CODE_HA_LABEL:'test', CLAUDE_CODE_HA_WEBHOOK_ID:'fixture',
    CLAUDE_CONFIG_DIR:join(root,'claude'), CODEX_HOME:join(root,'codex') };
  const claude = join(env.CLAUDE_CONFIG_DIR,'projects','PRIVATE');
  const codex = join(env.CODEX_HOME,'sessions','2026','01','01');
  await mkdir(claude,{recursive:true});
  await mkdir(codex,{recursive:true});
  const timestamp = new Date().toISOString();
  const line = o => JSON.stringify({timestamp,...o})+'\n';
  await writeFile(join(claude,'test.jsonl'),line({type:'assistant',cwd:'/PRIVATE',perTurnEffort:'high',
    message:{id:'a',model:'claude-opus-4-6',content:[{type:'text',text:'PRIVATE'}],usage:{output_tokens:17}}}));
  await writeFile(join(codex,'rollout-test.jsonl'),
    line({type:'event_msg',payload:{type:'task_started'}}) +
    line({type:'turn_context',payload:{model:'gpt-5.4',effort:'high',cwd:'PRIVATE'}}));
  await run(['scripts/statusline.mjs'],env,JSON.stringify({session_id:'PRIVATE',rate_limits:{seven_day:{used_percentage:17}}}));
  assert.ok(!(await readFile(join(root,'limits.json'),'utf8')).includes('PRIVATE'));
  await run(['src/collector.mjs','--once'],env);
  assert.equal(requests.length,1);
  assert.equal(requests[0].path,'/api/webhook/fixture');
  assert.ok(!requests[0].raw.includes('PRIVATE'));
  const attrs = JSON.parse(requests[0].raw);
  assert.equal(attrs.today.outputTokens,17);
  assert.equal(attrs.state,2);
  const view = prepareScreen([{attributes:attrs}]);
  assert.deepEqual(view.visible.map(m=>m.name),['Opus 4.6','GPT 5.4']);
  assert.equal(view.providers[0].limits[0].pct,17);
});

test('demo serves the same public assets and refuses arbitrary files', async t => {
  const url = await serve(t,demoServer());
  for (const path of ['/', '/claude-code.html', '/claude-code.js?v=4']) {
    assert.equal((await fetch(url + path)).status,200);
  }
  for (const path of ['/config.json','/src/collector.mjs','/../.env']) {
    assert.equal((await fetch(url + path)).status,404);
  }
});
