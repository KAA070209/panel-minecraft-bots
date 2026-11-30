'use strict';

const EventEmitter = require('events');
const { loadConfig } = require('../lib/config');
const { attachDeathBack, readSettings } = require('../lib/deathback');

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) });
  process.stdout.write(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}\n`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function logger() {
  return { debug() {}, info() {}, warn() {}, success() {} };
}

function makeBot() {
  const bot = new EventEmitter();
  bot.messages = [];
  bot.killed = false;
  bot.chat = (message) => { bot.messages.push(message); };
  return bot;
}

function configFrom(overrides = {}, env = {}) {
  return loadConfig([], {
    MC_NO_ENV_FILE: '1',
    MC_CONFIG_JSON: JSON.stringify({ server: { host: 'localhost', port: 25565 }, ...overrides }),
    ...env
  });
}

async function run() {
  process.stdout.write('\n[deathback] auto /back setelah mati\n');

  const defaults = configFrom();
  check('default aktif dengan perintah /back',
    defaults.survival.backOnDeath === true
      && defaults.survival.backCommand === '/back'
      && defaults.survival.backRetryCount === 2,
    JSON.stringify(readSettings(defaults)));
  check('MC_BACK_ON_DEATH=0 mematikan fitur',
    configFrom({}, { MC_BACK_ON_DEATH: '0' }).survival.backOnDeath === false);
  check('MC_BACK_COMMAND mengganti perintah',
    configFrom({}, { MC_BACK_COMMAND: '/home back' }).survival.backCommand === '/home back');

  const bot = makeBot();
  const agent = attachDeathBack(bot, configFrom({ survival: { backDelayMs: 5, backRetryCount: 0 } }), logger());
  agent.start();
  bot.emit('spawn');
  await sleep(20);
  check('spawn awal tidak mengirim /back', bot.messages.length === 0, bot.messages.join(','));

  bot.emit('death');
  bot.emit('spawn');
  await sleep(30);
  check('/back dikirim setelah respawn', bot.messages.join(',') === '/back', bot.messages.join(','));
  check('statistik death/back tercatat', agent.stats().deaths === 1 && agent.stats().backs === 1,
    JSON.stringify(agent.stats()));

  bot.emit('spawn');
  await sleep(20);
  check('spawn biasa tidak mengirim /back lagi', bot.messages.length === 1, bot.messages.join(','));
  agent.stop();

  const fallbackBot = makeBot();
  const fallbackAgent = attachDeathBack(fallbackBot,
    configFrom({ survival: { backDelayMs: 0, backTimeoutMs: 100, backRetryCount: 0 } }), logger());
  fallbackAgent.start();
  fallbackBot.emit('death');
  await sleep(150);
  check('tanpa respawn tetap kirim /back setelah timeout',
    fallbackBot.messages.join(',') === '/back', fallbackBot.messages.join(','));
  fallbackAgent.stop();

  const disabledBot = makeBot();
  const disabledAgent = attachDeathBack(disabledBot,
    configFrom({ survival: { backOnDeath: false } }), logger());
  disabledAgent.start();
  disabledBot.emit('death');
  disabledBot.emit('spawn');
  await sleep(30);
  check('backOnDeath=false tidak mengirim apa pun', disabledBot.messages.length === 0,
    disabledBot.messages.join(','));

  const customBot = makeBot();
  const customAgent = attachDeathBack(customBot,
    configFrom({ survival: { backCommand: '/home back', backDelayMs: 5, backRetryCount: 0 } }), logger());
  customAgent.start();
  customBot.emit('death');
  customBot.emit('spawn');
  await sleep(30);
  check('perintah bisa diganti lewat config', customBot.messages.join(',') === '/home back',
    customBot.messages.join(','));
  customAgent.stop();

  agent.start();
  bot.emit('death');
  bot.emit('spawn');
  await sleep(30);
  check('start/stop bisa dipanggil ulang', bot.messages.length === 2, bot.messages.join(','));
  agent.stop();
  bot.emit('death');
  bot.emit('spawn');
  await sleep(30);
  check('setelah stop tidak ada /back lagi', bot.messages.length === 2, bot.messages.join(','));

  const retryBot = makeBot();
  const retryAgent = attachDeathBack(retryBot,
    configFrom({ survival: { backDelayMs: 5, backRetryCount: 2, backRetryIntervalMs: 250 } }), logger());
  retryAgent.start();
  retryBot.emit('death');
  retryBot.emit('spawn');
  await sleep(700);
  check('retry mengirim /back beberapa kali', retryBot.messages.join(',') === '/back,/back,/back',
    retryBot.messages.join(','));
  check('statistik menghitung semua pengiriman',
    retryAgent.stats().deaths === 1 && retryAgent.stats().backs === 3,
    JSON.stringify(retryAgent.stats()));
  retryAgent.stop();

  const failed = results.filter((r) => !r.ok);
  process.stdout.write(`\n[deathback] ${results.length - failed.length}/${results.length} passed\n`);
  process.exit(failed.length ? 1 : 0);
}

run().catch((err) => {
  check('test tidak reject', false, err.message);
  process.exit(1);
});
