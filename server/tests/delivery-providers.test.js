import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { SMTPServer } from 'smtp-server';
import { createSmshubProvider } from '../src/services/delivery/smshubProvider.js';
import { createSmtpProvider } from '../src/services/delivery/smtpProvider.js';
import { otpEmail } from '../src/services/delivery/templates.js';

// SMTPServer keeps its net.Server in `.server`; http.Server is its own.
const listen = (server) =>
  new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.server ?? server).address().port)));

describe('SMSHub provider (against a local stand-in for api.smshub.et)', () => {
  let server;
  let url;
  const requests = [];
  let respond; // (req, body, res) => void, set per test

  before(async () => {
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const body = raw ? JSON.parse(raw) : null;
        requests.push({ method: req.method, url: req.url, headers: req.headers, body });
        respond(req, body, res);
      });
    });
    url = `http://127.0.0.1:${await listen(server)}/api/sms`;
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });

  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const logs = [];
  const provider = (opts = {}) => createSmshubProvider({ apiUrl: url, apiKey: 'sk_live_secret123', retryDelayMs: 10, log: (l) => logs.push(l), ...opts });

  test('sends the documented request and returns the message id', async () => {
    requests.length = 0;
    respond = (req, body, res) =>
      json(res, 200, { status: 'success', data: { message_id: 'msg_123', msisdn: '0911234567', message_status: 'queued' }, request_id: 'req_1' });
    const result = await provider().send({ to: '+251911234567', text: 'Your code is 123456' });
    assert.deepEqual(result, { messageId: 'msg_123' });
    const [r] = requests;
    assert.equal(r.method, 'POST');
    assert.equal(r.url, '/api/sms');
    assert.equal(r.headers.authorization, 'Bearer sk_live_secret123');
    assert.match(r.headers['content-type'], /application\/json/);
    assert.deepEqual(r.body, { msisdn: '+251911234567', text: 'Your code is 123456' });
  });

  test('a number SMSHub rejects becomes PHONE_REJECTED (422)', async () => {
    for (const errorType of ['invalid_msisdn', 'fake_number', 'carrier_rejected']) {
      respond = (req, body, res) => json(res, 422, { status: 'error', error_type: errorType, message: 'nope', request_id: 'req_2' });
      await assert.rejects(provider().send({ to: '+251911234567', text: 'x' }), (err) => err.status === 422 && err.code === 'PHONE_REJECTED');
    }
  });

  test('account problems become SMS_UNAVAILABLE (503) and the log holds no number, text or key', async () => {
    logs.length = 0;
    for (const [status, errorType] of [[402, 'insufficient_credits'], [401, 'invalid_api_key'], [403, 'daily_limit'], [429, 'rate_limited']]) {
      respond = (req, body, res) => json(res, status, { status: 'error', error_type: errorType, message: 'x', request_id: 'req_3' });
      await assert.rejects(provider().send({ to: '+251911234567', text: 'code 654321' }), (err) => err.status === 503 && err.code === 'SMS_UNAVAILABLE');
    }
    assert.equal(logs.length, 4);
    assert.match(logs[0], /insufficient_credits/);
    for (const line of logs) assert.ok(!/911234567|654321|sk_live/.test(line), line);
  });

  test('a temporary outage (502/503) is retried once', async () => {
    requests.length = 0;
    let calls = 0;
    respond = (req, body, res) =>
      ++calls === 1
        ? json(res, 503, { status: 'error', error_type: 'network_unavailable', message: 'x' })
        : json(res, 200, { status: 'success', data: { message_id: 'msg_retry' } });
    assert.deepEqual(await provider().send({ to: '+251911234567', text: 'x' }), { messageId: 'msg_retry' });
    assert.equal(requests.length, 2);
  });

  test('a timeout is not retried (the SMS may already be on its way)', async () => {
    requests.length = 0;
    respond = (req, body, res) => setTimeout(() => json(res, 200, { status: 'success', data: {} }), 400);
    await assert.rejects(provider({ timeoutMs: 100 }).send({ to: '+251911234567', text: 'x' }), (err) => err.code === 'SMS_UNAVAILABLE');
    assert.equal(requests.length, 1);
  });

  test('a non-JSON error page is handled', async () => {
    respond = (req, body, res) => {
      res.writeHead(500, { 'Content-Type': 'text/html' });
      res.end('<h1>Internal error</h1>');
    };
    await assert.rejects(provider().send({ to: '+251911234567', text: 'x' }), (err) => err.code === 'SMS_UNAVAILABLE');
  });

  test('an unreachable server is handled', async () => {
    const p = createSmshubProvider({ apiUrl: 'http://127.0.0.1:1/api/sms', apiKey: 'k', log: () => {} });
    await assert.rejects(p.send({ to: '+251911234567', text: 'x' }), (err) => err.code === 'SMS_UNAVAILABLE');
  });
});

describe('SMTP provider (against a local SMTP server)', () => {
  const received = [];
  let rejectRecipient = false;
  let server;
  let port;
  let plainServer;
  let plainPort;

  before(async () => {
    // smtp-server offers STARTTLS with its built-in test certificate.
    server = new SMTPServer({
      authOptional: false,
      onAuth(auth, session, cb) {
        if (auth.username === 'app@example.com' && auth.password === 'app-password') return cb(null, { user: 'ok' });
        return cb(Object.assign(new Error('Invalid login'), { responseCode: 535 }));
      },
      onRcptTo(address, session, cb) {
        if (rejectRecipient) return cb(Object.assign(new Error('No such user'), { responseCode: 550 }));
        return cb();
      },
      onData(stream, session, cb) {
        let raw = '';
        stream.on('data', (c) => (raw += c));
        stream.on('end', () => {
          received.push({ to: session.envelope.rcptTo.map((r) => r.address), raw, secure: session.secure });
          cb();
        });
      },
      logger: false,
    });
    port = await listen(server);
    // A server without STARTTLS: the provider must refuse to send credentials over it.
    plainServer = new SMTPServer({ hideSTARTTLS: true, authOptional: true, logger: false, onData: (s, _x, cb) => s.on('end', cb).resume() });
    plainPort = await listen(plainServer);
  });
  after(() => {
    server.close();
    plainServer.close();
  });

  const config = (overrides = {}) => ({
    host: '127.0.0.1',
    port,
    secure: false,
    user: 'app@example.com',
    password: 'app-password',
    from: 'no-reply@example.com',
    fromName: 'Online Friendship Community',
    tls: { rejectUnauthorized: false }, // the local test certificate is self-signed
    log: () => {},
    ...overrides,
  });

  test('delivers the verification email over STARTTLS with HTML and text parts', async () => {
    const message = otpEmail({ code: '483921', minutes: 5 });
    await createSmtpProvider(config()).send({ to: 'member@example.com', ...message });
    const mail = received.at(-1);
    assert.deepEqual(mail.to, ['member@example.com']);
    assert.equal(mail.secure, true, 'the connection was upgraded to TLS');
    assert.match(mail.raw, /Subject: Verify Your Online Friendship Community Account/);
    assert.match(mail.raw, /From: Online Friendship Community <no-reply@example\.com>/);
    assert.match(mail.raw, /Content-Type: text\/plain/);
    assert.match(mail.raw, /Content-Type: text\/html/);
    assert.match(mail.raw, /483921/);
  });

  test('wrong credentials become EMAIL_UNAVAILABLE (503), not a user error', async () => {
    const logs = [];
    await assert.rejects(
      createSmtpProvider(config({ password: 'wrong', log: (l) => logs.push(l) })).send({ to: 'member@example.com', ...otpEmail({ code: '111111', minutes: 5 }) }),
      (err) => err.status === 503 && err.code === 'EMAIL_UNAVAILABLE',
    );
    assert.ok(!/wrong|member@example|111111/.test(logs.join('\n')));
  });

  test('a rejected recipient becomes EMAIL_REJECTED (422)', async () => {
    rejectRecipient = true;
    try {
      await assert.rejects(
        createSmtpProvider(config()).send({ to: 'nobody@example.com', ...otpEmail({ code: '111111', minutes: 5 }) }),
        (err) => err.status === 422 && err.code === 'EMAIL_REJECTED',
      );
    } finally {
      rejectRecipient = false;
    }
  });

  test('refuses to send when the server offers no TLS', async () => {
    await assert.rejects(
      createSmtpProvider(config({ port: plainPort })).send({ to: 'member@example.com', ...otpEmail({ code: '111111', minutes: 5 }) }),
      (err) => err.code === 'EMAIL_UNAVAILABLE',
    );
  });

  test('an unreachable server is handled', async () => {
    await assert.rejects(
      createSmtpProvider(config({ port: 1 })).send({ to: 'member@example.com', ...otpEmail({ code: '111111', minutes: 5 }) }),
      (err) => err.code === 'EMAIL_UNAVAILABLE',
    );
  });
});
