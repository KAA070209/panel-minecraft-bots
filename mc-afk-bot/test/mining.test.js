'use strict';

const EventEmitter = require('events');
const assert = require('assert');
const { Vec3 } = require('vec3');

const {
  attachMining,
  findPickaxe,
  isPickaxe,
  pickaxeScore,
  isLavaBlock,
  isHazardBlock,
  isMineable,
  blocksAhead,
  hazardAhead,
  findSafeSpot,
  findMineTarget,
  planMiningStep,
  forwardVector
} = require('../lib/mining');
const { loadConfig } = require('../lib/config');
const { createController } = require('../lib/control');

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

function makeBot(items = [{ name: 'iron_pickaxe', slot: 10, count: 1 }]) {
  const bot = new EventEmitter();
  const world = new Map();
  bot.world = world;
  bot.entity = { id: 0, position: new Vec3(0.5, 64, 0.5), yaw: 0, pitch: 0, onGround: true };
  bot.heldItem = null;
  bot.inventory = { items: () => items };
  bot.entities = {};
  bot.digs = [];
  bot.looks = [];
  bot.looksAt = [];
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
  bot.lookAt = (position) => {
    bot.looksAt.push(position);
    return Promise.resolve();
  };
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
process.stdout.write('[mining] cari beliung di inventory\n');
{
  check('nama beliung dikenali', isPickaxe({ name: 'iron_pickaxe' }) === true);
  check('displayName dikenali', isPickaxe({ name: 'minecraft:diamond_pickaxe', displayName: 'Diamond Pickaxe' }) === true);
  check('alias beliung dikenali', isPickaxe({ name: 'beliung' }) === true);
  check('nama custom dari config dipakai', isPickaxe({ name: 'server_pick', displayName: 'Server Pick' }, ['server_pick']) === true);
  check('pedang bukan beliung', isPickaxe({ name: 'iron_sword' }) === false);
  check('cangkul bukan beliung', isPickaxe({ name: 'iron_hoe' }) === false);
  check('item tanpa nama ditolak', isPickaxe({}) === false);
  check('tier netherite tertinggi', pickaxeScore('netherite_pickaxe') > pickaxeScore('diamond_pickaxe'));
  check('tier batu di atas kayu', pickaxeScore('stone_pickaxe') > pickaxeScore('wooden_pickaxe'));
  check('item biasa skor minimum', pickaxeScore('dirt') === 1);

  const bot = makeBot([
    { name: 'dirt', slot: 0, count: 64 },
    { name: 'stone_pickaxe', slot: 3, count: 1 },
    { name: 'diamond_pickaxe', slot: 20, count: 1 }
  ]);
  const best = findPickaxe(bot);
  check('beliung tier tertinggi dipilih', Boolean(best) && best.name === 'diamond_pickaxe', best ? best.name : 'null');
  const tied = makeBot([
    { name: 'iron_pickaxe', slot: 2, count: 1 },
    { name: 'iron_pickaxe', slot: 12, count: 1 }
  ]);
  check('slot hotbar didahulukan', findPickaxe(tied).slot === 12);
  check('tanpa beliung = null', findPickaxe(makeBot([{ name: 'dirt', slot: 0 }])) === null);
  check('bot tanpa inventory aman', findPickaxe({}) === null);
}

process.stdout.write('\n');
process.stdout.write('[mining] blok yang boleh dan tidak boleh dipecah\n');
{
  check('lava terdeteksi', isLavaBlock('flowing_lava') === true && isLavaBlock('lava') === true);
  check('magma ikut dihindari', isLavaBlock('magma_block') === true);
  check('air bukan lava', isLavaBlock('water') === false);
  check('api termasuk bahaya', isHazardBlock('fire') === true);
  check('batu boleh dipecah', isMineable({ name: 'stone' }) === true);
  check('lava tidak dipecah', isMineable({ name: 'lava' }) === false);
  check('udara tidak dipecah', isMineable({ name: 'air' }) === false);
  check('bedrock tidak dipecah', isMineable({ name: 'bedrock' }) === false);
  check('portal tidak dipecah', isMineable({ name: 'nether_portal' }) === false);
  check('filter only dipakai', isMineable({ name: 'stone' }, { only: ['coal_ore'] }) === false);
  check('filter only cocok', isMineable({ name: 'coal_ore' }, { only: ['coal_ore'] }) === true);
  check('filter ignore dipakai', isMineable({ name: 'dirt' }, { ignore: ['dirt'] }) === false);
  check('blok tanpa nama ditolak', isMineable({}) === false);
}

process.stdout.write('\n');
process.stdout.write('[mining] deteksi depan + tempat aman\n');
{
  const bot = makeBot();
  groundRow(bot);
  const ahead = blocksAhead(bot, 0, { scanDistance: 1 });
  check('depan yaw=0 ada di z+1', Math.floor(ahead[0].position.z) === 1, String(ahead[0].position.z));
  check('kaki dan kepala ikut dicek', ahead.length >= 2);
  const side = blocksAhead(bot, Math.PI / 2, { scanDistance: 1 });
  check('depan yaw=90 derajat ada di x-1', Math.floor(side[0].position.x) === -1, String(side[0].position.x));
  check('depan aman -> null', hazardAhead(bot, 0, { scanDistance: 1 }) === null);

  put(bot, 0, 64, 1, 'lava', 'empty');
  const hazard = hazardAhead(bot, 0, { scanDistance: 1 });
  check('lava di depan terdeteksi', Boolean(hazard) && hazard.lava === true, hazard ? hazard.block.name : 'null');
  put(bot, 0, 64, 1, 'air', 'empty');
  put(bot, 0, 65, 1, 'magma_block');
  check('magma di depan terdeteksi', Boolean(hazardAhead(bot, 0, { scanDistance: 1 })));
  bot.world.clear();
  groundRow(bot);
  put(bot, 0, 64, 0, 'lava', 'empty');
  check('lava di kaki terdeteksi', Boolean(require('../lib/mining').hazardAtFeet(bot)));

  const safeBot = makeBot();
  groundRow(safeBot);
  put(safeBot, 0, 64, 1, 'lava', 'empty');
  put(safeBot, 0, 65, 1, 'lava', 'empty');
  const spot = findSafeSpot(safeBot, { radius: 5, hazard: { position: new Vec3(0, 64, 1) }, yaw: 0 });
  check('tempat aman ditemukan', Boolean(spot), spot ? String(spot.position) : 'null');
  check('tempat aman bukan lava', spot && !isLavaBlock(safeBot.blockAt(spot.position).name));
  check('tempat aman menjauh dari lava', spot && Math.hypot(spot.position.x - 0.5, spot.position.z - 1.5) >= 1.5);

  const trapped = makeBot();
  put(trapped, 0, 63, 0, 'stone');
  check('tanpa lantai aman -> null', findSafeSpot(trapped, { radius: 3 }) === null);
}

process.stdout.write('\n');
process.stdout.write('[mining] keputusan satu langkah\n');
{
  const bot = makeBot();
  groundRow(bot);
  put(bot, 0, 64, 1, 'stone');
  const dug = planMiningStep(bot, { scanDistance: 1, reach: 3.2 });
  check('blok di depan -> dig', dug.action === 'dig' && dug.target.block.name === 'stone', dug.action);

  const empty = makeBot();
  groundRow(empty);
  check('depan kosong -> walk', planMiningStep(empty, { scanDistance: 1 }).action === 'walk');

  const lava = makeBot();
  groundRow(lava);
  put(lava, 0, 64, 1, 'lava', 'empty');
  put(lava, 0, 65, 1, 'air', 'empty');
  const plan = planMiningStep(lava, { scanDistance: 1 });
  check('lava lebih prioritas dari dig', plan.action === 'evade' && plan.hazard.lava === true, plan.action);
  check('tidak menargetkan lava untuk dig', findMineTarget(lava, { scanDistance: 1 }) === null);

  const wall = makeBot();
  groundRow(wall);
  put(wall, 0, 64, 1, 'bedrock');
  check('blok kebal dilewati', planMiningStep(wall, { scanDistance: 1 }).action === 'walk');
}

process.stdout.write('\n');
process.stdout.write('[mining] config + perintah kontrol\n');
{
  const defaults = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json' });
  check('default menyala', defaults.mining.enabled === true);
  check('default beliung ikut shop.keep', defaults.shop.keep.includes('iron_pickaxe'));
  const off = loadConfig([], {
    MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json', MC_MINING: '0'
  });
  check('MC_MINING=0 mematikan', off.mining.enabled === false);
  check('beliung tidak masuk keep saat mati', !off.shop.keep.includes('iron_pickaxe'));
  const custom = loadConfig(['--no-mining'], {
    MC_NO_ENV_FILE: '1',
    MC_CONFIG: 'nonexistent-config.json',
    MC_CONFIG_JSON: JSON.stringify({ mining: { pickaxeNames: ['server_pick'], evadeRadius: 9 } })
  });
  check('argumen --no-mining menang', custom.mining.enabled === false);
  check('nama beliung custom terbaca', custom.mining.pickaxeNames[0] === 'server_pick');

  const controller = createController({ getTargets: () => [] });
  check('perintah mine ada di help', controller.help().some((line) => line.startsWith('mine ')));
}

async function controlTests() {
  process.stdout.write('\n');
  process.stdout.write('[mining] kontrol: status mine dari API\n');
  const bot = makeBot([{ name: 'iron_pickaxe', slot: 10, count: 1 }]);
  groundRow(bot);
  const mining = attachMining(bot, { mining: { enabled: false } }, quietLogger());
  const controller = createController({
    getTargets: () => [{ name: 'bot1', runner: { state: { bot, mining } } }]
  });
  const off = await controller.execute('mine bot1');
  check('status mine bisa dibaca', off.ok === true && /OFF/.test(off.results[0].lines[0]), JSON.stringify(off.results));
  const on = await controller.execute('mine bot1 on');
  check('mine on menyalakan', on.ok === true && mining.enabled === true);
  await controller.execute('mine bot1 off');
  check('mine off mematikan', mining.enabled === false);
  mining.stop();
}

async function agentTests() {
  process.stdout.write('\n');
  process.stdout.write('[mining] agent: cari beliung, jalan, pecah blok, hindar lava\n');
  const logs = [];
  const bot = makeBot([{ name: 'dirt', slot: 0, count: 64 }]);
  groundRow(bot);
  const idle = attachMining(bot, { mining: { enabled: true, loopMs: 50, noPickaxeRetryMs: 300 } }, captureLogger(logs));
  await wait(180);
  check('tanpa beliung tidak menggali', bot.digs.length === 0, String(bot.digs.length));
  check('tidak jalan sebelum ada beliung', bot.moves.filter(([state]) => state === 'forward').length === 0);
  check('alasan menunggu tercatat', /beliung/.test(idle.stats.lastError || ''), String(idle.stats.lastError));
  check('tidak mengunci fitur lain', idle.busy() === false);
  idle.stop();

  process.stdout.write('\n');
  process.stdout.write('[mining] agent: equip lalu mining\n');
  const pickaxe = { name: 'diamond_pickaxe', slot: 10, count: 1 };
  const mineBot = makeBot([{ name: 'dirt', slot: 0, count: 64 }, pickaxe]);
  groundRow(mineBot);
  put(mineBot, 0, 64, 1, 'stone');
  const miningLogs = [];
  const agent = attachMining(mineBot, {
    mining: { enabled: true, loopMs: 40, stepMs: 60, equipRetryMs: 150, noPickaxeRetryMs: 100 }
  }, captureLogger(miningLogs));
  try {
    await wait(250);
    check('beliung di inventory dipegang', mineBot.heldItem === pickaxe, mineBot.heldItem && mineBot.heldItem.name);
    check('blok depan dipecah', mineBot.digs.includes('stone'), JSON.stringify(mineBot.digs));
    check('statistik blok bertambah', agent.stats.blocks >= 1, String(agent.stats.blocks));
    check('blok hilang dari dunia', mineBot.blockAt(new Vec3(0, 64, 1)).name === 'air');
    check('status melaporkan beliung', agent.status().pickaxe === 'diamond_pickaxe', String(agent.status().pickaxe));
    check('log mining ditulis', miningLogs.some(([, text]) => /mining stone/.test(text)));
  } finally {
    agent.stop();
  }
  const digsAtStop = mineBot.digs.length;
  await wait(100);
  check('loop berhenti setelah stop', mineBot.digs.length === digsAtStop);

  process.stdout.write('\n');
  process.stdout.write('[mining] agent: lava di depan -> hindar lalu lanjut mining\n');
  const evadeBot = makeBot([pickaxe]);
  groundRow(evadeBot);
  put(evadeBot, 0, 64, 1, 'lava', 'empty');
  put(evadeBot, 0, 65, 1, 'air', 'empty');
  evadeBot.autoMove = true;
  const evadeLogs = [];
  const evadeAgent = attachMining(evadeBot, {
    mining: { enabled: true, loopMs: 40, stepMs: 60, evadeStepMs: 40, equipRetryMs: 150, evadeRadius: 5 }
  }, captureLogger(evadeLogs));
  try {
    await wait(1200);
    check('lava tidak pernah digali', !evadeBot.digs.includes('lava'), JSON.stringify(evadeBot.digs));
    check('penghindaran tercatat', evadeAgent.stats.evasions >= 1, String(evadeAgent.stats.evasions));
    check('peringatan lava ditulis', evadeLogs.some(([, text]) => /lava.*menghindar/.test(text)), JSON.stringify(evadeLogs.filter(([, t]) => /lava/.test(t))));
    check('bot menjauh dari lava', evadeBot.entity.position.z < 0.5 || Math.abs(evadeBot.entity.position.x - 0.5) > 0.5, String(evadeBot.entity.position));
    check('lanjut mining setelah aman', evadeLogs.some(([, text]) => /kembali mining/.test(text)));
  } finally {
    evadeAgent.stop();
  }
}

async function hookTests() {
  process.stdout.write('\n');
  process.stdout.write('[mining] fitur lain mengalah saat mining aktif\n');
  const bot = makeBot([{ name: 'iron_pickaxe', slot: 10, count: 1 }]);
  groundRow(bot);
  put(bot, 0, 64, 1, 'coal_ore');
  let farmBusy = true;
  const agent = attachMining(bot, {
    mining: { enabled: true, loopMs: 40, stepMs: 60, equipRetryMs: 150 }
  }, quietLogger(), { farmBusy: () => farmBusy });
  try {
    await wait(180);
    check('panen berjalan menahan mining', bot.digs.length === 0, JSON.stringify(bot.digs));
    farmBusy = false;
    await wait(180);
    check('mining lanjut setelah panen selesai', bot.digs.includes('coal_ore'), JSON.stringify(bot.digs));
  } finally {
    agent.stop();
  }
}

(async () => {
  await agentTests();
  await hookTests();
  await controlTests();
  process.stdout.write(`\n${checks} pemeriksaan mining lolos\n`);
})().catch((err) => {
  process.stderr.write(`\nFAIL  ${err.message}\n`);
  process.exitCode = 1;
});
