'use strict';

const EventEmitter = require('events');
const { loadConfig } = require('../lib/config');
const { attachServerRejoin, readSettings } = require('../lib/rejoin');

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

const KICK_MESSAGE = 'You were kicked from Survival: You are sending too many packets, :(';

async function run() {
  process.stdout.write('\n[rejoin] auto /survival setelah dikick ke hub\n');

  const defaults = configFrom();
  check('default aktif dengan perintah /survival',
    defaults.survival.rejoinOnKick === true
      && defaults.survival.rejoinCommand === '/survival'
      && defaults.survival.rejoinPattern === 'kicked from survival',
    JSON.stringify(readSettings(defaults)));
  check('MC_REJOIN_ON_KICK=0 mematikan fitur',
    configFrom({}, { MC_REJOIN_ON_KICK: '0' }).survival.rejoinOnKick === false);
  check('MC_REJOIN_COMMAND mengganti perintah',
    configFrom({}, { MC_REJOIN_COMMAND: '/spawn' }).survival.rejoinCommand === '/spawn');

  const bot = makeBot();
  const agent = attachServerRejoin(bot,
    configFrom({ survival: { rejoinDelayMs: 5, rejoinCooldownMs: 500 } }), logger());
  agent.start();
  bot.emit('messagestr', 'Welcome to the hub!');
  await sleep(20);
  check('pesan biasa tidak memicu rejoin', bot.messages.length === 0, bot.messages.join(','));

  bot.emit('messagestr', KICK_MESSAGE);
  await sleep(20);
  check('/survival dikirim setelah pesan kick', bot.messages.join(',') === '/survival',
    bot.messages.join(','));
  check('statistik rejoin tercatat', agent.stats().rejoins === 1, JSON.stringify(agent.stats()));

  bot.emit('messagestr', KICK_MESSAGE);
  await sleep(20);
  check('cooldown mencegah spam /survival', bot.messages.length === 1, bot.messages.join(','));
  agent.stop();

  const disabledBot = makeBot();
  const disabledAgent = attachServerRejoin(disabledBot,
    configFrom({ survival: { rejoinOnKick: false, rejoinDelayMs: 5 } }), logger());
  disabledAgent.start();
  disabledBot.emit('messagestr', KICK_MESSAGE);
  await sleep(20);
  check('rejoinOnKick=false tidak mengirim apa pun', disabledBot.messages.length === 0,
    disabledBot.messages.join(','));

  const customBot = makeBot();
  const customAgent = attachServerRejoin(customBot,
    configFrom({ survival: { rejoinCommand: '/pvp', rejoinPattern: 'kicked from pvp', rejoinDelayMs: 5 } }),
    logger());
  customAgent.start();
  customBot.emit('messagestr', 'You were kicked from PvP: afk');
  await sleep(20);
  check('perintah & pola bisa diganti lewat config', customBot.messages.join(',') === '/pvp',
    customBot.messages.join(','));
  customAgent.stop();

  // Tunggu cooldown habis sebelum menguji start/stop ulang.
  await sleep(550);
  agent.start();
  bot.emit('messagestr', KICK_MESSAGE);
  await sleep(30);
  check('start/stop bisa dipanggil ulang', bot.messages.length === 2, bot.messages.join(','));
  agent.stop();
  bot.emit('messagestr', KICK_MESSAGE);
  await sleep(20);
  check('setelah stop tidak ada /survival lagi', bot.messages.length === 2, bot.messages.join(','));

  const failed = results.filter((r) => !r.ok);
  process.stdout.write(`\n[rejoin] ${results.length - failed.length}/${results.length} passed\n`);
  process.exit(failed.length ? 1 : 0);
}

run().catch((err) => {
  check('test tidak reject', false, err.message);
  process.exit(1);
});
