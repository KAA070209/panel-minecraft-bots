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
  const yaw = Number.isFinite(options.yaw) ? options.yaw : bot.entity.yaw;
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

function planForagingStep(bot, options = {}) {
  if (!bot || !bot.entity) return { action: 'wait' };
  const scanDistance = Math.max(0.5, Number(options.scanDistance) || 1.05);
  const hazard = mining.hazardAtFeet(bot) || mining.hazardAhead(bot, bot.entity.yaw, { scanDistance });
  if (hazard) return { action: 'evade', hazard };
  const target = findLogTarget(bot, options);
  if (target) return { action: 'chop', target };
  const yaw = mining.chooseYaw(bot, { scanDistance });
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

  const stats = {
    logs: 0,
    walks: 0,
    evasions: 0,
    equips: 0,
    chopFails: 0,
    lastLog: null,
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
  let lastAxe = null;
  let heldAxe = null;
  let cycleLogs = 0;
  let evadeTarget = null;
  let evadeYaw = null;
  let evadeStuck = 0;
  let lastSpot = null;
  let lastLogAt = 0;
  const reported = new Set();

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
        || miningBusy() === true || archeryBusy() === true;
    } catch {
      return false;
    }
  }

  function busy() {
    return working || phase === 'chop' || phase === 'evade';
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

  function chop(entry) {
    const target = entry.block.position || entry.position;
    phase = 'chop';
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
        stats.logs += 1;
        cycleLogs += 1;
        stats.lastLog = entry.block.name;
        stats.lastError = null;
        stats.lastActionAt = Date.now();
        const now = Date.now();
        if (stats.logs === 1 || now - lastLogAt > 15000) {
          lastLogAt = now;
          log.info(`foraging menebang ${entry.block.name} di ${target.floored()} (total ${stats.logs} kayu)`);
        }
      })
      .catch((err) => {
        stats.chopFails += 1;
        nextActionAt = Date.now() + chopFailRetryMs;
        report(`chop-${err.message}`, 'warn', `gagal menebang ${entry.block.name}: ${err.message}`);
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
    bot.setControlState('forward', true);
    const moved = lastSpot && lastSpot.distanceTo(position) > 0.05;
    evadeStuck = moved ? 0 : evadeStuck + 1;
    lastSpot = new Vec3(position.x, position.y, position.z);
    if (evadeStuck > 12) {
      report('evade-stuck', 'warn', 'bot macet saat menghindar, coba rute lain nanti');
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
          const hazard = mining.hazardAtFeet(bot) || mining.hazardAhead(bot, bot.entity.yaw, { scanDistance });
          if (hazard) {
            beginEvade(hazard);
          } else if (!ensureAxe()) {
            // Menunggu kapak atau proses equip selesai.
          } else if (maxLogsPerCycle > 0 && cycleLogs >= maxLogsPerCycle) {
            cycleLogs = 0;
            nextActionAt = Date.now() + betweenCycleMs;
          } else {
            const plan = planForagingStep(bot, { scanDistance, reach, lateralScan, logs: extraLogs, ignore });
            if (plan.action === 'evade') beginEvade(plan.hazard);
            else if (plan.action === 'chop') chop(plan.target);
            else if (plan.action === 'walk') walk(plan.yaw);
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
      'auto-foraging aktif: cari kapak di inventory, jalan mencari batang kayu lalu menebangnya' +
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
  }

  function status() {
    return {
      enabled,
      running: started,
      busy: busy(),
      phase,
      axe: heldAxe || (lastAxe && lastAxe.name) || null,
      logs: stats.logs,
      logsFilter: extraLogs.length ? extraLogs : [...LOG_BLOCKS],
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
  attachForaging,
  findAxe,
  isAxe,
  axeScore,
  isLog,
  findLogTarget,
  planForagingStep,
  LOG_BLOCKS,
  DEFAULT_AXE_NAMES
};
