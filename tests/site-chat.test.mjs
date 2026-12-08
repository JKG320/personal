import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import askSite from '../api/ask-site.js';
import {writeJSON} from '../server/storage.js';

async function request(question, {origin = 'http://localhost', history = []} = {}) {
  const req = {
    method: 'POST',
    headers: {host: 'localhost', origin, 'content-type': 'application/json'},
    body: {question, history},
    socket: {remoteAddress: '127.0.0.1'},
  };
  const res = {
    setHeader() {},
    end(body) { this.payload = JSON.parse(body); },
  };
  await askSite(req, res);
  return {status: res.statusCode, ...res.payload};
}

test('the site chat uses public sources and falls back at the shared AI limit', async t => {
  const localDir = await mkdtemp(join(tmpdir(), 'rev000-chat-'));
  const env = Object.fromEntries(
    ['CMS_LOCAL_STORE', 'CMS_LOCAL_DIR', 'OPENAI_API_KEY', 'VERCEL'].map(name => [name, process.env[name]]),
  );
  t.after(async () => {
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(localDir, {recursive: true, force: true});
  });

  delete process.env.VERCEL;
  delete process.env.OPENAI_API_KEY;
  process.env.CMS_LOCAL_STORE = '1';
  process.env.CMS_LOCAL_DIR = localDir;
  await writeJSON('cms/catalog.json', {
    projects: {
      1: {
        draft: {title: 'PRIVATE DRAFT'},
        published: {title: 'Published title', description: 'Published description', blocks: [{text: 'Published field note'}]},
      },
      2: {draft: {title: 'PRIVATE UNPUBLISHED PROJECT'}},
    },
  }, null);

  assert.equal((await request('What is REV 000?', {origin: 'http://elsewhere.test'})).status, 403);
  assert.equal((await request('')).status, 400);
  assert.match((await request('Who made this site?')).answer, /Jules Gates/);
  const guide = await request('Tell me about A002');
  assert.equal(guide.mode, 'guide');
  assert.match(guide.answer, /Published field note/);

  process.env.OPENAI_API_KEY = 'fake-key-for-local-tests';
  const openAI = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization, 'Bearer fake-key-for-local-tests');
    const payload = JSON.parse(options.body);
    assert.equal(payload.store, false);
    assert.match(payload.input[0].content, /Published field note/);
    assert.doesNotMatch(payload.input[0].content, /PRIVATE DRAFT|PRIVATE UNPUBLISHED PROJECT/);
    assert.equal(payload.input.at(-2).content, 'Tell me about A002');
    assert.equal(payload.input.at(-1).content, 'What does it explore?');
    return Response.json({output: [
      {type: 'message', role: 'assistant', content: [{type: 'output_text', text: 'A site-specific AI answer.'}]},
    ]});
  });

  const ai = await request('What does it explore?', {history: [{role: 'user', content: 'Tell me about A002'}]});
  assert.deepEqual(ai, {status: 200, mode: 'ai', answer: 'A site-specific AI answer.'});
  assert.equal(openAI.mock.callCount(), 1);

  const today = new Date().toISOString().slice(0, 10);
  const {readJSON} = await import('../server/storage.js');
  const counterPath = 'chat/usage/' + today + '.json';
  const {revision} = await readJSON(counterPath);
  await writeJSON(counterPath, {count: 40, visitors: {}}, revision);
  const limited = await request('What is REV 000?');
  assert.equal(limited.mode, 'guide');
  assert.match(limited.notice, /limit/);
  assert.equal(openAI.mock.callCount(), 1);
});
