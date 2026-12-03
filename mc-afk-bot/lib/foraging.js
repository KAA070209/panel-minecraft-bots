'use strict';

// Auto-foraging: berjalan mencari batang kayu (log) lalu menebangnya dengan
// kapak dari inventory. Modul ini sengaja memakai helper navigasi di mining.js
// supaya perilaku jalan/hindar bahayanya identik dengan auto-mining.

const { Vec3 } = require('vec3');
const mining = require('./mining');

const DEFAULT_AXE_NAMES = ['axe', 'kapak', 'ax', 'beliung kayu'];
const AXE_TIERS = [
  { prefix: 'wooden_' },
  { prefix: 'wood_' },
  { prefix: 'stone_' },
  { prefix: 'golden_' },
  { prefix: 'gold_' },
  { prefix: 'iron_' },
  { prefix: 'diamond_' },
  { prefix: 'netherite_' }
];

// Semua log vanilla yang dianggap "batang kayu". Daun, planks, dan blok lain
// sengaja tidak masuk: foraging hanya menebang batang pohon.
const LOG_BLOCKS = new Set([
  'oak_log', 'spruce_log', 'birch_log', 'jungle_log', 'acacia_log', 'dark_oak_log',
  'mangrove_log', 'cherry_log', 'pale_oak_log',
  'stripped_oak_log', 'stripped_spruce_log', 'stripped_birch_log', 'stripped_jungle_log',
  'stripped_acacia_log', 'stripped_dark_oak_log', 'stripped_mangrove_log',
  'stripped_cherry_log', 'stripped_pale_oak_log',
  'crimson_stem', 'warped_stem', 'stripped_crimson_stem', 'stripped_warped_stem'
]);

const STEER_OFFSETS = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, Math.PI / 2, -Math.PI / 2, Math.PI];
const TOWARD_OFFSETS = [
  0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5,
  Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, Math.PI
];
const NEARBY_Y_OFFSETS = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const WALK_STUCK_LIMIT = 2;
const JUMP_NEAR_DISTANCE = 0.7;

function tokenMatches(value, token) {
  if (!value || !token) return false;
  return value === token
    || value.endsWith(`_${token}`)
    || value.startsWith(`${token}_`)
    || value.split(/[_\s-]+/).includes(token);
}

function axeTokens(extraNames = []) {
  return [...DEFAULT_AXE_NAMES, ...extraNames.map(mining.normalizeName)].filter(Boolean);
}

// `includes('axe')` tidak dipakai karena "pickaxe" juga mengandung "axe".
function isAxe(item, extraNames = []) {
  if (!item) return false;
  const labels = [item.name, item.displayName, item.customName].filter(Boolean).map(mining.normalizeName);
  if (!labels.length) return false;
  const tokens = axeTokens(extraNames);
  return labels.some((label) => tokens.some((token) => tokenMatches(label, token)));
}

function axeScore(name) {
  const value = mining.normalizeName(name);
  const index = AXE_TIERS.findIndex((tier) => value.startsWith(tier.prefix));
  return index < 0 ? 1 : index + 2;
}

// Cari kapak di seluruh inventory. Tier tertinggi yang dipakai, slot hotbar
// jadi penentu kalau tiernya sama supaya bot tidak perlu sering equip ulang.
function findAxe(bot, options = {}) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return null;
  const extra = Array.isArray(options.names) ? options.names.map(String) : [];
  let best = null;
  for (const item of bot.inventory.items()) {
    if (!isAxe(item, extra)) continue;
    if (Number(item.count) === 0) continue;
    const score = axeScore(item.name);
    const slot = Number(item.slot);
    const hotbar = slot >= 9 && slot <= 17 ? 1 : 0;
    if (!best || score > best.score || (score === best.score && hotbar > best.hotbar)) {
      best = { item, score, hotbar };
    }
  }
  return best ? best.item : null;
}

function isLog(blockOrName, options = {}) {
  const name = mining.normalizeName(
    typeof blockOrName === 'string' ? blockOrName : blockOrName && blockOrName.name
  );
  if (!name) return false;
  const extra = Array.isArray(options.logs) ? options.logs.map(mining.normalizeName).filter(Boolean) : [];
  const ignore = Array.isArray(options.ignore) ? options.ignore.map(mining.normalizeName).filter(Boolean) : [];
  if (ignore.some((token) => tokenMatches(name, token))) return false;
  if (LOG_BLOCKS.has(name)) return true;
  return extra.some((token) => tokenMatches(name, token));
}

// Blok sejauh scanDistance di depan bot, termasuk sedikit ke samping. Hanya
// batang kayu yang dikembalikan; blok lain dilewati supaya bot terus jalan.
function findLogTarget(bot, options = {}) {
  if (!bot || !bot.entity) return null;
  // Gunakan yaw dari options jika valid, lain gunakan yaw bot tapi pastikan valid.
  // Jika bot.entity.yaw adalah NaN/undefined, gunakan yaw 0 sebagai fallback supaya
  // bot tetap bisa menemukan log di depan meskipun yaw belum stabil.
  let yaw = Number.isFinite(options.yaw) ? options.yaw : bot.entity.yaw;
  if (!Number.isFinite(yaw)) yaw = 0;
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const reach = Math.max(1, Number(options.reach) || 3.2);
  const lateral = options.lateralScan === false ? [0] : [-0.5, 0, 0.5];
  const entries = mining.blocksAhead(bot, yaw, { scanDistance, lateral });
  for (const entry of entries) {
    if (!isLog(entry.block, { logs: options.logs, ignore: options.ignore })) continue;
    if (bot.entity.position.distanceTo(entry.position) > reach + 0.5) continue;
    return entry;
  }
  return null;
}

function logKey(position) {
  return `${Math.floor(position.x)},${Math.floor(position.y)},${Math.floor(position.z)}`;
}

// Cari semua log di sekitar bot, termasuk batang bagian atas. Bot tidak hanya
// melihat blok tepat di depan: selama masih ada pohon di area, semua lognya
// ditebang sebelum bot mencari area berikutnya.
function findNearbyLogs(bot, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return [];
  const radiusValue = Number(options.radius);
  const radius = Math.min(16, Math.floor(Number.isFinite(radiusValue) ? radiusValue : 6));
  if (radius <= 0) return [];
  const maxLogs = Math.max(1, Math.floor(Number(options.maxLogs) || 64));
  const yOffsets = Array.isArray(options.yOffsets) && options.yOffsets.length
    ? options.yOffsets
    : NEARBY_Y_OFFSETS;
  const base = bot.entity.position.floored();
  const found = new Map();
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (const dy of yOffsets) {
        const position = new Vec3(base.x + dx, base.y + dy, base.z + dz);
        let block = null;
        try {
          block = bot.blockAt(position);
        } catch {
          continue;
        }
        if (!isLog(block, { logs: options.logs, ignore: options.ignore })) continue;
        const key = logKey(position);
        if (found.has(key)) continue;
        found.set(key, {
          block,
          position,
          horizontal: Math.hypot(
            position.x + 0.5 - bot.entity.position.x,
            position.z + 0.5 - bot.entity.position.z
          )
        });
      }
    }
  }
  return [...found.values()]
    .sort((a, b) => a.horizontal - b.horizontal || a.position.y - b.position.y)
    .slice(0, maxLogs);
}

// Jalan menuju log terdekat. Pilih sudut terdekat yang aman; kalau terhalang
// blok yang bisa dilompati, izinkan yaw itu supaya walk() bisa melompat.
function chooseYawToward(bot, target, options = {}) {
  if (!bot || !bot.entity || !target || !target.position) return null;
  // Pastikan bot.entity.yaw valid, lain gunakan 0 sebagai fallback
  if (!Number.isFinite(bot.entity.yaw)) bot.entity.yaw = 0;
  const position = bot.entity.position;
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const jumpOpts = { scanDistance, logs: options.logs, ignore: options.ignore };
  const dx = Math.floor(target.position.x) + 0.5 - position.x;
  const dz = Math.floor(target.position.z) + 0.5 - position.z;
  if (Math.abs(dx) < 0.25 && Math.abs(dz) < 0.25) {
    // Log tepat di atas/bawah bot: tetap cek arah supaya tidak jalan ke bahaya.
    const safe = mining.chooseYaw(bot, { scanDistance });
    if (safe !== null) return safe;
    for (const offset of STEER_OFFSETS) {
      const yaw = bot.entity.yaw + offset;
      if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
      if (jumpObstacleAhead(bot, yaw, jumpOpts)) return yaw;
    }
    return null;
  }
  const desired = Math.atan2(-dx, dz);
  const forwardOffsets = TOWARD_OFFSETS.filter((o) => Math.abs(o) <= Math.PI * 0.67);
  const sideOffsets = TOWARD_OFFSETS.filter((o) => Math.abs(o) > Math.PI * 0.67);
  for (const offset of forwardOffsets) {
    const yaw = desired + offset;
    if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
    if (mining.safeStep(bot, yaw, { scanDistance })) return yaw;
  }
  for (const offset of forwardOffsets) {
    const yaw = desired + offset;
    if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
    if (jumpObstacleAhead(bot, yaw, jumpOpts)) return yaw;
  }
  for (const offset of sideOffsets) {
    if (Math.cos(offset) < -0.15) continue;
    const yaw = desired + offset;
    if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
    if (mining.safeStep(bot, yaw, { scanDistance })) return yaw;
  }
  for (const offset of sideOffsets) {
    if (Math.cos(offset) < -0.15) continue;
    const yaw = desired + offset;
    if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
    if (jumpObstacleAhead(bot, yaw, jumpOpts)) return yaw;
  }
  return null;
}

// Rintangan yang boleh dilompati: blok padat, bukan bahaya/cairan, bukan batang
// kayu (kayu harus ditebang), dan ada ruang kosong di atasnya untuk mendarat.
function isJumpObstacle(block, options = {}) {
  if (!block || !block.name) return false;
  const name = mining.normalizeName(block.name);
  if (!name || mining.isHazardBlock(name)) return false;
  if (block.boundingBox === 'empty' || mining.isWalkableBlock(block)) return false;
  // Log yang menghalang ditangani chop(), bukan dilompati.
  return !isLog(name, { logs: options.logs, ignore: options.ignore });
}

function hasJumpRoom(bot, entry) {
  if (!bot || !bot.entity || !bot.entity.position || !entry || !entry.position) return false;
  const x = Math.floor(entry.position.x);
  const baseY = Math.floor(bot.entity.position.y);
  const z = Math.floor(entry.position.z);
  const upper = bot.blockAt(new Vec3(x, baseY + 1, z));
  const above = bot.blockAt(new Vec3(x, baseY + 2, z));
  const clear = (block) => Boolean(block && block.boundingBox !== 'block' && !mining.isHazardBlock(block.name));
  return clear(upper) && clear(above);
}

// Cek blok padat tepat di depan kaki/kepala saat bot sedang melangkah.
function jumpObstacleAhead(bot, yaw, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return null;
  const scanDistance = Math.max(JUMP_NEAR_DISTANCE, Number(options.scanDistance) || 1.05);
  for (const distance of [JUMP_NEAR_DISTANCE, scanDistance]) {
    for (const entry of mining.blocksAhead(bot, yaw, { scanDistance: distance, lateral: [0] })) {
      if (!isJumpObstacle(entry.block, { logs: options.logs, ignore: options.ignore })) continue;
      if (!hasJumpRoom(bot, entry)) continue;
      return entry;
    }
  }
  return null;
}

function headingYaw(bot, target) {
  if (!bot || !bot.entity || !bot.entity.position) return 0;
  if (!target || !target.position) return bot.entity.yaw;
  const dx = Math.floor(target.position.x) + 0.5 - bot.entity.position.x;
  const dz = Math.floor(target.position.z) + 0.5 - bot.entity.position.z;
  if (Math.abs(dx) < 0.25 && Math.abs(dz) < 0.25) return bot.entity.yaw;
  return Math.atan2(-dx, dz);
}

// Arah jalan normal memutar bot supaya tidak menabrak blok. Kalau semua arah
// terhalang blok yang masih bisa dilompati, tetap lurus/offset dan biarkan walk()
// melompat, bukan langsung menghindar/menetap.
function chooseWalkYaw(bot, target, options = {}) {
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const jumpOpts = { scanDistance, logs: options.logs, ignore: options.ignore };
  const safeYaw = target ? chooseYawToward(bot, target, options) : mining.chooseYaw(bot, { scanDistance });
  if (safeYaw !== null && safeYaw !== undefined) return safeYaw;

  const desired = headingYaw(bot, target);
  if (!mining.hazardAhead(bot, desired, { scanDistance }) && jumpObstacleAhead(bot, desired, jumpOpts)) {
    return desired;
  }
  const offsets = target ? TOWARD_OFFSETS : STEER_OFFSETS;
  for (const offset of offsets) {
    const yaw = desired + offset;
    if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
    if (jumpObstacleAhead(bot, yaw, jumpOpts)) return yaw;
  }
  return null;
}

function planForagingStep(bot, options = {}) {
  if (!bot || !bot.entity) return { action: 'wait' };
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const hazard = mining.hazardAtFeet(bot) || mining.hazardAhead(bot, bot.entity.yaw, { scanDistance });
  if (hazard) return { action: 'evade', hazard };
  const target = findLogTarget(bot, options);
  if (target) return { action: 'chop', target };
  const radius = Math.floor(Number(options.searchRadius) || 0);
  if (radius > 0) {
    const nearby = findNearbyLogs(bot, {
      radius,
      maxLogs: options.maxTreeLogs,
      logs: options.logs,
      ignore: options.ignore
    });
    if (nearby.length) {
      const yaw = chooseYawToward(bot, nearby[0], {
        scanDistance,
        logs: options.logs,
        ignore: options.ignore
      });
      if (yaw !== null) return { action: 'approach', yaw, target: nearby[0] };
    }
  }
  const yaw = chooseWalkYaw(bot, null, { scanDistance, logs: options.logs, ignore: options.ignore });
  if (yaw === null) return { action: 'evade', hazard: null };
  return { action: 'walk', yaw };
}

function duration(value, fallback, minimum) {
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum ? number : fallback;
}

function attachForaging(bot, config, logger, hooks = {}) {
  const settings = (config && config.foraging) || {};
  const log = logger || { debug() {}, info() {}, warn() {}, success() {}, error() {} };
  const hook = (name) => (typeof hooks[name] === 'function' ? hooks[name] : () => false);
  const combatBusy = hook('combatBusy');
  const fishingBusy = hook('fishingBusy');
  const farmBusy = hook('farmBusy');
  const miningBusy = hook('miningBusy');
  const archeryBusy = hook('archeryBusy');

  const extraNames = Array.isArray(settings.axeNames) ? settings.axeNames.map(String) : [];
  const extraLogs = Array.isArray(settings.logs) ? settings.logs.map(String) : [];
  const ignore = Array.isArray(settings.ignore) ? settings.ignore.map(String) : [];
  const reach = Math.max(1, duration(settings.reach, 3.2, 1));
  const scanDistance = Math.min(3, Math.max(0.5, duration(settings.scanDistance, 1.05, 0.5)));
  const loopMs = Math.max(80, duration(settings.loopMs, 250, 1));
  const stepMs = Math.max(50, duration(settings.stepMs, 300, 1));
  const evadeStepMs = Math.max(50, duration(settings.evadeStepMs, 160, 1));
  const evadeRadius = Math.min(10, Math.max(1, Math.floor(duration(settings.evadeRadius, 5, 1))));
  const evadeRetryMs = Math.max(200, duration(settings.evadeRetryMs, 1500, 1));
  const equipRetryMs = Math.max(200, duration(settings.equipRetryMs, 1500, 1));
  const noAxeRetryMs = Math.max(500, duration(settings.noAxeRetryMs, 5000, 1));
  const chopFailRetryMs = Math.max(200, duration(settings.chopFailRetryMs, 1500, 1));
  const maxLogsPerCycle = Math.max(0, Math.floor(duration(settings.maxLogsPerCycle, 0, 0)));
  const betweenCycleMs = Math.max(0, duration(settings.betweenCycleMs, 400, 0));
  const lateralScan = settings.lateralScan !== false;
  const searchRadius = Math.min(16, Math.max(0, Math.floor(duration(settings.searchRadius, 8, 0))));
  const maxTreeLogs = Math.max(1, Math.floor(duration(settings.maxTreeLogs, 64, 1)));
  const treeScanMs = Math.max(100, duration(settings.treeScanMs, 500, 1));
  const unreachableRetryMs = Math.max(200, duration(settings.unreachableRetryMs, 5000, 1));
  const jumpWhenBlocked = settings.jumpWhenBlocked !== false;
  const jumpCooldownMs = Math.max(200, duration(settings.jumpCooldownMs, 450, 1));
  const jumpMs = Math.max(50, duration(settings.jumpMs, 320, 1));
  const controlTickMs = Math.max(stepMs, loopMs + 80);
  const controlEvadeMs = Math.max(evadeStepMs, loopMs + 80);

  const stats = {
    logs: 0,
    walks: 0,
    jumps: 0,
    evasions: 0,
    equips: 0,
    chopFails: 0,
    unreachable: 0,
    lastLog: null,
    lastActionAt: 0,
    lastEvadeAt: 0,
    lastError: null
  };

  let enabled = settings.enabled === true;
  let started = false;
  let working = false;
  let phase = 'idle';
  let state = 'SEARCH_TREE';
  let loopTimer = null;
  let controlTimer = null;
  let jumpTimer = null;
  let nextJumpAt = 0;
  let lastJumpAt = 0;
  let nextActionAt = 0;
  let nextEquipAt = 0;
  let lastEquipAt = 0;
  let lastAxe = null;
  let heldAxe = null;
  let cycleLogs = 0;
  let evadeTarget = null;
  let evadeYaw = null;
  let evadeStuck = 0;
  let lastSpot = null;
  let lastLogAt = 0;
  let logQueue = [];
  let nextTreeScanAt = 0;
  let currentLog = null;
  const skippedLogs = new Map();
  let lastWalkSpot = null;
  let walkStuck = 0;
  let collectTarget = null;
  let collectUntil = 0;
  const reported = new Set();
  const DROP_ENTITY_NAMES = new Set(['item', 'Item', 'item_stack']);

  function isDropEntity(entity) {
    if (!entity || !entity.position) return false;
    const name = entity.name || entity.displayName;
    return typeof name === 'string' && DROP_ENTITY_NAMES.has(name);
  }

  function listDrops(radius) {
    const maxDistance = Math.max(1, Number(radius) || 6);
    if (!bot || !bot.entities || !bot.entity) return [];
    const origin = bot.entity.position;
    const drops = [];
    for (const entity of Object.values(bot.entities)) {
      if (!isDropEntity(entity)) continue;
      const distance = origin.distanceTo(entity.position);
      if (distance > maxDistance) continue;
      drops.push({ entity, distance });
    }
    drops.sort((a, b) => a.distance - b.distance);
    return drops;
  }

  const SAFE_BREAK_OBSTACLES = new Set([
    'dirt', 'coarse_dirt', 'rooted_dirt', 'grass_block', 'podzol', 'mycelium',
    'sand', 'red_sand', 'gravel', 'snow', 'snow_block',
    'cobweb', 'vine', 'cave_vines', 'cave_vines_plant', 'weeping_vines', 'twisting_vines',
    'oak_leaves', 'spruce_leaves', 'birch_leaves', 'jungle_leaves', 'acacia_leaves', 'dark_oak_leaves',
    'mangrove_leaves', 'cherry_leaves', 'pale_oak_leaves', 'azalea_leaves', 'flowering_azalea_leaves',
    'fern', 'large_fern', 'short_grass', 'tall_grass', 'grass', 'dead_bush', 'seagrass', 'tall_seagrass',
    'dandelion', 'poppy', 'blue_orchid', 'allium', 'azure_bluet', 'oxeye_daisy', 'cornflower', 'lily_of_the_valley',
    'sunflower', 'lilac', 'rose_bush', 'peony', 'pink_petals',
    'brown_mushroom', 'red_mushroom', 'moss_carpet', 'moss_block'
  ]);

  function canBreakObstacle(block) {
    if (!block || !block.name) return false;
    const name = mining.normalizeName(block.name);
    const airNames = new Set(['air', 'cave_air', 'void_air']);
    if (!name || mining.isHazardBlock(name) || airNames.has(name)) return false;
    if (block.boundingBox === 'empty') return false;
    if (isLog(name, { logs: extraLogs, ignore })) return true;
    if (SAFE_BREAK_OBSTACLES.has(name)) return true;
    if (name.endsWith('_leaves')) return true;
    if (name.endsWith('_sapling')) return true;
    return false;
  }

  function findPathObstacle(bot, yaw, options = {}) {
    if (!bot || !bot.entity || !bot.entity.position) return null;
    const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
    const entries = mining.blocksAhead(bot, yaw, { scanDistance, lateral: [0] });
    for (const entry of entries) {
      const block = entry.block;
      if (!block || !block.name) continue;
      if (mining.isHazardBlock(block.name)) continue;
      if (block.boundingBox === 'empty' || mining.isWalkableBlock(block)) continue;
      return { block, position: entry.position };
    }
    return null;
  }

  function schedule(fn, ms) {
    return setTimeout(() => fn(), ms);
  }

  function report(key, level, message) {
    if (reported.has(key)) return;
    reported.add(key);
    stats.lastError = level === 'debug' ? null : message;
    log[level](message);
  }

  function releaseControls() {
    if (controlTimer) {
      clearTimeout(controlTimer);
      controlTimer = null;
    }
    if (jumpTimer) {
      clearTimeout(jumpTimer);
      jumpTimer = null;
    }
    if (!bot || typeof bot.setControlState !== 'function') return;
    for (const state of ['forward', 'sprint', 'jump']) {
      try {
        bot.setControlState(state, false);
      } catch {
        /* bot sudah ditutup */
      }
    }
  }

  function jumpOnce() {
    if (!jumpWhenBlocked || !bot || !bot.entity || !bot.entity.position) return false;
    if (bot.entity.onGround === false) return false;
    const now = Date.now();
    if (now < nextJumpAt) return false;
    nextJumpAt = now + jumpCooldownMs;
    lastJumpAt = now;
    if (jumpTimer) {
      clearTimeout(jumpTimer);
      jumpTimer = null;
    }
    try {
      bot.setControlState('jump', true);
    } catch {
      return false;
    }
    stats.jumps += 1;
    stats.lastActionAt = now;
    jumpTimer = schedule(() => {
      jumpTimer = null;
      try {
        bot.setControlState('jump', false);
      } catch {
        /* bot sudah ditutup */
      }
    }, jumpMs);
    if (jumpTimer.unref) jumpTimer.unref();
    return true;
  }

  function maybeJump(yaw) {
    if (!jumpWhenBlocked) return false;
    const obstacle = jumpObstacleAhead(bot, yaw, {
      scanDistance,
      logs: extraLogs,
      ignore
    });
    return obstacle ? jumpOnce() : false;
  }

  function yielding() {
    try {
      return combatBusy() === true || fishingBusy() === true || farmBusy() === true
        || miningBusy() === true || archeryBusy() === true;
    } catch {
      return false;
    }
  }

  function busy() {
    return working || phase === 'chop' || phase === 'evade' || phase === 'obstacle';
  }

  function validLog(entry) {
    if (!entry || !entry.position) return false;
    const block = bot.blockAt(entry.position);
    return Boolean(block && isLog(block, { logs: extraLogs, ignore }));
  }

  // Log yang tidak bisa dicapai (misalnya batang terlalu tinggi atau tertutup
  // blok) ditunda dulu supaya bot tidak diam di tempatnya selamanya.
  function skipLog(entry, delayMs, retryMs) {
    if (!entry || !entry.position) return;
    const retry = Math.max(unreachableRetryMs, Number(retryMs) || 0);
    skippedLogs.set(logKey(entry.position), Date.now() + retry);
    stats.unreachable += 1;
    currentLog = null;
    walkStuck = 0;
    lastWalkSpot = null;
    releaseControls();
    phase = 'idle';
    const wait = delayMs === undefined ? Math.max(loopMs, 200) : Math.max(loopMs, delayMs);
    nextActionAt = Date.now() + wait;
  }

  function scanTrees() {
    if (searchRadius <= 0 || Date.now() < nextTreeScanAt) return;
    nextTreeScanAt = Date.now() + treeScanMs;
    const now = Date.now();
    for (const [key, until] of skippedLogs) {
      if (until <= now) skippedLogs.delete(key);
    }
    logQueue = findNearbyLogs(bot, {
      radius: searchRadius,
      maxLogs: maxTreeLogs,
      logs: extraLogs,
      ignore
    }).filter((entry) => !skippedLogs.has(logKey(entry.position)));
  }

  function nextTreeLog() {
    while (logQueue.length) {
      const entry = logQueue.shift();
      if (!validLog(entry)) continue;
      const until = skippedLogs.get(logKey(entry.position));
      if (until && Date.now() < until) continue;
      currentLog = entry;
      return entry;
    }
    // Habis satu area: scan lagi segera, jadi pohon berikutnya tidak menunggu
    // sampai jeda scan biasa lewat.
    nextTreeScanAt = 0;
    currentLog = null;
    return null;
  }

  function heldIsAxe() {
    const held = bot && bot.heldItem;
    if (held && typeof held === 'object') return isAxe(held, extraNames);
    if (held === undefined && heldAxe && Date.now() - lastEquipAt < equipRetryMs) return true;
    return false;
  }

  // Bot tidak boleh bergerak sebelum kapak dipegang. Kalau tidak ada kapak,
  // fitur hanya menunggu dan mencoba lagi nanti (fitur lain tetap bisa jalan).
  function ensureAxe() {
    if (Date.now() < nextEquipAt) return false;
    if (heldIsAxe()) {
      reported.delete('no-axe');
      return true;
    }
    const item = findAxe(bot, { names: extraNames });
    if (!item) {
      report('no-axe', 'warn', 'kapak tidak ada di inventory, auto-foraging menunggu');
      nextEquipAt = Date.now() + noAxeRetryMs;
      return false;
    }
    reported.delete('no-axe');
    lastEquipAt = Date.now();
    lastAxe = item;
    working = true;
    Promise.resolve()
      .then(() => bot.equip(item.item || item, 'hand'))
      .then(() => {
        heldAxe = item.name;
        stats.equips += 1;
        stats.lastError = null;
        log.info(`pegang ${item.name} untuk auto-foraging`);
      })
      .catch((err) => {
        heldAxe = null;
        nextEquipAt = Date.now() + equipRetryMs;
        report(`equip-${err.message}`, 'warn', `gagal memegang kapak: ${err.message}`);
      })
      .finally(() => {
        working = false;
      });
    return false;
  }

  function breakObstacle(obstacle, targetEntry) {
    if (!obstacle || !obstacle.block) return;
    const block = obstacle.block;
    const target = block.position || obstacle.position;
    phase = 'obstacle';
    state = 'HANDLE_OBSTACLE';
    nextActionAt = Date.now() + loopMs;
    working = true;
    Promise.resolve()
      .then(() => bot.lookAt(target.offset(0.5, 0.5, 0.5), true))
      .then(() => {
        const current = bot.blockAt(target);
        const airNames = new Set(['air', 'cave_air', 'void_air']);
        if (!current || airNames.has(mining.normalizeName(current.name)) || current.boundingBox === 'empty') return false;
        if (!canBreakObstacle(current)) return 'unbreakable';
        if (bot.entity.position.distanceTo(target) > reach + 0.5) return 'far';
        return Promise.resolve(bot.dig(block));
      })
      .then((result) => {
        if (result === 'unbreakable' || result === 'far') {
          if (targetEntry) skipLog(targetEntry);
          else nextActionAt = Date.now() + Math.max(loopMs, 300);
          return;
        }
        stats.lastActionAt = Date.now();
        stats.lastError = null;
        nextTreeScanAt = 0;
      })
      .catch((err) => {
        report(`obstacle-${err.message}`, 'warn', `gagal menghancurkan penghalang ${block.name}: ${err.message}`);
        if (targetEntry) skipLog(targetEntry, 800);
        else nextActionAt = Date.now() + 800;
      })
      .finally(() => {
        working = false;
        if (phase === 'obstacle') phase = 'idle';
      });
  }

  function chop(entry) {
    const target = entry.block.position || entry.position;
    phase = 'chop';
    state = 'CHOP';
    nextActionAt = Date.now() + loopMs;
    working = true;
    Promise.resolve()
      .then(() => bot.lookAt(target.offset(0.5, 0.5, 0.5), true))
      .then(() => {
        const current = bot.blockAt(target);
        if (!current || current.name !== entry.block.name) return false;
        if (bot.entity.position.distanceTo(target) > reach + 0.5) return false;
        return Promise.resolve(bot.dig(entry.block));
      })
      .then((done) => {
        if (done === false) {
          skipLog(entry);
          return;
        }
        stats.logs += 1;
        cycleLogs += 1;
        stats.lastLog = entry.block.name;
        stats.lastError = null;
        stats.lastActionAt = Date.now();
        nextTreeScanAt = 0;
        logQueue = [];
        currentLog = null;
        collectUntil = Date.now() + 2000;
        state = 'COLLECT_ITEM';
        const now = Date.now();
        if (stats.logs === 1 || now - lastLogAt > 15000) {
          lastLogAt = now;
          log.info(`foraging menebang ${entry.block.name} di ${target.floored()} (total ${stats.logs} kayu)`);
        }
      })
      .catch((err) => {
        stats.chopFails += 1;
        report(`chop-${err.message}`, 'warn', `gagal menebang ${entry.block.name}: ${err.message}`);
        skipLog(entry, chopFailRetryMs);
      })
      .finally(() => {
        phase = 'idle';
        working = false;
        currentLog = null;
      });
  }

  function walk(yaw, target) {
    const position = bot.entity.position;
    if (lastWalkSpot && lastWalkSpot.distanceTo(position) > 0.05) walkStuck = 0;
    else walkStuck += 1;
    lastWalkSpot = new Vec3(position.x, position.y, position.z);
    const obstacle = jumpObstacleAhead(bot, yaw, { scanDistance, logs: extraLogs, ignore });
    if (walkStuck >= WALK_STUCK_LIMIT) {
      walkStuck = 0;
      lastWalkSpot = null;
      if (obstacle) {
        const jumped = jumpOnce();
        // Kalau lompat masih cooldown/berjalan, jangan skip: coba lagi tick berikutnya.
        if (!jumped && !jumpTimer && Date.now() >= nextJumpAt && bot.entity && bot.entity.onGround !== false) {
          if (target) {
            skipLog(target);
            return;
          }
          yaw += Math.PI / 2;
          if (mining.hazardAhead(bot, yaw, { scanDistance }) || !mining.safeStep(bot, yaw, { scanDistance })) {
            yaw = bot.entity.yaw + Math.PI;
          }
        }
      } else {
        const pathObstacle = findPathObstacle(bot, yaw, { scanDistance });
        if (pathObstacle && canBreakObstacle(pathObstacle.block)) {
          breakObstacle(pathObstacle, target);
          return;
        }
        const jumped = jumpOnce();
        if (!jumped && !jumpTimer && Date.now() >= nextJumpAt && bot.entity && bot.entity.onGround !== false) {
          if (target) {
            skipLog(target);
            return;
          }
          yaw += Math.PI / 2;
          if (mining.hazardAhead(bot, yaw, { scanDistance }) || !mining.safeStep(bot, yaw, { scanDistance })) {
            yaw = bot.entity.yaw + Math.PI;
          }
        }
      }
    } else if (obstacle) {
      jumpOnce();
    }
    phase = 'walk';
    stats.walks += 1;
    stats.lastActionAt = Date.now();
    void bot.look(yaw, bot.entity.pitch || 0, true);
    bot.setControlState('forward', true);
    if (settings.sprint === true) bot.setControlState('sprint', true);
    nextActionAt = Date.now() + loopMs;
    if (controlTimer) clearTimeout(controlTimer);
    controlTimer = schedule(() => {
      controlTimer = null;
      releaseControls();
      if (phase === 'walk') phase = 'idle';
    }, controlTickMs);
  }

  function finishEvade(retryMs) {
    releaseControls();
    evadeTarget = null;
    walkStuck = 0;
    lastWalkSpot = null;
    phase = 'idle';
    nextActionAt = Date.now() + (retryMs === undefined ? Math.max(loopMs, betweenCycleMs) : retryMs);
    if (evadeYaw !== null && bot.entity && !mining.hazardAhead(bot, evadeYaw, { scanDistance })) {
      void bot.look(evadeYaw, bot.entity.pitch || 0, true);
    }
    evadeYaw = null;
    log.info('kembali mencari kayu dari tempat aman');
  }

  function beginEvade(hazard) {
    releaseControls();
    const spot = mining.findSafeSpot(bot, {
      radius: evadeRadius,
      hazard,
      yaw: bot.entity.yaw
    });
    if (!spot) {
      report('no-safe', 'warn', 'bahaya terdeteksi, tapi tidak ada tempat aman di sekitar');
      phase = 'idle';
      nextActionAt = Date.now() + evadeRetryMs;
      return;
    }
    reported.delete('no-safe');
    reported.delete('evade-stuck');
    evadeTarget = spot.position;
    evadeYaw = bot.entity.yaw;
    evadeStuck = 0;
    lastSpot = null;
    phase = 'evade';
    stats.evasions += 1;
    stats.lastEvadeAt = Date.now();
    stats.lastError = null;
    log.warn(
      `${hazard && hazard.lava ? 'lava' : 'bahaya'} di depan, menghindar ke ` +
      `(${spot.position.x.toFixed(0)}, ${spot.position.y.toFixed(0)}, ${spot.position.z.toFixed(0)})`
    );
  }

  function stepEvade() {
    if (!bot.entity || !evadeTarget) {
      phase = 'idle';
      return;
    }
    const position = bot.entity.position;
    const gap = Math.hypot(position.x - evadeTarget.x, position.z - evadeTarget.z);
    if (gap < 0.8 || Math.abs(position.y - evadeTarget.y) > 1.5) {
      finishEvade();
      return;
    }
    const delta = evadeTarget.minus(position);
    const base = Math.atan2(-delta.x, delta.z);
    let chosen = null;
    for (const offset of STEER_OFFSETS) {
      const yaw = base + offset;
      if (mining.hazardAhead(bot, yaw, { scanDistance })) continue;
      if (!mining.safeStep(bot, yaw, { scanDistance })) continue;
      chosen = yaw;
      break;
    }
    if (chosen === null) {
      report('evade-stuck', 'warn', 'semua arah menjauh dari bahaya terhalang, coba lagi nanti');
      finishEvade(evadeRetryMs);
      return;
    }
    void bot.look(chosen, bot.entity.pitch || 0, true);
    maybeJump(chosen);
    bot.setControlState('forward', true);
    const moved = lastSpot && lastSpot.distanceTo(position) > 0.05;
    evadeStuck = moved ? 0 : evadeStuck + 1;
    lastSpot = new Vec3(position.x, position.y, position.z);
    if (evadeStuck > 12) {
      report('evade-stuck', 'warn', 'bot macet saat menghindar, coba rute lain nanti');
      finishEvade(evadeRetryMs);
      return;
    }
    nextActionAt = Date.now() + loopMs;
    if (controlTimer) clearTimeout(controlTimer);
    controlTimer = schedule(() => {
      controlTimer = null;
      releaseControls();
      if (phase === 'evade') phase = 'evade';
    }, controlEvadeMs);
  }

  function tick() {
    if (!started) return;
    try {
      if (!enabled || !bot.entity || yielding()) {
        if (phase !== 'idle') phase = 'idle';
        releaseControls();
      } else if (Date.now() >= nextActionAt && !working) {
        const airborne = bot.entity.onGround === false
          && !bot.entity.isInWater
          && !bot.entity.isInLava
          && !jumpTimer
          && (Date.now() - lastJumpAt) > 900;
        if (airborne) {
          releaseControls();
          if (phase !== 'idle') phase = 'idle';
          nextActionAt = Date.now() + loopMs;
        } else if (phase === 'evade') {
          stepEvade();
        } else {
          const hazard = mining.hazardAtFeet(bot) || mining.hazardAhead(bot, bot.entity.yaw, { scanDistance });
          if (hazard) {
            beginEvade(hazard);
          } else if (!ensureAxe()) {
            // Menunggu kapak atau proses equip selesai.
          } else if (maxLogsPerCycle > 0 && cycleLogs >= maxLogsPerCycle) {
            cycleLogs = 0;
            nextActionAt = Date.now() + betweenCycleMs;
          } else {
            if (state === 'COLLECT_ITEM') {
              if (Date.now() > collectUntil) {
                state = 'SEARCH_TREE';
                collectTarget = null;
              } else {
                const drop = listDrops(6)[0];
                if (!drop) {
                  state = 'SEARCH_TREE';
                  collectTarget = null;
                } else if (drop.distance < 1.2) {
                  releaseControls();
                  phase = 'collect';
                  nextActionAt = Date.now() + loopMs;
                  // biarkan pickup otomatis saat berjalan lewat
                  const yaw = Math.atan2(
                    -(drop.entity.position.x - bot.entity.position.x),
                    drop.entity.position.z - bot.entity.position.z
                  );
                  void bot.look(yaw, 0, true);
                  bot.setControlState('forward', true);
                  if (controlTimer) clearTimeout(controlTimer);
                  controlTimer = schedule(() => {
                    controlTimer = null;
                    releaseControls();
                    if (phase === 'collect') phase = 'idle';
                  }, controlTickMs);
                  return;
                } else {
                  phase = 'collect';
                  const yaw = Math.atan2(
                    -(drop.entity.position.x - bot.entity.position.x),
                    drop.entity.position.z - bot.entity.position.z
                  );
                  walk(yaw);
                  return;
                }
              }
            }

            const options = { scanDistance, reach, lateralScan, logs: extraLogs, ignore };
            const ahead = findLogTarget(bot, options);
            let entry = null;
            if (ahead && !skippedLogs.has(logKey(ahead.position))) {
              // Log tepat di depan tetap dipotong lebih dulu (tanpa menunggu scan).
              entry = ahead;
            } else {
              entry = currentLog;
              if (entry && !validLog(entry)) {
                currentLog = null;
                entry = null;
              }
              if (!entry) entry = nextTreeLog();
              if (!entry) {
                scanTrees();
                entry = nextTreeLog();
              }
            }
            if (!entry) {
              // Coba scan trees dulu sebelum dianggap stuck
              scanTrees();
              const freshEntry = nextTreeLog();
              if (freshEntry) {
                entry = freshEntry;
              } else {
                state = 'SEARCH_TREE';
                // Pastikan yaw valid sebelum mencari arah jalan
                if (!Number.isFinite(bot.entity.yaw)) bot.entity.yaw = 0;
                const yaw = chooseWalkYaw(bot, null, { scanDistance, logs: extraLogs, ignore });
                if (yaw === null) {
                  releaseControls();
                  phase = 'idle';
                  const turn = bot.entity.yaw + Math.PI / 2;
                  try { void bot.look(turn, 0, true); } catch { /* ignore */ }
                  nextActionAt = Date.now() + Math.max(loopMs, 400);
                } else {
                  walk(yaw);
                }
              }
            } else if (bot.entity.position.distanceTo(entry.position) <= reach + 0.5) {
              chop({ block: bot.blockAt(entry.position), position: entry.position });
            } else {
              const horizontal = Math.hypot(
                Math.floor(entry.position.x) + 0.5 - bot.entity.position.x,
                Math.floor(entry.position.z) + 0.5 - bot.entity.position.z
              );
              const above = Math.floor(entry.position.y) - Math.floor(bot.entity.position.y);
              if (horizontal < 1.2 && above > 2) {
                // Batang terlalu tinggi untuk dijangkau dari tanah: lanjut ke log lain.
                skipLog(entry, undefined, 15000);
              } else {
                state = 'MOVE_TO_TREE';
                // Pastikan entry position valid
                if (!entry.position || !Number.isFinite(entry.position.x) || !Number.isFinite(entry.position.z)) {
                  skipLog(entry);
                } else {
                  // `let` (bukan `const`): fallback di bawah perlu mengganti yaw.
                  // Sebelumnya assignment ke `const` melempar TypeError saat semua
                  // arah dianggap tidak aman, lalu tick masuk catch dan bot diam.
                  let yaw = chooseWalkYaw(bot, entry, { scanDistance, logs: extraLogs, ignore });
                  if (yaw === null) {
                    // Coba langsung menghadap ke arah target dan coba lompat
                    state = 'HANDLE_OBSTACLE';
                    const desired = headingYaw(bot, entry);
                    const obstacle = findPathObstacle(bot, desired, { scanDistance });
                    if (obstacle && canBreakObstacle(obstacle.block)) {
                      breakObstacle(obstacle, entry);
                    } else if (obstacle) {
                      report(`blocked-${obstacle.block.name}`, 'warn', `jalur ke ${entry.block.name} terhalang ${obstacle.block.name}, cari pohon lain`);
                      skipLog(entry);
                    } else {
                      // Tidak ada rintangan terdeteksi. Lebih baik jalan ke arah aman
                      // dulu daripada langsung melangkah ke jurang; kalau semua arah
                      // tidak aman, baru pakai prediksi arah pohon asal bukan bahaya.
                      yaw = mining.chooseYaw(bot, { scanDistance });
                      if (yaw === null) {
                        const predictedYaw = Math.atan2(
                          -(Math.floor(entry.position.x) + 0.5 - bot.entity.position.x),
                          Math.floor(entry.position.z) + 0.5 - bot.entity.position.z
                        );
                        if (!mining.hazardAhead(bot, predictedYaw, { scanDistance })) yaw = predictedYaw;
                        else {
                          skipLog(entry);
                          return; // Keluar dari tick, coba lagi nanti
                        }
                      }
                    }
                  }
                  if (yaw !== null) {
                    walk(yaw, entry);
                  }
                }
              }
            }
          }
        }
      }
    } catch (err) {
      stats.lastError = `kesalahan auto-foraging: ${err.message}`;
      log.warn(stats.lastError);
      phase = 'idle';
      releaseControls();
      nextActionAt = Date.now() + Math.max(1000, loopMs * 4);
    } finally {
      if (started) loopTimer = schedule(tick, loopMs);
    }
  }

  function start(force) {
    if (started) return;
    if (!enabled && !force) return;
    enabled = true;
    started = true;
    nextActionAt = Date.now();
    log.info(
      'auto-foraging aktif: cari kapak, jalan ke arah pohon, tebang semua log di sekitar lalu lanjut ke pohon berikutnya' +
      (jumpWhenBlocked ? ', lompat kalau jalan terhalang blok' : '') +
      (extraLogs.length ? ` (tambahan: ${extraLogs.join(', ')})` : '')
    );
    loopTimer = schedule(tick, loopMs);
  }

  function stop() {
    started = false;
    enabled = false;
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
    releaseControls();
    phase = 'idle';
    working = false;
    evadeTarget = null;
    evadeYaw = null;
    logQueue = [];
    currentLog = null;
    skippedLogs.clear();
    walkStuck = 0;
    lastWalkSpot = null;
    nextJumpAt = 0;
  }

  function status() {
    return {
      enabled,
      running: started,
      busy: busy(),
      phase,
      state,
      axe: heldAxe || (lastAxe && lastAxe.name) || null,
      logs: stats.logs,
      logsFilter: extraLogs.length ? extraLogs : [...LOG_BLOCKS],
      ignore,
      queued: logQueue.length,
      stats: { ...stats }
    };
  }

  if (bot && bot.entity && bot.entity.position) start();
  else if (bot && typeof bot.once === 'function') bot.once('spawn', () => start());

  return {
    stats,
    start,
    stop,
    status,
    busy,
    setEnabled(value) {
      if (value) start(true);
      else stop();
    },
    get enabled() { return enabled; },
    get phase() { return phase; }
  };
}

module.exports = {
  attachForaging,
  findAxe,
  isAxe,
  axeScore,
  isLog,
  findLogTarget,
  findNearbyLogs,
  chooseYawToward,
  chooseWalkYaw,
  jumpObstacleAhead,
  isJumpObstacle,
  logKey,
  planForagingStep,
  LOG_BLOCKS,
  DEFAULT_AXE_NAMES
};
