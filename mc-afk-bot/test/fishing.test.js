'use strict';

const EventEmitter = require('events');
const assert = require('assert');
const { Vec3 } = require('vec3');

const {
  attachFishing,
  findFishingRod,
  isFishingRod,
  findBobber,
  isBobberEntity,
  isBiteParticle,
  findWater,
  bobberInWater
} = require('../lib/fishing');
const { attachFarm } = require('../lib/farm');
const { attachBehaviors } = require('../lib/behaviors');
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

function makeBot(items = [{ name: 'fishing_rod', slot: 10, count: 1 }]) {
  const bot = new EventEmitter();
  bot.entity = { id: 0, position: new Vec3(0.5, 64, 0.5), yaw: 0, pitch: 0, onGround: true };
  bot.entities = {};
  bot.inventory = { items: () => items };
  bot.heldItem = null;
  bot.equipped = [];
  bot.activations = [];
  bot.moves = [];
  bot.looks = [];
  bot.casting = false;
  bot.look = (yaw, pitch, force) => {
    bot.looks.push({ yaw, pitch, force });
    bot.entity.yaw = yaw;
    bot.entity.pitch = pitch;
    return Promise.resolve();
  };
  bot.lookAt = () => Promise.resolve();
  bot.clearControlStates = () => { bot.moves.length = 0; };
  bot.quit = () => {};
  bot._client = new EventEmitter();
  bot.equip = (item) => {
    bot.equipped.push(item.name);
    bot.heldItem = item;
    return Promise.resolve();
  };
  bot.activateItem = () => {
    if (bot.casting) {
      bot.activations.push('reel');
      const old = bot.entities[77];
      bot.casting = false;
      delete bot.entities[77];
      if (old) bot.emit('entityGone', old);
      return;
    }
    bot.activations.push('cast');
    bot.casting = true;
    const bobber = { id: 77, name: 'fishing_bobber', position: new Vec3(3.5, 64, 3.5) };
    bot.entities[77] = bobber;
    bot.emit('entitySpawn', bobber);
  };
  return bot;
}

// Dunia kecil untuk test: blok yang disebut di `entries` dipakai apa adanya,
// blok tepat di atas air sengaja diisi air supaya dianggap permukaan terbuka.
function withWater(bot, entries) {
  const blocks = new Map(entries.map(([x, y, z, name = 'water']) => [`${x},${y},${z}`, name]));
  bot.blockAt = (position) => {
    const x = Math.floor(position.x);
    const y = Math.floor(position.y);
    const z = Math.floor(position.z);
    const name = blocks.get(`${x},${y},${z}`);
    if (name) return { name };
    if (blocks.has(`${x},${y - 1},${z}`)) return { name: 'air' };
    return { name: 'stone' };
  };
  return bot;
}

const wait = (ms = 130) => new Promise((resolve) => setTimeout(resolve, ms));

process.stdout.write('\n');
process.stdout.write('[fishing] cari pancingan di inventory\n');
{
  check('nama item dikenali', isFishingRod({ name: 'fishing_rod' }) === true);
  check('displayName dikenali', isFishingRod({ name: 'minecraft:fishing_rod', displayName: 'Fishing Rod' }) === true);
  check('alias pancingan dikenali', isFishingRod({ name: 'pancingan' }) === true);
  check('nama custom dari config dipakai', isFishingRod({ name: 'server_rod' }, ['server_rod']) === true);
  check('item biasa bukan pancingan', isFishingRod({ name: 'stone_sword' }) === false);
  check('item tanpa nama ditolak', isFishingRod({}) === false);

  const items = [
    { name: 'dirt', slot: 0 },
    { name: 'fishing_rod', slot: 5 },
    { name: 'fishing_rod', slot: 12 }
  ];
  const rod = findFishingRod(makeBot(items));
  check('pancingan ditemukan', Boolean(rod) && rod.slot === 12, rod ? String(rod.slot) : 'null');
  check('slot hotbar lebih diprioritaskan', findFishingRod(makeBot([
    { name: 'fishing_rod', slot: 0 },
    { name: 'fishing_rod', slot: 10 }
  ])).slot === 10);
  check('tanpa pancingan = null', findFishingRod(makeBot([{ name: 'dirt', slot: 0 }])) === null);
  check('bot tanpa inventory tidak crash', findFishingRod({}) === null);
}

process.stdout.write('\n');
process.stdout.write('[fishing] bobber + partikel gigitan\n');
{
  check('bobber dikenali dari nama', isBobberEntity({ name: 'fishing_bobber' }) === true);
  check('bobber dikenali dari entityType', isBobberEntity({ entityType: { name: 'fishing_bobber' } }) === true);
  check('mob biasa bukan bobber', isBobberEntity({ name: 'zombie' }) === false);
  check('id registry dipakai', isBobberEntity({ type: 91 }, {
    registry: { entitiesByName: { fishing_bobber: { id: 91 } } }
  }) === true);
  check('id 90 dipakai kalau registry tidak ada', isBobberEntity({ type: 90 }) === true);

  const bot = makeBot();
  bot.entities = { 77: { id: 77, name: 'fishing_bobber', position: new Vec3(3.5, 64, 3.5) } };
  check('findBobber hasilkan entity', findBobber(bot).id === 77);
  check('tanpa bobber = null', findBobber(makeBot()) === null);
  check('objek tanpa entities aman', findBobber({}) === null);

  const registryBot = { registry: { particlesByName: { fishing: { id: 31 }, bubble: 34 } } };
  const point = bot.entities[77];
  check('partikel fishing diterima', isBiteParticle({ particle: 'fishing', amount: 8, x: 3.5, z: 3.5 }, point, registryBot) === true);
  check('partikel bubble lewat objek diterima', isBiteParticle({ particle: { type: 'bubble' }, particles: 6, x: 4, z: 4 }, point, registryBot) === true);
  check('id partikel numerik diterima', isBiteParticle({ particleId: 31, amount: 8, x: 3, z: 3 }, point, registryBot) === true);
  check('jumlah partikel kurang ditolak', isBiteParticle({ particle: 'fishing', amount: 5, x: 3.5, z: 3.5 }, point, registryBot) === false);
  check('partikel jauh ditolak', isBiteParticle({ particle: 'fishing', amount: 8, x: 20, z: 20 }, point, registryBot) === false);
  check('partikel lain ditolak', isBiteParticle({ particle: 'smoke', amount: 8, x: 3.5, z: 3.5 }, point, registryBot) === false);
  check('tanpa bobber tidak ada gigitan', isBiteParticle({ particle: 'fishing', amount: 8, x: 3.5, z: 3.5 }, null, registryBot) === false);
}

process.stdout.write('\n');
process.stdout.write('[fishing] cari permukaan air untuk bidikan\n');
{
  check('tanpa blockAt aman', findWater(makeBot()) === null);
  check('tanpa air = null', findWater(withWater(makeBot(), [])) === null);

  const near = findWater(withWater(makeBot(), [[4, 63, 0], [10, 63, 0]]), { radius: 12 });
  check('air terdekat dipilih', Boolean(near) && near.blockX === 4 && near.blockZ === 0, JSON.stringify(near));
  check('titik bidikan di tengah blok', near.x === 4.5 && near.y === 63.5 && near.z === 0.5, JSON.stringify(near));

  check('minecraft:water dikenali', Boolean(findWater(withWater(makeBot(), [[3, 63, 0, 'minecraft:water']]))));
  check('flowing_water dikenali', Boolean(findWater(withWater(makeBot(), [[3, 63, 0, 'flowing_water']]))));
  check('lava bukan air', findWater(withWater(makeBot(), [[3, 63, 0, 'lava']])) === null);

  const covered = findWater(withWater(makeBot(), [[3, 63, 0], [3, 64, 0, 'stone']]), { radius: 3 });
  check('air tertutup blok padat ditolak', covered === null, JSON.stringify(covered));

  const submerged = findWater(withWater(makeBot(), [[3, 63, 0], [3, 64, 0]]), { radius: 3 });
  check('permukaan air yang dipilih', Boolean(submerged) && submerged.blockY === 64, JSON.stringify(submerged));

  check('radius membatasi pencarian', findWater(withWater(makeBot(), [[10, 63, 0]]), { radius: 5 }) === null);

  const broken = makeBot();
  broken.blockAt = () => { throw new Error('chunk belum termuat'); };
  check('blockAt gagal tidak crash', findWater(broken) === null);
}

process.stdout.write('\n');
process.stdout.write('[fishing] cek bobber masuk air\n');
{
  const bobber = { position: new Vec3(3.5, 64, 3.5) };
  check('bobber di air terdeteksi', bobberInWater(withWater(makeBot(), [[3, 64, 3]]), bobber) === true);
  check('air satu blok di bawah bobber diterima', bobberInWater(withWater(makeBot(), [[3, 63, 3]]), bobber) === true);
  check('bobber di daratan ditolak', bobberInWater(withWater(makeBot(), []), bobber) === false);
  check('tanpa blockAt = tidak tahu', bobberInWater(makeBot(), bobber) === null);
  check('tanpa bobber = tidak tahu', bobberInWater(withWater(makeBot(), []), null) === null);
  const broken = makeBot();
  broken.blockAt = () => { throw new Error('chunk belum termuat'); };
  check('blockAt gagal = tidak tahu', bobberInWater(broken, bobber) === null);
}

process.stdout.write('\n');
process.stdout.write('[fishing] konfigurasi + perlindungan pancingan\n');
{
  check('fishing default aktif', loadConfig([], {}).fishing.enabled === true);
  check('fishing default sekali lempar', loadConfig([], {}).fishing.once === true);
  check('fishing default bidik air', loadConfig([], {}).fishing.aimAtWater === true);
  check('fishing default radius air 12', loadConfig([], {}).fishing.waterRadius === 12, String(loadConfig([], {}).fishing.waterRadius));
  check('MC_FISHING_ONCE=0 pakai loop penuh', loadConfig([], { MC_FISHING_ONCE: '0' }).fishing.once === false);
  check('--fishingLoop pakai loop penuh', loadConfig(['--fishingLoop'], {}).fishing.once === false);
  check('MC_FISHING_AIM_WATER=0 mematikan bidikan', loadConfig([], { MC_FISHING_AIM_WATER: '0' }).fishing.aimAtWater === false);
  check('--noFishingAimWater mematikan bidikan', loadConfig(['--noFishingAimWater'], {}).fishing.aimAtWater === false);
  check('MC_FISHING_WATER_RADIUS dipakai', loadConfig([], { MC_FISHING_WATER_RADIUS: '20' }).fishing.waterRadius === 20);
  check('--fishingWaterRadius dipakai', loadConfig(['--fishingWaterRadius', '9'], {}).fishing.waterRadius === 9);
  check('fishing default cek ulang air', loadConfig([], {}).fishing.verifyWater === true);
  check('fishing default jeda cek 1500', loadConfig([], {}).fishing.waterCheckDelayMs === 1500);
  check('fishing default retry 5', loadConfig([], {}).fishing.maxWaterRetries === 5);
  check('MC_FISHING_VERIFY_WATER=0 mematikan cek', loadConfig([], { MC_FISHING_VERIFY_WATER: '0' }).fishing.verifyWater === false);
  check('--noFishingVerifyWater mematikan cek', loadConfig(['--noFishingVerifyWater'], {}).fishing.verifyWater === false);
  check('MC_FISHING_WATER_RETRIES dipakai', loadConfig([], { MC_FISHING_WATER_RETRIES: '0' }).fishing.maxWaterRetries === 0);
  check('--fishingWaterRetries negatif dibatasi 0', loadConfig(['--fishingWaterRetries', '-3'], {}).fishing.maxWaterRetries === 0);
  check('MC_FISHING_WATER_CHECK_MS minimal 100', loadConfig([], { MC_FISHING_WATER_CHECK_MS: '1' }).fishing.waterCheckDelayMs === 100);
  check('MC_FISHING=0 mematikan', loadConfig([], { MC_FISHING: '0' }).fishing.enabled === false);
  check('--noFishing mematikan', loadConfig(['--noFishing'], {}).fishing.enabled === false);
  check('--no-fishing juga diterima', loadConfig(['--no-fishing'], {}).fishing.enabled === false);
  check('--fishing menyalakan walau env mati', loadConfig(['--fishing'], { MC_FISHING: '0' }).fishing.enabled === true);

  const custom = loadConfig([], {
    MC_CONFIG_JSON: JSON.stringify({
      fishing: {
        loopMs: 1, biteTimeoutMs: 10, reelDelayMs: -2, rodNames: ['', 'server_rod'],
        aimAtWater: 'false', waterRadius: 100,
        verifyWater: 'false', waterCheckDelayMs: -5, maxWaterRetries: -2
      }
    })
  });
  check('loopMs minimal 100', custom.fishing.loopMs === 100, String(custom.fishing.loopMs));
  check('biteTimeoutMs minimal 1000', custom.fishing.biteTimeoutMs === 1000, String(custom.fishing.biteTimeoutMs));
  check('reelDelayMs tidak negatif', custom.fishing.reelDelayMs === 0, String(custom.fishing.reelDelayMs));
  check('rodNames dibersihkan', JSON.stringify(custom.fishing.rodNames) === '["server_rod"]', JSON.stringify(custom.fishing.rodNames));
  check('aimAtWater string false dinormalisasi', custom.fishing.aimAtWater === false, String(custom.fishing.aimAtWater));
  check('waterRadius dibatasi 24', custom.fishing.waterRadius === 24, String(custom.fishing.waterRadius));
  check('verifyWater string false dinormalisasi', custom.fishing.verifyWater === false, String(custom.fishing.verifyWater));
  check('waterCheckDelayMs negatif jadi 100', custom.fishing.waterCheckDelayMs === 100, String(custom.fishing.waterCheckDelayMs));
  check('maxWaterRetries negatif jadi 0', custom.fishing.maxWaterRetries === 0, String(custom.fishing.maxWaterRetries));
  check('pancingan masuk shop.keep saat aktif', custom.shop.keep.includes('fishing_rod'), JSON.stringify(custom.shop.keep));

  const off = loadConfig([], { MC_FISHING: '0' });
  check('pancingan tidak masuk keep saat dimatikan', !off.shop.keep.includes('fishing_rod'), JSON.stringify(off.shop.keep));
  const again = loadConfig([], {});
  check('loadConfig berikutnya tidak mewarisi keep', again.shop.keep.filter((name) => name === 'fishing_rod').length === 1, JSON.stringify(again.shop.keep));
}

process.stdout.write('\n');
process.stdout.write('[fishing] profil multi-bot\n');
{
  const { loadProfiles, validateProfile } = require('../lib/profiles');
  check('fishing.enabled non-boolean ditolak', validateProfile({ name: 'Azka01', fishing: { enabled: 'ya' } }, 0).some((error) => error.includes('fishing.enabled')));
  check('fishing.rodNames bukan array ditolak', validateProfile({ name: 'Azka01', fishing: { rodNames: 'pancing' } }, 0).some((error) => error.includes('fishing.rodNames')));
  check('fishing.biteTimeoutMs negatif ditolak', validateProfile({ name: 'Azka01', fishing: { biteTimeoutMs: -1 } }, 0).some((error) => error.includes('fishing.biteTimeoutMs')));
  check('fishing.once non-boolean ditolak', validateProfile({ name: 'Azka01', fishing: { once: 'iya' } }, 0).some((error) => error.includes('fishing.once')));
  check('fishing.aimAtWater non-boolean ditolak', validateProfile({ name: 'Azka01', fishing: { aimAtWater: 'iya' } }, 0).some((error) => error.includes('fishing.aimAtWater')));
  check('fishing.waterRadius negatif ditolak', validateProfile({ name: 'Azka01', fishing: { waterRadius: -1 } }, 0).some((error) => error.includes('fishing.waterRadius')));
  check('fishing.verifyWater non-boolean ditolak', validateProfile({ name: 'Azka01', fishing: { verifyWater: 'iya' } }, 0).some((error) => error.includes('fishing.verifyWater')));
  check('fishing.maxWaterRetries negatif ditolak', validateProfile({ name: 'Azka01', fishing: { maxWaterRetries: -1 } }, 0).some((error) => error.includes('fishing.maxWaterRetries')));
  check('fishing valid diterima', validateProfile({ name: 'Azka01', fishing: { enabled: false, once: false, aimAtWater: false, waterRadius: 6, verifyWater: false, maxWaterRetries: 2, rodNames: ['server_rod'], loopMs: 250 } }, 0).length === 0);

  const profiles = loadProfiles('profiles.json', {
    env: {
      MC_PROFILES_JSON: JSON.stringify({
        profiles: [{ name: 'Azka01', fishing: { enabled: false, biteTimeoutMs: 12000 } }]
      })
    }
  }).profiles;
  check('override fishing per profil dipakai', profiles[0].config.fishing.enabled === false);
  check('override fishing per profil lengkap', profiles[0].config.fishing.biteTimeoutMs === 12000, String(profiles[0].config.fishing.biteTimeoutMs));
}

async function agentTests() {
  process.stdout.write('\n');
  process.stdout.write('[fishing] agent loop (once=false): gigitan, timeout, stop\n');
  const rod = { name: 'fishing_rod', slot: 10, count: 1 };
  const bot = makeBot([{ name: 'dirt', slot: 0 }, rod]);
  bot.registry = { particlesByName: { fishing: { id: 31 }, bubble: 34 } };
  const messages = [];
  let busy = false;
  const agent = attachFishing(bot, {
    fishing: {
      enabled: true,
      once: false,
      loopMs: 100,
      equipRetryMs: 200,
      castTimeoutMs: 1000,
      biteTimeoutMs: 1000,
      reelDelayMs: 200
    }
  }, captureLogger(messages), { combatBusy: () => busy });

  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    check('agent belum jalan sebelum start', agent.enabled === false);
    check('belum memegang pancingan sebelum start', bot.heldItem === null);
    check('belum sibuk sebelum start', agent.busy === false);
    agent.start();
    check('start menyalakan agent', agent.enabled === true);

    await wait(230);
    check('pancingan di inventory dipegang', bot.heldItem === rod, bot.heldItem && bot.heldItem.name);
    check('agent sibuk saat pancingan di tangan', agent.busy === true);
    check('equip tercatat', agent.stats.equips === 1, String(agent.stats.equips));
    check('langsung melempar setelah pegang', agent.casting === true && agent.stats.casts === 1, String(agent.stats.casts));
    check('bobber muncul di entity', findBobber(bot) !== null);

    bot._client.emit('world_particles', { particle: 'fishing', amount: 8, x: 20, z: 20 });
    check('partikel jauh tidak dihitung gigitan', agent.stats.bites === 0, String(agent.stats.bites));
    bot._client.emit('world_particles', { particle: 'fishing', amount: 8, x: 3.5, z: 3.5 });
    check('gigitan terdeteksi', agent.stats.bites === 1 && agent.stats.catches === 1, String(agent.stats.catches));
    check('pancingan ditarik saat gigitan', bot.activations.includes('reel'), JSON.stringify(bot.activations));
    check('bobber hilang setelah ditarik', findBobber(bot) === null);
    check('status casting mati', agent.casting === false);

    await wait();
    check('tidak cast ulang sebelum jeda reel', agent.stats.casts === 1, String(agent.stats.casts));
    now += 200;
    await wait();
    check('cast ulang setelah jeda', agent.stats.casts === 2 && agent.casting === true, String(agent.stats.casts));

    bot._client.emit('world_particles', { particleId: 31, amount: 7, x: 3.4, z: 3.6 });
    check('id partikel numerik memicu gigitan', agent.stats.catches === 2, String(agent.stats.catches));

    now += 200;
    await wait();
    check('cast lagi sebelum timeout', agent.casting === true && agent.stats.casts === 3, String(agent.stats.casts));
    now += 1000;
    await wait();
    check('timeout menarik pancingan', agent.stats.timeouts === 1 && agent.casting === false, String(agent.stats.timeouts));

    now += 200;
    await wait();
    check('cast lagi setelah timeout', agent.casting === true && agent.stats.casts === 4, String(agent.stats.casts));
    busy = true;
    const reelsBefore = agent.stats.reels;
    await wait();
    check('combat mengambil alih tangan', agent.casting === false, String(agent.casting));
    check('tarikan saat combat tercatat', agent.stats.reels > reelsBefore, `${reelsBefore} -> ${agent.stats.reels}`);
    check('tidak ada ikan baru saat combat', agent.stats.catches === 2, String(agent.stats.catches));
    busy = false;

    const info = agent.status();
    check('status melaporkan pancingan', info.rod === 'fishing_rod' && info.held === true, JSON.stringify(info.rod));
    check('status menyalin statistik', info.stats.casts === agent.stats.casts, String(info.stats.casts));

    agent.stop();
    check('stop mematikan agent', agent.enabled === false && agent.casting === false);
    check('stop melepaskan kunci fitur lain', agent.busy === false);
    const bitesAtStop = agent.stats.bites;
    const castsAtStop = agent.stats.casts;
    bot._client.emit('world_particles', { particle: 'fishing', amount: 8, x: 3.5, z: 3.5 });
    check('listener dilepas saat stop', agent.stats.bites === bitesAtStop, String(agent.stats.bites));
    await wait();
    check('loop berhenti saat stop', agent.stats.casts === castsAtStop, String(agent.stats.casts));
  } finally {
    Date.now = realNow;
    agent.stop();
  }

  process.stdout.write('\n');
  process.stdout.write('[fishing] agent: tanpa pancingan + nyala/mati manual\n');
  const empty = makeBot([{ name: 'dirt', slot: 0 }]);
  const idle = attachFishing(empty, { fishing: { enabled: true, loopMs: 100 } }, captureLogger(messages));
  idle.start();
  await wait();
  check('tanpa pancingan tidak melempar', idle.stats.casts === 0 && idle.stats.catches === 0, String(idle.stats.casts));
  check('tidak ada activateItem tanpa pancingan', empty.activations.length === 0, JSON.stringify(empty.activations));
  check('tanpa pancingan tidak mengunci farm/anti-AFK', idle.busy === false);
  check('status tanpa pancingan', idle.status().rod === null && idle.status().held === false);
  check('alasan ditulis di statistik', /pancingan/.test(idle.stats.lastError || ''), String(idle.stats.lastError));
  idle.stop();

  const offBot = makeBot();
  const offAgent = attachFishing(offBot, { fishing: { enabled: false } }, quietLogger());
  offAgent.start();
  check('enabled=false tidak menyala', offAgent.enabled === false);
  offAgent.setEnabled(true);
  check('setEnabled(true) menyalakan paksa', offAgent.enabled === true);
  offAgent.setEnabled(false);
  check('setEnabled(false) mematikan', offAgent.enabled === false);
}

async function onceTests() {
  process.stdout.write('\n');
  process.stdout.write('[fishing] agent sekali lempar (default)\n');
  const rod = { name: 'fishing_rod', slot: 10, count: 1 };
  const bot = makeBot([{ name: 'dirt', slot: 0 }, rod]);
  bot.registry = { particlesByName: { fishing: { id: 31 }, bubble: 34 } };
  const agent = attachFishing(bot, {
    fishing: { enabled: true, loopMs: 100, equipRetryMs: 200, reelDelayMs: 0 }
  }, quietLogger());
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    agent.start();
    check('agent sekali lempar aktif', agent.enabled === true && agent.status().once === true);
    await wait(230);
    check('pancingan dipegang lalu dilempar sekali', bot.heldItem === rod && agent.stats.casts === 1, String(agent.stats.casts));
    check('status casting tetap aktif', agent.casting === true && agent.status().casting === true);
    check('tidak ada listener partikel', bot._client.listenerCount('world_particles') === 0, String(bot._client.listenerCount('world_particles')));

    bot._client.emit('world_particles', { particle: 'fishing', amount: 8, x: 3.5, z: 3.5 });
    check('partikel diabaikan pada mode sekali', agent.stats.bites === 0 && agent.stats.catches === 0, String(agent.stats.bites));

    now += 5000;
    await wait(250);
    check('tidak ada timeout/reel otomatis', agent.stats.timeouts === 0 && agent.stats.reels === 0, String(agent.stats.reels));
    check('tidak cast ulang setelah lama', agent.stats.casts === 1, String(agent.stats.casts));
    check('bobber tetap terpasang', findBobber(bot) !== null);

    agent.stop();
    check('stop menarik pancingan terakhir', agent.enabled === false && bot.activations.includes('reel'));
    check('stop mematikan casting', agent.casting === false);

    agent.setEnabled(true);
    await wait(230);
    check('nyala lagi = lempar sekali lagi', agent.stats.casts === 2, String(agent.stats.casts));
    agent.stop();
  } finally {
    Date.now = realNow;
    agent.stop();
  }

  process.stdout.write('\n');
  process.stdout.write('[fishing] agent sekali lempar + combat\n');
  const combatBot = makeBot([{ name: 'fishing_rod', slot: 10, count: 1 }]);
  let fighting = false;
  const combatAgent = attachFishing(combatBot, {
    fishing: { enabled: true, loopMs: 100, equipRetryMs: 200, reelDelayMs: 0 }
  }, quietLogger(), { combatBusy: () => fighting });
  combatAgent.start();
  await wait(230);
  check('combat: lempar pertama masuk', combatAgent.stats.casts === 1, String(combatAgent.stats.casts));
  fighting = true;
  await wait(230);
  check('combat menarik pancingan', combatAgent.casting === false && combatAgent.stats.reels === 1, String(combatAgent.stats.reels));
  fighting = false;
  await wait(300);
  check('setelah combat lempar lagi tepat sekali', combatAgent.stats.casts === 2, String(combatAgent.stats.casts));
  await wait(400);
  check('setelah lempar kedua tetap diam', combatAgent.stats.casts === 2, String(combatAgent.stats.casts));
  combatAgent.stop();
}

async function aimTests() {
  process.stdout.write('\n');
  process.stdout.write('[fishing] bidikan ke air sebelum lempar\n');
  const rod = { name: 'fishing_rod', slot: 10, count: 1 };

  const aimed = withWater(makeBot([rod]), [[0, 63, -4]]);
  const aimedAgent = attachFishing(aimed, {
    fishing: { enabled: true, verifyWater: false, equipRetryMs: 100, loopMs: 100 }
  }, quietLogger());
  aimedAgent.start();
  await wait(230);
  check('air di depan membuat bot menyesuaikan bidikan', aimed.looks.length >= 1, JSON.stringify(aimed.looks));
  check('yaw tetap lurus ke depan', Math.abs(aimed.looks[0].yaw) < 0.01, String(aimed.looks[0].yaw));
  check('pitch mengarah ke bawah', aimed.looks[0].pitch < 0 && aimed.looks[0].pitch >= -1.2, String(aimed.looks[0].pitch));
  check('bot.look dipaksa mengikuti bidikan', aimed.looks[0].force === true);
  check('air tidak menambah lemparan', aimedAgent.stats.casts === 1, String(aimedAgent.stats.casts));
  check('statistik bidikan air tercatat', aimedAgent.stats.waterCasts >= 1, String(aimedAgent.stats.waterCasts));
  check('status memuat air terakhir', Boolean(aimedAgent.status().water) && aimedAgent.status().water.z === -4, JSON.stringify(aimedAgent.status().water));
  check('status memuat opsi bidikan', aimedAgent.status().aimAtWater === true && aimedAgent.status().waterRadius === 12);
  aimedAgent.stop();

  const side = withWater(makeBot([rod]), [[4, 63, 0]]);
  const sideAgent = attachFishing(side, {
    fishing: { enabled: true, equipRetryMs: 100, loopMs: 100 }
  }, quietLogger());
  sideAgent.start();
  await wait(230);
  check('air di samping tidak memutar badan', side.looks.length === 0 && side.entity.yaw === 0, JSON.stringify(side.looks));
  check('air di samping bukan target bidikan', sideAgent.stats.waterCasts === 0 && sideAgent.status().water === null);
  check('tanpa air depan tetap melempar lurus', sideAgent.stats.casts === 1, String(sideAgent.stats.casts));
  sideAgent.stop();

  const dry = makeBot([rod]);
  const dryAgent = attachFishing(dry, {
    fishing: { enabled: true, equipRetryMs: 100, loopMs: 100 }
  }, quietLogger());
  dryAgent.start();
  await wait(230);
  check('tanpa air tetap melempar', dryAgent.stats.casts === 1, String(dryAgent.stats.casts));
  check('tanpa air tidak memutar badan', dry.looks.length === 0, JSON.stringify(dry.looks));
  check('tanpa air tidak ada statistik bidikan', dryAgent.stats.waterCasts === 0 && dryAgent.status().water === null);
  dryAgent.stop();

  const manual = withWater(makeBot([rod]), [[4, 63, 0]]);
  const manualAgent = attachFishing(manual, {
    fishing: { enabled: true, aimAtWater: false, equipRetryMs: 100, loopMs: 100 }
  }, quietLogger());
  manualAgent.start();
  await wait(230);
  check('aimAtWater=false mematikan scan', manualAgent.stats.casts === 1 && manual.looks.length === 0 && manualAgent.stats.waterCasts === 0, JSON.stringify(manual.looks));
  check('status bidikan mati', manualAgent.status().aimAtWater === false);
  manualAgent.stop();
}

async function retryTests() {
  process.stdout.write('\n');
  process.stdout.write('[fishing] lempar ulang kalau bobber tidak masuk air\n');
  const rod = { name: 'fishing_rod', slot: 10, count: 1 };
  const fast = {
    enabled: true, once: true, loopMs: 50, equipRetryMs: 100,
    reelDelayMs: 0, waterCheckDelayMs: 50, maxWaterRetries: 2
  };
  async function runCase(water, settings, ms, assertions) {
    const bot = withWater(makeBot([rod]), water);
    const agent = attachFishing(bot, { fishing: settings }, quietLogger());
    agent.start();
    try {
      await wait(ms);
      assertions(agent);
    } finally {
      agent.stop();
    }
  }

  await runCase([[0, 63, -4]], { ...fast }, 600, (agent) => {
    check('bobber di darat memicu lempar ulang', agent.stats.casts === 3, `${agent.stats.casts} lemparan`);
    check('jumlah retry dibatasi', agent.stats.waterRetries === 2, String(agent.stats.waterRetries));
    check('berhenti setelah batas retry', agent.casting === false && agent.status().waterRetryCount === 2);
    check('alasan gagal tercatat', /tidak masuk air/.test(agent.stats.lastError || ''), String(agent.stats.lastError));
  });

  await runCase([[0, 63, -4], [3, 64, 3]], { ...fast }, 400, (agent) => {
    check('bobber masuk air tidak diulang', agent.stats.casts === 1 && agent.stats.waterRetries === 0, `${agent.stats.casts}/${agent.stats.waterRetries}`);
    check('pendaratan di air tercatat', agent.stats.landedInWater === 1, String(agent.stats.landedInWater));
  });

  await runCase([[0, 63, -4]], {
    ...fast, once: false, maxWaterRetries: 1,
    castTimeoutMs: 1000, biteTimeoutMs: 5000
  }, 500, (agent) => {
    check('mode loop langsung menarik bobber salah', agent.stats.waterRetries === 1 && agent.stats.casts >= 2, `${agent.stats.waterRetries}/${agent.stats.casts}`);
    check('tidak menunggu biteTimeout penuh', agent.stats.timeouts === 0, String(agent.stats.timeouts));
  });

  await runCase([[0, 63, -4]], { ...fast, verifyWater: false, maxWaterRetries: 3 }, 400, (agent) => {
    check('verifyWater=false tidak mengulang', agent.stats.casts === 1 && agent.stats.waterRetries === 0, `${agent.stats.casts}/${agent.stats.waterRetries}`);
    check('status cek mati', agent.status().verifyWater === false);
    check('status memuat batas retry', agent.status().maxWaterRetries === 3, String(agent.status().maxWaterRetries));
  });
}

async function hookTests() {
  process.stdout.write('\n');
  process.stdout.write('[fishing] fitur lain mengalah saat pancingan aktif\n');
  {
    const world = new Map();
    for (let x = 0; x <= 3; x += 1) {
      world.set(`${x},63,0`, 'farmland');
      world.set(`${x},64,0`, 'carrots');
    }
    const key = (position) => `${Math.floor(position.x)},${Math.floor(position.y)},${Math.floor(position.z)}`;
    let digs = 0;
    const bot = makeBot();
    bot.blockAt = (position) => {
      const name = world.get(key(position));
      return name ? { name } : null;
    };
    bot.dig = () => { digs += 1; return Promise.resolve(); };

    const messages = [];
    const farm = attachFarm(bot, {
      farm: {
        enabled: false, area: { x: 1, y: 64, z: 0, radius: 4 }, crops: ['carrots'],
        replant: false, useTool: false
      }
    }, captureLogger(messages), { fishingBusy: () => true });
    check('panen manual dilewati saat fishing', (await farm.harvest()) === 0);
    check('tidak ada tanaman dipotong saat fishing', digs === 0, String(digs));
    check('alasan panen ditunda jelas', messages.some(([, text]) => /auto-mancing/.test(text)), messages.map(([, text]) => text).join(' | '));
    farm.stop();
  }

  {
    const bot = makeBot();
    bot.blockAt = (position) => ({ name: position.y < 64 ? 'stone' : 'air' });
    bot.swingArm = () => { bot.swings = (bot.swings || 0) + 1; };
    bot.setControlState = (state, value) => { if (value) bot.moves.push(state); };
    bot.moves.length = 0;
    let fishing = true;
    const config = {
      afk: {
        mode: 'wander', yawStepDeg: 30, pitchMinDeg: -20, pitchMaxDeg: -5,
        swingArm: true, jumpChance: 1, minIntervalMs: 100000, maxIntervalMs: 100000
      },
      survival: { autoEat: false, rescue: false, eatBelowFood: 0, eatBelowHealth: 0, lowHealthQuit: 0 }
    };
    const behavior = attachBehaviors(bot, config, quietLogger(), { fishingBusy: () => fishing });
    const before = { ...behavior.stats };
    behavior.idleAction();
    check('idle action tetap jalan saat fishing', behavior.stats.idleActions === before.idleActions + 1, String(behavior.stats.idleActions));
    check('pitch tetap digerakkan anti-AFK', bot.entity.pitch < 0, `${bot.entity.yaw} ${bot.entity.pitch}`);
    check('yaw tidak berubah saat fishing', bot.entity.yaw === 0 && bot.looks.every((look) => look.yaw === 0), JSON.stringify(bot.looks));
    check('tangan tidak diayunkan saat fishing', behavior.stats.swings === 0, String(behavior.stats.swings));
    check('kaki tidak digerakkan saat fishing', behavior.stats.walks === 0 && behavior.stats.jumps === 0 && bot.moves.length === 0, JSON.stringify(bot.moves));

    fishing = false;
    behavior.idleAction();
    check('ayunan tangan jalan lagi tanpa fishing', behavior.stats.swings === 1, String(behavior.stats.swings));
    check('jalan+lompat jalan lagi tanpa fishing', behavior.stats.walks === 1 && behavior.stats.jumps === 1, `${behavior.stats.walks}/${behavior.stats.jumps}`);
    behavior.stop();
  }
}

async function main() {
  await agentTests();
  await onceTests();
  await aimTests();
  await retryTests();
  await hookTests();
  process.stdout.write(`\nfishing: ${checks} test lolos\n`);
}

main().catch((err) => {
  process.stderr.write(`\nfishing: GAGAL - ${err.stack || err.message}\n`);
  process.exitCode = 1;
});
