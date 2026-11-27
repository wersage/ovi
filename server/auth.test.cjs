const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createAuth } = require('./auth.cjs');

test('the editor requires a session, first setup persists, and logout and restart revoke access', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-auth-test-'));
  const base = 'http://127.0.0.1:4393';
  const credentials = { username: 'alex', password: 'long-private-password' };
  let server;
  const start = async () => {
    server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
      env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4393', CMS_ADMIN_PASSWORD: '', CMS_HOST: '127.0.0.1', CMS_PUBLIC_ORIGIN: '' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => { throw new Error('CMS failed to start'); })
    ]);
  };
  const stop = async () => {
    if (server?.exitCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  };
  const request = (url, method = 'GET', data, cookie = '', headers = {}) => fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor', Cookie: cookie, ...headers },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  try {
    await start();
    assert.deepEqual(await (await request('/api/auth/session')).json(), { authenticated: false, setupRequired: true });
    const denied = await request('/api/admin/projects');
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('www-authenticate'), null, 'no native browser login dialog');
    for (const endpoint of ['/api/admin/projects', '/api/admin/order', '/api/uploads', '/api/uploads/icons'])
      assert.equal((await request(endpoint, 'POST', {})).status, 401, endpoint);
    assert.equal((await request('/api/projects')).status, 200, 'the portfolio remains public');
    assert.equal((await request('/api/auth/setup', 'POST', credentials, '', { Origin: 'https://outside.example' })).status, 403);
    assert.equal((await request('/api/auth/setup', 'POST', { ...credentials, password: 'short' })).status, 400);
    const setup = await request('/api/auth/setup', 'POST', credentials);
    assert.equal(setup.status, 200);
    const firstCookie = setup.headers.get('set-cookie');
    assert.match(firstCookie, /HttpOnly/);
    assert.match(firstCookie, /SameSite=Lax/);
    assert.match(firstCookie, /Path=\/api/);
    const cookie = firstCookie.split(';')[0];
    assert.equal((await request('/api/admin/projects', 'GET', undefined, cookie)).status, 200);
    const session = await (await request('/api/auth/session', 'GET', undefined, cookie)).json();
    assert.equal(session.username, 'alex');
    assert.equal(session.authenticated, true);
    const stored = fs.readFileSync(path.join(dir, 'auth.json'), 'utf8');
    assert.ok(!stored.includes(credentials.password), 'only the salted password hash is stored');
    assert.match(JSON.parse(stored).hash, /^[a-f0-9]{128}$/);
    assert.equal((await request('/api/auth/setup', 'POST', credentials)).status, 409, 'setup cannot replace the account');
    assert.equal((await request('/api/auth/login', 'POST', { ...credentials, password: 'incorrect-password' })).status, 401);
    assert.equal((await request('/api/auth/login', 'POST', { ...credentials, username: 'wrong-user' })).status, 401);
    assert.equal((await request('/api/auth/logout', 'POST', {}, cookie)).status, 200);
    assert.equal((await request('/api/admin/projects', 'GET', undefined, cookie)).status, 401, 'old cookies stop working');
    const login = await request('/api/auth/login', 'POST', credentials);
    assert.equal(login.status, 200);
    const nextCookie = login.headers.get('set-cookie').split(';')[0];
    assert.notEqual(nextCookie, cookie);
    await stop();
    await start();
    assert.deepEqual(await (await request('/api/auth/session')).json(), { authenticated: false, setupRequired: false });
    assert.equal((await request('/api/admin/projects', 'GET', undefined, nextCookie)).status, 401);
    assert.equal((await request('/api/auth/login', 'POST', credentials)).status, 200, 'saved credentials survive a restart');
  } finally {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sessions expire, secure cookies are used on HTTPS, and repeated logins are limited', async () => {
  let time = Date.now();
  const auth = createAuth({ dataDir: path.join(os.tmpdir(), 'unused-auth-test-dir'), username: 'admin', password: 'test-password', secureCookies: true, now: () => time });
  const input = { username: 'admin', password: 'test-password' };
  const req = { method: 'POST', headers: {}, socket: { remoteAddress: '127.0.0.1' } };
  let cookie;
  const res = { setHeader(name, value) { if (name === 'Set-Cookie') cookie = value; } };
  let result;
  const send = (_status, value) => { result = value; };
  const login = values => auth.handle(req, res, '/api/auth/login', async () => values, send);
  await login(input);
  assert.match(cookie, /; Secure$/);
  const authenticated = { ...req, method: 'GET', headers: { cookie: cookie.split(';')[0] } };
  assert.doesNotThrow(() => auth.requireLogin(authenticated, '/api/admin/projects'));
  time += 12 * 60 * 60 * 1000 + 1;
  assert.throws(() => auth.requireLogin(authenticated, '/api/admin/projects'), { status: 401 });
  for (let i = 0; i < 10; i++) await assert.rejects(login({ ...input, password: 'wrong' }), { status: 401 });
  await assert.rejects(login(input), { status: 429 });
  time += 15 * 60 * 1000 + 1;
  await login(input);
  assert.equal(result.authenticated, true);
});

test('login return links stay in the editor and cannot redirect to another website', () => {
  const ts = require('typescript');
  const loaded = { exports: {} };
  const output = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/app/auth-return.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  new Function('module', 'exports', output)(loaded, loaded.exports);
  const { editorReturnUrl } = loaded.exports;
  for (const url of [null, '', 'https://outside.example', '//outside.example/admin', '/administrator', '/admin/login', '/admin/login/extra', '/admin/../projects', '/admin/%2e%2e/projects', '/admin\\outside', '/admin\n'])
    assert.equal(editorReturnUrl(url), '/admin', String(url));
  assert.equal(editorReturnUrl('/admin/projects/123/visual?view=phone#title'), '/admin/projects/123/visual?view=phone#title');
  assert.equal(editorReturnUrl('/admin?section=drafts'), '/admin?section=drafts');
});
