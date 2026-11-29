'use strict';

const { Vec3 } = require('vec3');

const AIR_BLOCKS = new Set(['air', 'cave_air', 'void_air']);
const LAVA_BLOCKS = new Set(['lava', 'flowing_lava', 'magma_block']);
const FLUID_BLOCKS = new Set(['water', 'flowing_water', 'lava', 'flowing_lava', 'bubble_column']);
const HAZARD_BLOCKS = new Set([
  ...LAVA_BLOCKS,
  'fire', 'soul_fire', 'campfire', 'soul_campfire', 'cactus', 'powder_snow',
  'sweet_berry_bush', 'wither_rose', 'pointed_dripstone',
  'end_portal', 'nether_portal', 'end_gateway'
]);
// Blok yang memang tidak bisa dipecah dengan alat apa pun. Dig continuer hanya
// membuang waktu (dan sering bikin bot diam di depan tembok selamanya).
const UNBREAKABLE_BLOCKS = new Set([
  'bedrock', 'barrier', 'command_block', 'repeating_command_block', 'chain_command_block',
  'structure_block', 'structure_void', 'end_portal', 'end_gateway', 'nether_portal'
]);

const PICKAXE_TIERS = [
  { prefix: 'wooden_', label: 'wooden' },
  { prefix: 'wood_', label: 'wooden' },
  { prefix: 'stone_', label: 'stone' },
  { prefix: 'golden_', label: 'golden' },
  { prefix: 'gold_', label: 'golden' },
  { prefix: 'iron_', label: 'iron' },
  { prefix: 'diamond_', label: 'diamond' },
  { prefix: 'netherite_', label: 'netherite' }
];
const DEFAULT_PICKAXE_NAMES = ['pickaxe', 'beliung', 'pick'];

// Tanaman dan benda tipis tidak menghalangi langkah, tapi blok padat iya.
const THIN_BLOCKS = new Set([
  'grass', 'short_grass', 'tall_grass', 'fern', 'dead_bush', 'dandelion', 'poppy',
  'carrots', 'potatoes', 'wheat', 'beetroots', 'nether_wart', 'sweet_berry_bush',
  'vine', 'snow', 'torch', 'wall_torch', 'rail', 'powered_rail', 'redstone_wire',
  'tripwire', 'string', 'bamboo', 'sugar_cane', 'kelp', 'sapling'
]);

const STEER_OFFSETS = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, Math.PI / 2, -Math.PI / 2, Math.PI];

function normalizeName(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/^minecraft:/, '')
    .trim();
}

function nameMatches(name, tokens) {
  const value = normalizeName(name);
  if (!value) return false;
  return tokens.some((token) => {
    if (!token) return false;
    return value === token || value.endsWith(`_${token}`) || value.includes(token);
  });
}

function pickaxeTokens(extraNames = []) {
  return [...DEFAULT_PICKAXE_NAMES, ...extraNames.map(normalizeName)].filter(Boolean);
}

function isPickaxe(item, extraNames = []) {
  if (!item) return false;
  const labels = [item.name, item.displayName, item.customName].filter(Boolean).map(normalizeName);
  if (!labels.length) return false;
  return nameMatches(labels.join(' '), pickaxeTokens(extraNames));
}

function pickaxeScore(name) {
  const value = normalizeName(name);
  const index = PICKAXE_TIERS.findIndex((tier) => value.startsWith(tier.prefix));
  return index < 0 ? 1 : index + 2;
}

// Cari beliung di seluruh inventory. Tier tertinggi yang dipakai, slot hotbar
// jadi penentu kalau tiernya sama supaya bot tidak perlu terlalu sering equip.
function findPickaxe(bot, options = {}) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return null;
  const extra = Array.isArray(options.names) ? options.names.map(String) : [];
  let best = null;
  for (const item of bot.inventory.items()) {
    if (!isPickaxe(item, extra)) continue;
    if (Number(item.count) === 0) continue;
    const score = pickaxeScore(item.name);
    const slot = Number(item.slot);
    const hotbar = slot >= 9 && slot <= 17 ? 1 : 0;
    if (!best || score > best.score || (score === best.score && hotbar > best.hotbar)) {
      best = { item, score, hotbar };
    }
  }
  return best ? best.item : null;
}

function isLavaBlock(name) {
  return LAVA_BLOCKS.has(normalizeName(name));
}

function isHazardBlock(name) {
  return HAZARD_BLOCKS.has(normalizeName(name));
}

function isAirBlock(name) {
  return AIR_BLOCKS.has(normalizeName(name));
}

function isWalkableBlock(block) {
  if (!block || !block.name) return false;
  const name = normalizeName(block.name);
  if (HAZARD_BLOCKS.has(name) || FLUID_BLOCKS.has(name) || UNBREAKABLE_BLOCKS.has(name)) return false;
  if (block.boundingBox === 'block') return false;
  if (block.boundingBox === 'empty' || isAirBlock(name)) return true;
  return THIN_BLOCKS.has(name);
}

function isGroundBlock(block) {
  if (!block || !block.name) return false;
  const name = normalizeName(block.name);
  if (HAZARD_BLOCKS.has(name) || FLUID_BLOCKS.has(name) || isAirBlock(name)) return false;
  return block.boundingBox !== 'empty';
}

// Blok yang boleh dipecah: bukan udara, cairan, bahaya, atau blok kebal. Daftar
// only/ignore dari config dipakai sebagai pembatas tambahan.
function isMineable(block, options = {}) {
  if (!block || !block.name) return false;
  const name = normalizeName(block.name);
  if (!name || isAirBlock(name) || HAZARD_BLOCKS.has(name) || UNBREAKABLE_BLOCKS.has(name)) return false;
  const only = (Array.isArray(options.only) ? options.only : []).map(normalizeName).filter(Boolean);
  const ignore = (Array.isArray(options.ignore) ? options.ignore : []).map(normalizeName).filter(Boolean);
  if (only.length && !nameMatches(name, only)) return false;
  if (ignore.length && nameMatches(name, ignore)) return false;
  return true;
}

function forwardVector(yaw, distance = 1) {
  return new Vec3(-Math.sin(yaw) * distance, 0, Math.cos(yaw) * distance);
}

// Blok sejauh `scanDistance` di depan bot, pada tinggi kaki dan kepala. Offset
// samping dipakai supaya bot juga melihat blok yang sedikit miring dari arahnya.
function blocksAhead(bot, yaw, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return [];
  const distance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const lateral = Array.isArray(options.lateral) ? options.lateral : [0];
  const forward = forwardVector(yaw, distance);
  const rightX = Math.cos(yaw);
  const rightZ = Math.sin(yaw);
  const base = bot.entity.position;
  const out = [];
  for (const side of lateral) {
    for (const dy of [0, 1]) {
      const position = new Vec3(
        base.x + forward.x + rightX * side,
        Math.floor(base.y) + dy,
        base.z + forward.z + rightZ * side
      );
      let block = null;
      try {
        block = bot.blockAt(position);
      } catch {
        block = null;
      }
      out.push({ block, position, side, dy });
    }
  }
  return out;
}

function hazardAtFeet(bot) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return null;
  const position = bot.entity.position.floored();
  const block = bot.blockAt(position);
  if (!block || !isHazardBlock(block.name)) return null;
  return { block, position, name: block.name, lava: isLavaBlock(block.name) };
}

// Cek lava/api di depan sebelum bot melangkah atau menggali. Pakai dua jarak
// dan tiga lajur (kiri/tengah/kanan) supaya lava di sudut tidak terlewat.
function hazardAhead(bot, yaw, options = {}) {
  if (!bot || !bot.entity) return null;
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const distances = [scanDistance * 0.5, scanDistance];
  for (const distance of distances) {
    for (const entry of blocksAhead(bot, yaw, { scanDistance: distance, lateral: [-0.5, 0, 0.5] })) {
      if (entry.block && isHazardBlock(entry.block.name)) {
        return { ...entry, lava: isLavaBlock(entry.block.name) };
      }
    }
  }
  return null;
}

function safeStand(bot, x, y, z) {
  const blockAt = (dy) => bot.blockAt(new Vec3(x, y + dy, z));
  const below = blockAt(-1);
  const feet = blockAt(0);
  const head = blockAt(1);
  if (!isGroundBlock(below)) return false;
  if (!isWalkableBlock(feet) || !isWalkableBlock(head)) return false;
  return true;
}

// Tempat aman untuk menghindar: lantai padat, badan/kepala lega, tidak ada lava
// di sekitar, dan sedekat mungkin dengan arah mining semula. Bot tidak pernah
// memilih posisinya sendiri sebagai tujuan (itu yang bikin "menghindar" diam).
function findSafeSpot(bot, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return null;
  const base = bot.entity.position.floored();
  const radius = Math.min(10, Math.max(1, Math.floor(Number(options.radius) || 5)));
  const hazard = options.hazard && options.hazard.position ? options.hazard.position : null;
  const yaw = Number.isFinite(options.yaw) ? options.yaw : bot.entity.yaw;
  const forward = forwardVector(yaw, 1);
  const candidates = [];
  let relaxed = null;
  for (let ring = 1; ring <= radius; ring += 1) {
    for (let dx = -ring; dx <= ring; dx += 1) {
      for (let dz = -ring; dz <= ring; dz += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const x = base.x + dx;
        const z = base.z + dz;
        if (!safeStand(bot, x, base.y, z)) continue;
        const away = hazard
          ? Math.hypot(x + 0.5 - hazard.x, z + 0.5 - hazard.z)
          : Infinity;
        if (away < 1.5) continue;
        let nearHazard = 0;
        for (let hx = -1; hx <= 1; hx += 1) {
          for (let hz = -1; hz <= 1; hz += 1) {
            const block = bot.blockAt(new Vec3(x + hx, base.y, z + hz));
            if (block && isHazardBlock(block.name)) nearHazard += 1;
          }
        }
        const progress = dx * forward.x + dz * forward.z;
        const distance = Math.hypot(dx, dz);
        const score = progress - distance * 0.35 + Math.min(away, 6) * 0.25;
        const spot = { position: new Vec3(x + 0.5, base.y, z + 0.5), distance, score };
        if (nearHazard === 0) candidates.push(spot);
        else if (!relaxed || score > relaxed.score) relaxed = spot;
      }
    }
  }
  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }
  return relaxed;
}

function safeStep(bot, yaw, options = {}) {
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  for (const entry of blocksAhead(bot, yaw, { scanDistance, lateral: [0, -0.4, 0.4] })) {
    if (!entry.block || !isWalkableBlock(entry.block)) return false;
  }
  const forward = forwardVector(yaw, scanDistance);
  const below = bot.blockAt(new Vec3(
    bot.entity.position.x + forward.x,
    Math.floor(bot.entity.position.y) - 1,
    bot.entity.position.z + forward.z
  ));
  return isGroundBlock(below);
}

function chooseYaw(bot, options = {}) {
  if (!bot || !bot.entity) return null;
  const base = bot.entity.yaw;
  for (const offset of STEER_OFFSETS) {
    const yaw = base + offset;
    if (hazardAhead(bot, yaw, options)) continue;
    if (safeStep(bot, yaw, options)) return yaw;
  }
  return null;
}

function findMineTarget(bot, options = {}) {
  if (!bot || !bot.entity) return null;
  const yaw = Number.isFinite(options.yaw) ? options.yaw : bot.entity.yaw;
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const reach = Math.max(1, Number(options.reach) || 3.2);
  const lateral = options.lateralScan === false ? [0] : [-0.5, 0, 0.5];
  const entries = blocksAhead(bot, yaw, { scanDistance, lateral });
  for (const entry of entries) {
    if (!isMineable(entry.block, { only: options.only, ignore: options.ignore })) continue;
    if (bot.entity.position.distanceTo(entry.position) > reach + 0.5) continue;
    return entry;
  }
  return null;
}

// Keputusan satu langkah: bahaya lebih prioritas daripada blok, dan blok lebih
// prioritas daripada jalan. Fungsi ini sengaja murni supaya bisa diuji tanpa
// menunggu timer.
function planMiningStep(bot, options = {}) {
  if (!bot || !bot.entity) return { action: 'wait' };
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const hazard = hazardAtFeet(bot) || hazardAhead(bot, bot.entity.yaw, { scanDistance });
  if (hazard) return { action: 'evade', hazard };
  const target = findMineTarget(bot, options);
  if (target) return { action: 'dig', target };
  const yaw = chooseYaw(bot, { scanDistance });
  if (yaw === null) return { action: 'evade', hazard: null };
  return { action: 'walk', yaw };
}

function duration(value, fallback, minimum) {
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum ? number : fallback;
}

function attachMining(bot, config, logger, hooks = {}) {
  const settings = (config && config.mining) || {};
  const log = logger || { debug() {}, info() {}, warn() {}, success() {}, error() {} };
  const combatBusy = typeof hooks.combatBusy === 'function' ? hooks.combatBusy : () => false;
  const fishingBusy = typeof hooks.fishingBusy === 'function' ? hooks.fishingBusy : () => false;
  const farmBusy = typeof hooks.farmBusy === 'function' ? hooks.farmBusy : () => false;
  const archeryBusy = typeof hooks.archeryBusy === 'function' ? hooks.archeryBusy : () => false;
  const foragingBusy = typeof hooks.foragingBusy === 'function' ? hooks.foragingBusy : () => false;

  const extraNames = Array.isArray(settings.pickaxeNames) ? settings.pickaxeNames.map(String) : [];
  const only = Array.isArray(settings.only) ? settings.only.map(String) : [];
  const ignore = Array.isArray(settings.ignore) ? settings.ignore.map(String) : [];
  const reach = Math.max(1, duration(settings.reach, 3.2, 1));
  const scanDistance = Math.min(3, Math.max(0.5, duration(settings.scanDistance, 1.05, 0.5)));
  const loopMs = Math.max(80, duration(settings.loopMs, 250, 1));
  const stepMs = Math.max(50, duration(settings.stepMs, 300, 1));
  const evadeStepMs = Math.max(50, duration(settings.evadeStepMs, 160, 1));
  const evadeRadius = Math.min(10, Math.max(1, Math.floor(duration(settings.evadeRadius, 5, 1))));
  const evadeRetryMs = Math.max(200, duration(settings.evadeRetryMs, 1500, 1));
  const equipRetryMs = Math.max(200, duration(settings.equipRetryMs, 1500, 1));
  const noPickaxeRetryMs = Math.max(500, duration(settings.noPickaxeRetryMs, 5000, 1));
  const digFailRetryMs = Math.max(200, duration(settings.digFailRetryMs, 1500, 1));
  const maxBlocksPerCycle = Math.max(0, Math.floor(duration(settings.maxBlocksPerCycle, 0, 0)));
  const betweenCycleMs = Math.max(0, duration(settings.betweenCycleMs, 400, 0));
  const lateralScan = settings.lateralScan !== false;

  const stats = {
    blocks: 0,
    walks: 0,
    evasions: 0,
    equips: 0,
    digFails: 0,
    lastBlock: null,
    lastActionAt: 0,
    lastEvadeAt: 0,
    lastError: null
  };

  let enabled = settings.enabled === true;
  let started = false;
  let working = false;
  let phase = 'idle';
  let loopTimer = null;
  let controlTimer = null;
  let nextActionAt = 0;
  let nextEquipAt = 0;
  let lastEquipAt = 0;
  let lastPickaxe = null;
  let heldPickaxe = null;
  let cycleBlocks = 0;
  let evadeTarget = null;
  let evadeYaw = null;
  let evadeStuck = 0;
  let lastSpot = null;
  let lastLogAt = 0;
  const reported = new Set();

  function schedule(fn, ms) {
    const timer = setTimeout(() => fn(), ms);
    return timer;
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
    if (!bot || typeof bot.setControlState !== 'function') return;
    for (const state of ['forward', 'sprint']) {
      try {
        bot.setControlState(state, false);
      } catch {
        /* bot sudah ditutup */
      }
    }
  }

  function yielding() {
    try {
      return combatBusy() === true || fishingBusy() === true || farmBusy() === true
        || archeryBusy() === true || foragingBusy() === true;
    } catch {
      return false;
    }
  }

  function busy() {
    return working || phase === 'dig' || phase === 'evade';
  }

  function heldIsPickaxe() {
    const held = bot && bot.heldItem;
    if (held && typeof held === 'object') return isPickaxe(held, extraNames);
    if (held === undefined && heldPickaxe && Date.now() - lastEquipAt < equipRetryMs) return true;
    return false;
  }

  // Bot tidak boleh bergerak sebelum beliung dipegang. Kalau tidak ada beliung,
  // fitur hanya menunggu (fitur lain tetap bisa jalan) dan mencoba lagi nanti.
  function ensurePickaxe() {
    if (Date.now() < nextEquipAt) return false;
    if (heldIsPickaxe()) {
      reported.delete('no-pickaxe');
      return true;
    }
    const item = findPickaxe(bot, { names: extraNames });
    if (!item) {
      report('no-pickaxe', 'warn', 'beliung tidak ada di inventory, auto-mining menunggu');
      nextEquipAt = Date.now() + noPickaxeRetryMs;
      return false;
    }
    reported.delete('no-pickaxe');
    lastEquipAt = Date.now();
    lastPickaxe = item;
    working = true;
    Promise.resolve()
      .then(() => bot.equip(item.item || item, 'hand'))
      .then(() => {
        heldPickaxe = item.name;
        stats.equips += 1;
        stats.lastError = null;
        log.info(`pegang ${item.name} untuk auto-mining`);
      })
      .catch((err) => {
        heldPickaxe = null;
        nextEquipAt = Date.now() + equipRetryMs;
        report(`equip-${err.message}`, 'warn', `gagal memegang beliung: ${err.message}`);
      })
      .finally(() => {
        working = false;
      });
    return false;
  }

  function dig(entry) {
    const target = entry.block.position || entry.position;
    phase = 'dig';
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
        if (done === false) return;
        stats.blocks += 1;
        cycleBlocks += 1;
        stats.lastBlock = entry.block.name;
        stats.lastError = null;
        stats.lastActionAt = Date.now();
        const now = Date.now();
        if (stats.blocks === 1 || now - lastLogAt > 15000) {
          lastLogAt = now;
          log.info(`mining ${entry.block.name} di ${target.floored()} (total ${stats.blocks} blok)`);
        }
      })
      .catch((err) => {
        stats.digFails += 1;
        nextActionAt = Date.now() + digFailRetryMs;
        report(`dig-${err.message}`, 'warn', `gagal memecah ${entry.block.name}: ${err.message}`);
      })
      .finally(() => {
        phase = 'idle';
        working = false;
      });
  }

  function walk(yaw) {
    phase = 'walk';
    stats.walks += 1;
    stats.lastActionAt = Date.now();
    void bot.look(yaw, bot.entity.pitch || 0, true);
    bot.setControlState('forward', true);
    if (settings.sprint === true) bot.setControlState('sprint', true);
    nextActionAt = Date.now() + stepMs;
    if (controlTimer) clearTimeout(controlTimer);
    controlTimer = schedule(() => {
      controlTimer = null;
      releaseControls();
      if (phase === 'walk') phase = 'idle';
    }, stepMs);
  }

  function finishEvade(retryMs) {
    releaseControls();
    evadeTarget = null;
    phase = 'idle';
    nextActionAt = Date.now() + (retryMs === undefined ? Math.max(loopMs, betweenCycleMs) : retryMs);
    // Kembali ke arah semula kalau arah itu sudah aman, supaya bot lanjut
    // mining di jalur yang sama setelah menghindar.
    if (evadeYaw !== null && bot.entity && !hazardAhead(bot, evadeYaw, { scanDistance })) {
      void bot.look(evadeYaw, bot.entity.pitch || 0, true);
    }
    evadeYaw = null;
    log.info('kembali mining dari tempat aman');
  }

  function beginEvade(hazard) {
    releaseControls();
    const spot = findSafeSpot(bot, {
      radius: evadeRadius,
      hazard,
      yaw: bot.entity.yaw
    });
    if (!spot) {
      report('no-safe', 'warn', 'lava/blok berbahaya terdeteksi, tapi tidak ada tempat aman di sekitar');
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
      if (hazardAhead(bot, yaw, { scanDistance })) continue;
      if (!safeStep(bot, yaw, { scanDistance })) continue;
      chosen = yaw;
      break;
    }
    if (chosen === null) {
      report('evade-stuck', 'warn', 'semua arah menjauh dari lava terhalang, coba lagi nanti');
      finishEvade(evadeRetryMs);
      return;
    }
    void bot.look(chosen, bot.entity.pitch || 0, true);
    bot.setControlState('forward', true);
    const moved = lastSpot && lastSpot.distanceTo(position) > 0.05;
    evadeStuck = moved ? 0 : evadeStuck + 1;
    lastSpot = new Vec3(position.x, position.y, position.z);
    if (evadeStuck > 12) {
      report('evade-stuck', 'warn', 'bot macet saat menghindar dari lava, coba rute lain nanti');
      finishEvade(evadeRetryMs);
      return;
    }
    nextActionAt = Date.now() + evadeStepMs;
    if (controlTimer) clearTimeout(controlTimer);
    controlTimer = schedule(() => {
      controlTimer = null;
      releaseControls();
      if (phase === 'evade') phase = 'evade';
    }, evadeStepMs);
  }

  function tick() {
    if (!started) return;
    try {
      if (!enabled || !bot.entity || yielding()) {
        if (phase !== 'idle') phase = 'idle';
        releaseControls();
      } else if (Date.now() >= nextActionAt && !working) {
        if (phase === 'evade') {
          stepEvade();
        } else {
          const hazard = hazardAtFeet(bot) || hazardAhead(bot, bot.entity.yaw, { scanDistance });
          if (hazard) {
            beginEvade(hazard);
          } else if (!ensurePickaxe()) {
            // Menunggu beliung atau proses equip selesai.
          } else if (maxBlocksPerCycle > 0 && cycleBlocks >= maxBlocksPerCycle) {
            cycleBlocks = 0;
            nextActionAt = Date.now() + betweenCycleMs;
          } else {
            const plan = planMiningStep(bot, { scanDistance, reach, lateralScan, only, ignore });
            if (plan.action === 'evade') beginEvade(plan.hazard);
            else if (plan.action === 'dig') dig(plan.target);
            else if (plan.action === 'walk') walk(plan.yaw);
          }
        }
      }
    } catch (err) {
      stats.lastError = `kesalahan auto-mining: ${err.message}`;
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
      `auto-mining aktif: cari beliung di inventory, pecah blok di depan` +
      `${only.length ? ` (hanya ${only.join(', ')})` : ''}, hindari lava otomatis`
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
  }

  function status() {
    return {
      enabled,
      running: started,
      busy: busy(),
      phase,
      pickaxe: heldPickaxe || (lastPickaxe && lastPickaxe.name) || null,
      blocks: stats.blocks,
      only,
      ignore,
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
  attachMining,
  findPickaxe,
  isPickaxe,
  pickaxeScore,
  isLavaBlock,
  isHazardBlock,
  isMineable,
  isGroundBlock,
  isWalkableBlock,
  forwardVector,
  blocksAhead,
  hazardAhead,
  hazardAtFeet,
  findSafeSpot,
  findMineTarget,
  planMiningStep,
  safeStep,
  chooseYaw,
  normalizeName,
  LAVA_BLOCKS,
  HAZARD_BLOCKS,
  UNBREAKABLE_BLOCKS
};
