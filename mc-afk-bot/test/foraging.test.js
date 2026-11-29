'use strict';

const EventEmitter = require('events');
const assert = require('assert');
const { Vec3 } = require('vec3');

const {
  attachForaging,
  findAxe,
  isAxe,
  axeScore,
  isLog,
  findLogTarget,
  planForagingStep,
  LOG_BLOCKS
} = require('../lib/foraging');
const { forwardVector } = require('../lib/mining');
const { loadConfig } = require('../lib/config');
const { createController } = require('../lib/control');
const { resolveFeatureConfig } = require('../lib/runner');

let checks = 0;
function check(label, condition, extra) {
  checks += 1;
  assert.ok(condition, `${label}${extra ? ` (${extra})` : ''}`);
}

function quietLogger() {
  return { debug() {}, info() {}, warn() {}, success() {}, error() {} };
}

function captureLogger(sink) {
  return {
    debug: (message) => sink.push(['debug', message]),
    info: (message) => sink.push(['info', message]),
    warn: (message) => sink.push(['warn', message]),
    success: (message) => sink.push(['success', message]),
    error: (message) => sink.push(['error', message])
  };
}

function key(position) {
  return `${Math.floor(position.x)},${Math.floor(position.y)},${Math.floor(position.z)}`;
}

function makeBot(items = [{ name: 'iron_axe', slot: 10, count: 1 }]) {
  const bot = new EventEmitter();
  const world = new Map();
  bot.world = world;
  bot.entity = { id: 0, position: new Vec3(0.5, 64, 0.5), yaw: 0, pitch: 0, onGround: true };
  bot.heldItem = null;
  bot.inventory = { items: () => items };
  bot.entities = {};
  bot.digs = [];
  bot.looks = [];
  bot.moves = [];
  bot.forward = false;
  bot.blockAt = (position) => {
    const found = world.get(key(position));
    if (!found) return { name: 'air', boundingBox: 'empty', position: new Vec3(Math.floor(position.x), Math.floor(position.y), Math.floor(position.z)) };
    return { ...found, position: new Vec3(Math.floor(position.x), Math.floor(position.y), Math.floor(position.z)) };
  };
  bot.look = (yaw, pitch) => {
    bot.looks.push(yaw);
    bot.entity.yaw = yaw;
    bot.entity.pitch = pitch;
    return Promise.resolve();
  };
  bot.lookAt = () => Promise.resolve();
  bot.equip = (item) => {
    bot.heldItem = item;
    return Promise.resolve();
  };
  bot.dig = (block) => {
    bot.digs.push(block.name);
    world.delete(key(block.position));
    return Promise.resolve();
  };
  bot.setControlState = (state, value) => {
    bot.moves.push([state, value]);
    if (state !== 'forward') return;
    bot.forward = value === true;
    if (bot.forward && bot.autoMove) {
      const step = forwardVector(bot.entity.yaw, 1);
      bot.entity.position.x += step.x;
      bot.entity.position.z += step.z;
    }
  };
  bot.clearControlStates = () => {
    bot.forward = false;
    bot.moves.push(['clear', false]);
  };
  return bot;
}

function put(bot, x, y, z, name, boundingBox = 'block') {
  bot.world.set(`${x},${y},${z}`, { name, boundingBox });
}

function groundRow(bot, from = -8, to = 8, zFrom = -8, zTo = 8) {
  for (let x = from; x <= to; x += 1) {
    for (let z = zFrom; z <= zTo; z += 1) put(bot, x, 63, z, 'stone');
  }
}

const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

process.stdout.write('\n');
process.stdout.write('[foraging] cari kapak di inventory\n');
{
  check('nama kapak dikenali', isAxe({ name: 'iron_axe' }) === true);
  check('displayName dikenali', isAxe({ name: 'minecraft:diamond_axe', displayName: 'Diamond Axe' }) === true);
  check('alias kapak lokal dikenali', isAxe({ name: 'kapak' }) === true);
  check('nama custom dari config dipakai', isAxe({ name: 'server_axe_custom', displayName: 'Custom' }, ['server_axe_custom']) === true);
  check('pickaxe bukan kapak', isAxe({ name: 'iron_pickaxe' }) === false);
  check('pedang bukan kapak', isAxe({ name: 'iron_sword' }) === false);
  check('item tanpa nama ditolak', isAxe({}) === false);
  check('tier netherite tertinggi', axeScore('netherite_axe') > axeScore('diamond_axe'));
  check('tier batu di atas kayu', axeScore('stone_axe') > axeScore('wooden_axe'));

  const bot = makeBot([
    { name: 'dirt', slot: 0, count: 64 },
    { name: 'stone_axe', slot: 3, count: 1 },
    { name: 'diamond_axe', slot: 20, count: 1 }
  ]);
  const best = findAxe(bot);
  check('kapak tier tertinggi dipilih', Boolean(best) && best.name === 'diamond_axe', best ? best.name : 'null');
  const tied = makeBot([
    { name: 'iron_axe', slot: 2, count: 1 },
    { name: 'iron_axe', slot: 12, count: 1 }
  ]);
  check('slot hotbar didahulukan', findAxe(tied).slot === 12);
  check('tanpa kapak = null', findAxe(makeBot([{ name: 'dirt', slot: 0 }])) === null);
  check('pickaxe tidak ikut terpilih', findAxe(makeBot([{ name: 'diamond_pickaxe', slot: 10 }])) === null);
  check('bot tanpa inventory aman', findAxe({}) === null);
}

process.stdout.write('\n');
process.stdout.write('[foraging] hanya batang kayu yang ditebang\n');
{
  check('oak log dikenali', isLog({ name: 'oak_log' }) === true);
  check('semua log vanilla masuk daftar', ['spruce_log', 'birch_log', 'jungle_log', 'acacia_log', 'dark_oak_log', 'mangrove_log', 'cherry_log', 'pale_oak_log'].every((name) => LOG_BLOCKS.has(name) && isLog(name)));
  check('stripped log ikut dikenali', isLog('stripped_oak_log') === true);
  check('stem nether ikut dikenali', isLog('crimson_stem') === true && isLog('warped_stem') === true);
  check('daun bukan kayu', isLog('oak_leaves') === false);
  check('papan bukan kayu', isLog('oak_planks') === false);
  check('sapling bukan kayu', isLog('oak_sapling') === false);
  check('blok biasa bukan kayu', isLog('stone') === false);
  check('nama tambahan dipakai', isLog('server_log', { logs: ['server_log'] }) === true);
  check('ignore menang', isLog('oak_log', { ignore: ['oak_log'] }) === false);
}

process.stdout.write('\n');
process.stdout.write('[foraging] keputusan satu langkah\n');
{
  const bot = makeBot();
  groundRow(bot);
  put(bot, 0, 64, 1, 'oak_log');
  const dug = planForagingStep(bot, { scanDistance: 1, reach: 3.2 });
  check('log di depan -> chop', dug.action === 'chop' && dug.target.block.name === 'oak_log', dug.action);
  check('findLogTarget menemukan log', Boolean(findLogTarget(bot, { scanDistance: 1 })));

  const empty = makeBot();
  groundRow(empty);
  check('depan kosong -> walk', planForagingStep(empty, { scanDistance: 1 }).action === 'walk');

  const stone = makeBot();
  groundRow(stone);
  put(stone, 0, 64, 1, 'stone');
  check('batu tidak ditebang', planForagingStep(stone, { scanDistance: 1 }).action === 'walk');

  const leaves = makeBot();
  groundRow(leaves);
  put(leaves, 0, 64, 1, 'oak_leaves');
  check('daun tidak ditebang', planForagingStep(leaves, { scanDistance: 1 }).action === 'walk');

  const lava = makeBot();
  groundRow(lava);
  put(lava, 0, 64, 1, 'lava', 'empty');
  put(lava, 0, 65, 1, 'oak_log');
  const plan = planForagingStep(lava, { scanDistance: 1 });
  check('lava lebih prioritas dari chop', plan.action === 'evade' && plan.hazard.lava === true, plan.action);
}

process.stdout.write('\n');
process.stdout.write('[foraging] config + boot stopall\n');
{
  const defaults = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json' });
  check('startup stopall aktif saat boot', defaults.startup.stopAll === true);
  check('foraging default menyala', defaults.foraging.enabled === true);
  check('kapak ikut shop.keep', defaults.shop.keep.includes('iron_axe'));
  const off = loadConfig([], {
    MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json', MC_FORAGING: '0'
  });
  check('MC_FORAGING=0 mematikan', off.foraging.enabled === false);
  check('kapak tidak masuk keep saat mati', !off.shop.keep.includes('iron_axe'));
  const custom = loadConfig(['--no-foraging', '--no-stopall'], {
    MC_NO_ENV_FILE: '1',
    MC_CONFIG_JSON: JSON.stringify({ foraging: { axeNames: ['server_axe_custom'] } })
  });
  check('argumen --no-foraging menang', custom.foraging.enabled === false);
  check('argumen --no-stopall menang', custom.startup.stopAll === false);
  check('nama kapak custom terbaca', custom.foraging.axeNames[0] === 'server_axe_custom');

  const config = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json' });
  const boot = resolveFeatureConfig(config, { featuresStopped: true, savedFeatureEnabled: null });
  check('boot stopall mematikan semua fitur', Object.keys(boot).filter((key) => ['combat', 'archery', 'shop', 'fishing', 'farm', 'mining', 'foraging'].includes(key)).every((key) => boot[key].enabled === false));
  const resumed = resolveFeatureConfig(config, {
    featuresStopped: true,
    savedFeatureEnabled: { combat: false, archery: false, shop: false, fishing: false, farm: false, mining: false, foraging: true }
  });
  check('status reconnect dipakai kembali', resumed.foraging.enabled === true && resumed.mining.enabled === false);

  const controller = createController({ getTargets: () => [] });
  check('perintah forage ada di help', controller.help().some((line) => line.startsWith('forage ')));
}

async function controlTests() {
  process.stdout.write('\n');
  process.stdout.write('[foraging] kontrol: status forage dari API\n');
  const bot = makeBot([{ name: 'iron_axe', slot: 10, count: 1 }]);
  groundRow(bot);
  const foraging = attachForaging(bot, { foraging: { enabled: false } }, quietLogger());
  const controller = createController({
    getTargets: () => [{ name: 'bot1', runner: { state: { bot, foraging } } }]
  });
  const off = await controller.execute('forage bot1');
  check('status forage bisa dibaca', off.ok === true && /OFF/.test(off.results[0].lines[0]), JSON.stringify(off.results));
  const on = await controller.execute('forage bot1 on');
  check('forage on menyalakan', on.ok === true && foraging.enabled === true);
  await controller.execute('stop bot1');
  check('stopall mematikan foraging', foraging.enabled === false);
  foraging.stop();
}

async function agentTests() {
  process.stdout.write('\n');
  process.stdout.write('[foraging] agent: cari kapak dulu, baru jalan dan menebang\n');
  const logs = [];
  const idleBot = makeBot([{ name: 'dirt', slot: 0, count: 64 }]);
  groundRow(idleBot);
  const idle = attachForaging(idleBot, { foraging: { enabled: true, loopMs: 50, noAxeRetryMs: 300 } }, captureLogger(logs));
  await wait(180);
  check('tanpa kapak tidak menebang', idleBot.digs.length === 0, String(idleBot.digs.length));
  check('tidak jalan sebelum ada kapak', idleBot.moves.filter(([state]) => state === 'forward').length === 0);
  check('alasan menunggu tercatat', /kapak/.test(idle.stats.lastError || ''), String(idle.stats.lastError));
  check('tidak mengunci fitur lain', idle.busy() === false);
  idle.stop();

  process.stdout.write('\n');
  process.stdout.write('[foraging] agent: equip lalu tebang log\n');
  const axe = { name: 'diamond_axe', slot: 10, count: 1 };
  const chopBot = makeBot([{ name: 'dirt', slot: 0, count: 64 }, axe]);
  groundRow(chopBot);
  put(chopBot, 0, 64, 1, 'oak_log');
  put(chopBot, 0, 64, 2, 'stone');
  const chopLogs = [];
  const agent = attachForaging(chopBot, {
    foraging: { enabled: true, loopMs: 40, stepMs: 60, equipRetryMs: 150, noAxeRetryMs: 100 }
  }, captureLogger(chopLogs));
  try {
    await wait(250);
    check('kapak di inventory dipegang', chopBot.heldItem === axe, chopBot.heldItem && chopBot.heldItem.name);
    check('log depan ditebang', chopBot.digs.includes('oak_log'), JSON.stringify(chopBot.digs));
    check('batu tidak ikut dipotong', !chopBot.digs.includes('stone'), JSON.stringify(chopBot.digs));
    check('statistik kayu bertambah', agent.stats.logs >= 1, String(agent.stats.logs));
    check('log hutan hilang dari dunia', chopBot.blockAt(new Vec3(0, 64, 1)).name === 'air');
    check('status melaporkan kapak', agent.status().axe === 'diamond_axe', String(agent.status().axe));
    check('log foraging ditulis', chopLogs.some(([, text]) => /foraging menebang oak_log/.test(text)));
  } finally {
    agent.stop();
  }
  const digsAtStop = chopBot.digs.length;
  await wait(100);
  check('loop berhenti setelah stop', chopBot.digs.length === digsAtStop);

  process.stdout.write('\n');
  process.stdout.write('[foraging] agent: jalan mencari kayu\n');
  const walkBot = makeBot([axe]);
  groundRow(walkBot);
  walkBot.autoMove = true;
  const walker = attachForaging(walkBot, {
    foraging: { enabled: true, loopMs: 40, stepMs: 60, equipRetryMs: 150 }
  }, quietLogger());
  try {
    await wait(300);
    check('bot berjalan saat tidak ada log', walker.stats.walks >= 1, String(walker.stats.walks));
    check('posisi bergerak maju', walkBot.entity.position.z > 0.5, String(walkBot.entity.position));
  } finally {
    walker.stop();
  }
}

async function hookTests() {
  process.stdout.write('\n');
  process.stdout.write('[foraging] fitur lain mengalah saat foraging aktif\n');
  const bot = makeBot([{ name: 'iron_axe', slot: 10, count: 1 }]);
  groundRow(bot);
  put(bot, 0, 64, 1, 'oak_log');
  let miningBusy = true;
  const agent = attachForaging(bot, {
    foraging: { enabled: true, loopMs: 40, stepMs: 60, equipRetryMs: 150 }
  }, quietLogger(), { miningBusy: () => miningBusy });
  try {
    await wait(180);
    check('mining berjalan menahan foraging', bot.digs.length === 0, JSON.stringify(bot.digs));
    miningBusy = false;
    await wait(180);
    check('foraging lanjut setelah mining selesai', bot.digs.includes('oak_log'), JSON.stringify(bot.digs));
  } finally {
    agent.stop();
  }
}

(async () => {
  await agentTests();
  await hookTests();
  await controlTests();
  process.stdout.write(`\n${checks} pemeriksaan foraging lolos\n`);
})().catch((err) => {
  process.stderr.write(`\nFAIL  ${err.message}\n`);
  process.exitCode = 1;
});
