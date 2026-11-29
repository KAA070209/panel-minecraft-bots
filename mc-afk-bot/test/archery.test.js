'use strict';

const EventEmitter = require('events');
const assert = require('assert');
const path = require('path');
const { Vec3 } = require('vec3');

const {
  attachArchery,
  isBow,
  isArrow,
  findBow,
  findArrows,
  aimPoint,
  chargeMs,
  shotDelayMs
} = require('../lib/archery');
const { attachCombat } = require('../lib/combat');
const { loadConfig } = require('../lib/config');

let checks = 0;
function check(label, condition, extra) {
  checks += 1;
  assert.ok(condition, `${label}${extra ? ` (${extra})` : ''}`);
}

function quietLogger() {
  return { debug() {}, info() {}, warn() {}, success() {} };
}

function captureLogger(sink) {
  return {
    debug: (message) => sink.push(['debug', message]),
    info: (message) => sink.push(['info', message]),
    warn: (message) => sink.push(['warn', message]),
    success: (message) => sink.push(['success', message])
  };
}

function makeBot(items = [{ name: 'bow', slot: 40, count: 1 }, { name: 'arrow', slot: 41, count: 16 }]) {
  const bot = new EventEmitter();
  bot.username = 'archer01';
  bot.entity = { id: 0, position: new Vec3(0.5, 64, 0.5), height: 1.8, eyeHeight: 1.62, yaw: 0, pitch: 0 };
  bot.health = 20;
  bot.entities = {};
  bot.inventory = { items: () => items, hotbarStart: 36 };
  bot.heldItem = null;
  bot.actions = [];
  bot.equipped = [];
  bot.looks = [];
  bot.moves = [];
  bot.lookAt = (point, force) => {
    bot.looks.push({ point, force });
    return Promise.resolve();
  };
  bot.look = () => Promise.resolve();
  bot.equip = (item) => {
    bot.equipped.push(item.name);
    bot.heldItem = item;
    return Promise.resolve();
  };
  bot.activateItem = () => { bot.actions.push('activate'); };
  bot.deactivateItem = () => { bot.actions.push('deactivate'); };
  bot.setControlState = (state, value) => { if (value) bot.moves.push(state); };
  bot.stop = (state) => {
    const index = bot.moves.indexOf(state);
    if (index !== -1) bot.moves.splice(index, 1);
  };
  bot.clearControlStates = () => { bot.moves.length = 0; };
  return bot;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

function archeryConfig(extra = {}) {
  return {
    archery: {
      enabled: true,
      range: 16,
      chargeMs: 100,
      shotDelayMs: 100,
      loopMs: 100000,
      equipRetryMs: 200,
      whitelist: [],
      ignore: [],
      ...extra
    }
  };
}

function zombie(id = 7, distance = 5) {
  return {
    id,
    name: 'zombie',
    height: 1.8,
    position: new Vec3(0.5, 64, 0.5 + distance),
    health: 20
  };
}

async function main() {
  process.stdout.write('\n[archery] cari bow dan panah di inventory\n');
  {
    check('bow dikenali', isBow({ name: 'bow' }) === true);
    check('minecraft:bow dikenali', isBow({ name: 'minecraft:bow' }) === true);
    check('displayName bow dikenali', isBow({ name: 'custom_item', displayName: 'Arcane Bow' }) === true);
    check('nama kustom dipakai', isBow({ name: 'server_bow' }, ['server_bow']) === true);
    check('crossbow bukan bow biasa', isBow({ name: 'crossbow' }) === false);
    check('item biasa bukan bow', isBow({ name: 'stone_sword' }) === false);
    check('tanpa nama ditolak', isBow({}) === false);

    check('panah dikenali', isArrow({ name: 'arrow', count: 1 }) === true);
    check('tipped arrow dikenali', isArrow({ name: 'tipped_arrow', count: 1 }) === true);
    check('nama panah kustom dipakai', isArrow({ name: 'server_arrow', count: 1 }, ['server_arrow']) === true);
    check('bukan panah', isArrow({ name: 'stone', count: 1 }) === false);

    const bot = makeBot([
      { name: 'bow', slot: 5, count: 1 },
      { name: 'bow', slot: 40, count: 1 }
    ]);
    const found = findBow(bot);
    check('bow di hotbar diprioritaskan', Boolean(found) && found.slot === 40, found ? String(found.slot) : 'null');
    check('tanpa bow = null', findBow(makeBot([])) === null);
    check('bot tanpa inventory aman', findBow({}) === null);

    const arrows = findArrows(makeBot([
      { name: 'arrow', slot: 41, count: 5 },
      { name: 'arrow', slot: 42, count: 16 },
      { name: 'arrow', slot: 43, count: 0 }
    ]));
    check('tumpukan panah terbesar dipilih', arrows.count === 16 && arrows.item.slot === 42, JSON.stringify(arrows));
    check('tanpa panah = 0', findArrows(makeBot([])).count === 0);
  }

  process.stdout.write('\n[archery] bidikan dan jeda\n');
  {
    const bot = makeBot();
    const target = zombie(7, 5);
    const near = aimPoint(bot, target, { aimHeight: 1.15 });
    const farTarget = zombie(8, 20);
    const far = aimPoint(bot, farTarget, { aimHeight: 1.15 });
    check('bidikan dekat di badan mob', Math.abs(near.y - (target.position.y + 1.15)) < 0.2, String(near.y));
    check('bidikan jauh diangkat untuk jatuh panah', far.y > near.y + 0.3, `${near.y} -> ${far.y}`);
    check('koreksi jatuh bisa dimatikan', aimPoint(bot, target, { dropCompensation: false }).y === near.y - (near.y - (target.position.y + 1.15)));
    check('bidikan dijepit di hitbox', aimPoint(bot, target, { aimHeight: 99 }).y < target.position.y + target.height);
    check('tanpa target aman', aimPoint(bot, null) === null);
    check('charge dibatasi', chargeMs({ chargeMs: 1 }) >= 100 && chargeMs({ chargeMs: 99999 }) <= 5000);
    check('jeda tembakan dibatasi', shotDelayMs({ shotDelayMs: 1 }) >= 100 && shotDelayMs({ shotDelayMs: 99999 }) <= 10000);
  }

  process.stdout.write('\n[archery] agent menembak mob\n');
  {
    const bot = makeBot();
    const target = zombie();
    bot.entities = { [target.id]: target };
    const archery = attachArchery(bot, archeryConfig(), quietLogger());
    archery.start();
    check('archery aktif', archery.enabled === true && archery.active === true);
    await flush();
    check('bow dipegang otomatis', bot.heldItem && bot.heldItem.name === 'bow', String(bot.heldItem && bot.heldItem.name));

    archery.tick();
    check('bow ditarik', bot.actions.includes('activate'), JSON.stringify(bot.actions));
    check('kepala menghadap target', bot.looks.length > 0 && bot.looks[bot.looks.length - 1].point.z > bot.entity.position.z, JSON.stringify(bot.looks));
    check('bot berhenti jalan', bot.moves.length === 0, JSON.stringify(bot.moves));
    check('status charge', archery.status().action === 'charge', archery.status().action);

    await wait(110);
    archery.tick();
    bot.emit('physicsTick');
    await flush();
    check('panah dilepas setelah rotasi tick', bot.actions.includes('deactivate'), JSON.stringify(bot.actions));
    check('satu tembakan tercatat', archery.stats.shots === 1, String(archery.stats.shots));
    check('waktu tembakan tercatat', archery.stats.lastShotAt > 0);
    check('nama target tercatat', archery.stats.lastTarget === 'zombie', String(archery.stats.lastTarget));

    archery.tick();
    check('jeda menahan tembakan berikutnya', archery.stats.shots === 1 && !bot.actions.filter((a) => a === 'activate')[1], JSON.stringify(bot.actions));
    await wait(110);
    archery.tick();
    check('tembakan berikutnya jalan setelah jeda', bot.actions.filter((a) => a === 'activate').length === 2, JSON.stringify(bot.actions));

    bot.emit('entityDead', target);
    check('knock dihitung', archery.stats.kills === 1, String(archery.stats.kills));
    archery.stop();
    check('stop mematikan fitur', archery.enabled === false && archery.busy === false);
  }

  process.stdout.write('\n[archery] panah dan equip\n');
  {
    const messages = [];
    const bot = makeBot([{ name: 'bow', slot: 40, count: 1 }]);
    bot.entities = { 7: zombie() };
    const archery = attachArchery(bot, archeryConfig(), captureLogger(messages));
    archery.start();
    archery.tick();
    check('tanpa panah tidak menembak', !bot.actions.includes('activate'), JSON.stringify(bot.actions));
    check('status no-arrow', archery.status().action === 'no-arrow', archery.status().action);
    check('peringatan panah ditulis', messages.some(([level, text]) => level === 'warn' && /panah tidak ada/.test(text)), JSON.stringify(messages));
    archery.stop();

    const custom = makeBot([
      { name: 'bow', slot: 40, count: 1 },
      { name: 'server_arrow', slot: 41, count: 3 }
    ]);
    custom.entities = { 7: zombie() };
    const customAgent = attachArchery(custom, archeryConfig({ arrowNames: ['server_arrow'] }), quietLogger());
    customAgent.start();
    customAgent.tick();
    check('nama panah kustom diterima', custom.actions.includes('activate'), JSON.stringify(custom.actions));
    check('jumlah panah kustom terbaca', customAgent.stats.arrows === 3, String(customAgent.stats.arrows));
    customAgent.stop();

    const noArrowBot = makeBot([{ name: 'bow', slot: 40, count: 1 }]);
    noArrowBot.entities = { 7: zombie() };
    const noArrowAgent = attachArchery(noArrowBot, archeryConfig({ requireArrows: false }), quietLogger());
    noArrowAgent.start();
    noArrowAgent.tick();
    check('requireArrows=false tetap menembak', noArrowBot.actions.includes('activate'), JSON.stringify(noArrowBot.actions));
    noArrowAgent.stop();

    const empty = makeBot([]);
    const emptyAgent = attachArchery(empty, archeryConfig(), quietLogger());
    emptyAgent.start();
    emptyAgent.tick();
    check('tanpa bow tidak aktif', emptyAgent.active === false && !empty.actions.includes('activate'));
    emptyAgent.stop();
  }

  process.stdout.write('\n[archery] kerja sama dengan fitur lain\n');
  {
    let yielding = true;
    const bot = makeBot();
    bot.entities = { 7: zombie() };
    bot.attack = (entity) => { bot.hits = (bot.hits || []).concat(entity.id); };
    const archery = attachArchery(bot, archeryConfig(), quietLogger(), { yieldBusy: () => yielding });
    archery.start();
    archery.tick();
    check('fitur lain menunda archery', !bot.actions.includes('activate') && archery.status().action === 'yield', archery.status().action);

    const combat = attachCombat(bot, {
      combat: {
        enabled: false, range: 16, attackRange: 3, intervalMs: 100000,
        attackCooldownMs: 0, retreatBelowHealth: 0
      }
    }, quietLogger(), { yieldBusy: () => yielding });
    combat.start(true);
    combat.tick();
    check('melee tidak menyerang saat bow aktif', !bot.hits || bot.hits.length === 0, JSON.stringify(bot.hits));
    check('combat tidak dilaporkan fighting', combat.fighting === false);
    yielding = false;
    archery.stop();
    combat.stop();

    const behaviorBot = makeBot();
    behaviorBot.singleUse = true;
    const { attachBehaviors } = require('../lib/behaviors');
    const cfg = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: path.join(__dirname, 'missing-config.json') });
    const behavior = attachBehaviors(behaviorBot, cfg, quietLogger(), { archeryBusy: () => true });
    behavior.idleAction();
    check('anti-AFK tidak memutar kepala saat bidik', behaviorBot.looks.length === 0, JSON.stringify(behaviorBot.looks));
    behavior.stop();
  }

  process.stdout.write('\n[archery] konfigurasi\n');
  {
    const cfg = loadConfig([], {
      MC_NO_ENV_FILE: '1',
      MC_CONFIG: path.join(__dirname, 'missing-config.json'),
      MC_CONFIG_JSON: JSON.stringify({
        archery: { enabled: false, range: 999, chargeMs: 1, shotDelayMs: 99999, bowNames: 'bow', dropCompensation: false }
      })
    });
    check('archery ada di default', cfg.archery && cfg.archery.enabled === false);
    check('range dijepit', cfg.archery.range === 64, String(cfg.archery.range));
    check('charge dijepit', cfg.archery.chargeMs === 100, String(cfg.archery.chargeMs));
    check('jeda dijepit', cfg.archery.shotDelayMs === 10000, String(cfg.archery.shotDelayMs));
    check('nama bow bukan array dibersihkan', Array.isArray(cfg.archery.bowNames) && cfg.archery.bowNames.length === 0);
    check('koreksi jatuh bisa dimatikan', cfg.archery.dropCompensation === false);

    const withBow = loadConfig([], {
      MC_NO_ENV_FILE: '1',
      MC_CONFIG: path.join(__dirname, 'missing-config.json'),
      MC_CONFIG_JSON: JSON.stringify({ archery: { enabled: true } })
    });
    check('bow masuk shop.keep saat aktif', withBow.shop.keep.includes('bow'), JSON.stringify(withBow.shop.keep));
    check('panah masuk shop.keep saat aktif', withBow.shop.keep.includes('arrow'), JSON.stringify(withBow.shop.keep));

    const off = loadConfig(['--no-archery'], { MC_NO_ENV_FILE: '1', MC_CONFIG: path.join(__dirname, 'missing-config.json') });
    check('flag --no-archery dipahami', off.archery.enabled === false);
    const on = loadConfig([], {
      MC_NO_ENV_FILE: '1',
      MC_CONFIG: path.join(__dirname, 'missing-config.json'),
      MC_ARCHERY: '1'
    });
    check('env MC_ARCHERY menyalakan', on.archery.enabled === true);
  }

  process.stdout.write(`\narchery: ${checks} test lolos\n`);
}

main().catch((err) => {
  process.stderr.write(`\narchery: GAGAL - ${err.stack || err.message}\n`);
  process.exitCode = 1;
});
