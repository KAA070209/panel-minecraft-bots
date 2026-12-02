'use strict';

// Spike test: tidak membuka koneksi jaringan. Klien Bedrock diganti fake
// supaya alur connect/join/chat/kick/shutdown bisa diverifikasi cepat.

const { createBedrockRunner } = require('../lib/bedrockRunner');

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) });
  process.stdout.write(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}\n`);
}

class FakeClient {
  constructor(options) {
    this.options = options;
    this.handlers = new Map();
    this.queued = [];
    this.closed = false;
  }

  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, []);
    this.handlers.get(name).push(fn);
    return this;
  }

  emit(name, payload) {
    for (const fn of this.handlers.get(name) || []) fn(payload);
  }

  queue(name, params) {
    this.queued.push({ name, params });
  }

  close() {
    this.closed = true;
  }
}

function makeLogger(lines) {
  return {
    info: (message) => lines.push(`INFO ${message}`),
    warn: (message) => lines.push(`WARN ${message}`),
    error: (message) => lines.push(`ERROR ${message}`),
    debug: () => {},
    success: (message) => lines.push(`OK ${message}`)
  };
}

const config = {
  server: { host: 'bedrock.example.com', port: 19132 },
  account: { username: 'BedrockBot' },
  version: '1.21.130',
  reconnect: { baseMs: 60000, maxMs: 180000, factor: 1.8, jitter: 0 }
};

const lines = [];
let client = null;
const runner = createBedrockRunner({
  config,
  logger: makeLogger(lines),
  clientFactory: (options) => {
    client = new FakeClient(options);
    return client;
  }
});

check('initial status connecting', runner.state.status === 'connecting');
runner.connect();
check('client created once', Boolean(client));
check('offline auth used', client.options.offline === true);
check('username forwarded', client.options.username === 'BedrockBot');
check('bedrock port used', client.options.port === 19132);
check('bedrock version forwarded', client.options.version === '1.21.130');
check('native raknet avoided', client.options.raknetBackend === 'jsp-raknet');
check('skipPing defaults true to avoid 1s ad-ping timeout', client.options.skipPing === true);
check('connectTimeout default forwarded', client.options.connectTimeout === 30000);

client.emit('join');
check('join sets online', runner.state.status === 'online');
check('join increments counter', runner.state.joins === 1);
check('join resets backoff', runner.state.backoff.attempt === 0);
check('control target reports online', runner.getTarget().status === 'online');
check('greeting off by default', client.queued.length === 0);

runner.setOptions({ sendGreeting: true });
runner.connect();
const second = client;
second.emit('join');
check('greeting chat queued when enabled', second.queued.length === 1 && second.queued[0].name === 'text');

second.emit('text', { source_name: 'Player', message: 'halo' });
check('incoming chat logged', lines.some((line) => line.includes('chat <Player> halo')));
second.emit('text', { source_name: 'BedrockBot', message: 'echo' });
check('own chat not relayed', !lines.some((line) => line.includes('chat <BedrockBot> echo')));

second.emit('kick', { message: 'server penuh' });
check('kick closes client', second.closed === true);
check('kick schedules reconnect', runner.state.status === 'reconnecting');
check('kick increments backoff', runner.state.backoff.attempt === 1);

runner.shutdown('test selesai');
check('shutdown sets stopped', runner.state.status === 'stopped');

let boom = null;
const broken = createBedrockRunner({
  config,
  logger: makeLogger([]),
  clientFactory: () => { throw new Error('paket belum ada'); }
});
broken.connect();
boom = broken.state;
check('factory error becomes fatal', boom.status === 'fatal' || boom.status === 'reconnecting');
broken.shutdown('selesai');

let customClient = null;
const custom = createBedrockRunner({
  config: {
    ...config,
    bedrock: { connectTimeoutMs: 25000, skipPing: false }
  },
  logger: makeLogger([]),
  clientFactory: (options) => {
    customClient = new FakeClient(options);
    return customClient;
  }
});
custom.connect();
check('custom connectTimeout forwarded', customClient.options.connectTimeout === 25000);
check('custom skipPing forwarded', customClient.options.skipPing === false);
custom.shutdown('selesai');

const failed = results.filter((result) => !result.ok);
process.stdout.write(`\n${results.length - failed.length}/${results.length} bedrock spike tests lulus\n`);
if (failed.length) process.exitCode = 1;
