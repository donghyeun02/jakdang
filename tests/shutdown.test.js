const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { keyFor } = require('./helpers');
const { createRelay } = require('../server/relay');
const { shutdownNotice, SHUTDOWN_CODE } = require('../server/shutdown');

const ENDS_AT = Date.parse('2026-12-06T00:00:00+09:00');

async function withRelay(clock, fn) {
  const relay = createRelay({ port: 0, now: () => clock.t, shutdownAt: ENDS_AT, repo: 'naego/jakdang' });
  await relay.ready;
  try {
    await fn(relay.port());
  } finally {
    await relay.close();
  }
}

function connect(port, code) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const inbox = [];
  let closed = null;
  ws.on('message', (raw) => inbox.push(JSON.parse(String(raw))));
  ws.on('close', (c) => { closed = c; });
  const opened = new Promise((r) => ws.on('open', r));
  const hello = () => ws.send(JSON.stringify({ type: 'hello', code, key: keyFor(code), name: '사용자', room: 'ROOM22' }));
  const until = async (fn) => {
    for (let i = 0; i < 100 && !fn(); i += 1) await new Promise((r) => setTimeout(r, 20));
    return fn();
  };
  return { ws, inbox, opened, hello, until, closedCode: () => closed };
}

test('the notice names the shutdown date in Korean time and fits one chat line', () => {
  const text = shutdownNotice(ENDS_AT);
  assert.match(text, /12월 6일/);
  assert.ok(text.length <= 80, `${text.length} chars`);
});

test('before the end date, everyone who signs in gets the notice as a chat line (old apps show it too)', () =>
  withRelay({ t: ENDS_AT - 86_400_000 }, async (port) => {
    const a = connect(port, 'ENDA01');
    await a.opened;
    a.hello();
    assert.ok(await a.until(() => a.inbox.some((m) => m.type === 'said')));
    const line = a.inbox.find((m) => m.type === 'said');
    assert.match(line.from, /^[A-Z0-9]{6}$/, 'a valid sender code so every app version accepts the line');
    assert.equal(line.message, shutdownNotice(ENDS_AT));
    assert.ok(a.inbox.some((m) => m.type === 'welcome'), 'the app still works until then');
    a.ws.close();
  }));

test('from the end date, sign-ins are refused with the notice and a close code apps stop on', () =>
  withRelay({ t: ENDS_AT + 1 }, async (port) => {
    const a = connect(port, 'ENDB01');
    await a.opened;
    a.hello();
    assert.ok(await a.until(() => a.closedCode() !== null));
    assert.equal(a.closedCode(), SHUTDOWN_CODE);
    assert.ok(!a.inbox.some((m) => m.type === 'welcome'));
    assert.ok(a.inbox.some((m) => m.type === 'said'));
  }));

test('an app turned away because the service ended stops reconnecting', async () => {
  const { createTransport } = require('../src/main/transport');
  const clock = { t: ENDS_AT + 1 };
  const relay = createRelay({ port: 0, now: () => clock.t, shutdownAt: ENDS_AT });
  await relay.ready;
  const statuses = [];
  let opens = 0;
  const transport = createTransport({
    getHello: () => { opens += 1; return { code: 'ENDC01', key: keyFor('ENDC01'), name: '사용자' }; },
    onMessage: () => {},
    onStatus: (s) => statuses.push(s),
  });
  try {
    transport.connect(`ws://127.0.0.1:${relay.port()}`);
    for (let i = 0; i < 100 && !statuses.some((s) => s.ended); i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.ok(statuses.some((s) => s.ended), 'told the service ended');
    await new Promise((r) => setTimeout(r, 1500)); // longer than the first retry
    assert.equal(opens, 1, 'did not try again');
  } finally {
    transport.stop();
    await relay.close();
  }
});

test('downloads stop once a shutdown date is set', () =>
  withRelay({ t: ENDS_AT - 1 }, async (port) => {
    const res = await fetch(`http://127.0.0.1:${port}/download/win`, { redirect: 'manual' });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/');
  }));
