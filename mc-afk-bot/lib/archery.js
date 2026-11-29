'use strict';

const {
  findNearestTarget,
  isHostile,
  isIncapacitated,
  entityKind,
  distanceTo
} = require('./combat');

// Mirip fishing: item bisa dikenali dari nama registry, displayName, atau
// customName supaya bow dari mod/server kustom tetap terbaca.
const DEFAULT_BOW_NAMES = ['bow', 'busur', 'arc'];
const DEFAULT_ARROW_NAMES = ['arrow', 'spectral_arrow', 'tipped_arrow', 'panah', 'anak_panah'];

const DEFAULT_AIM_HEIGHT = 1.15;
const DEFAULT_CHARGE_MS = 950;
const DEFAULT_SHOT_DELAY_MS = 450;
const DEFAULT_ARROW_SPEED = 42;
const DEFAULT_GRAVITY = 20;
const DEFAULT_MAX_LIFT = 1.2;
const DEFAULT_LOOP_MS = 250;

const MIN_CHARGE_MS = 100;
const MAX_CHARGE_MS = 5000;
const MIN_SHOT_DELAY_MS = 100;
const MAX_SHOT_DELAY_MS = 10000;

function normalizeName(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/^minecraft[:_]/, '')
    .replace(/[\s-]+/g, '_');
}

function matchesName(item, names) {
  if (!item) return false;
  const labels = [item.name, item.displayName, item.customName]
    .filter(Boolean)
    .map(normalizeName)
    .filter(Boolean);
  if (!labels.length) return false;
  return names.some((name) => labels.some((label) => label === name || label.endsWith(`_${name}`)));
}

function isBow(item, extraNames = []) {
  const names = [...DEFAULT_BOW_NAMES, ...extraNames.map(String)].map(normalizeName).filter(Boolean);
  return matchesName(item, names);
}

function isArrow(item, extraNames = []) {
  const names = [...DEFAULT_ARROW_NAMES, ...extraNames.map(String)].map(normalizeName).filter(Boolean);
  return matchesName(item, names);
}

function inHotbar(item, bot) {
  const slot = Number(item && item.slot);
  if (!Number.isFinite(slot)) return false;
  const start = bot && bot.inventory && Number(bot.inventory.hotbarStart);
  if (Number.isFinite(start)) return slot >= start;
  // Dummy bot / versi lama: terima hotbar 0-8, 9-17, dan 36-44.
  return (slot >= 0 && slot <= 8) || (slot >= 9 && slot <= 17) || (slot >= 36 && slot <= 44);
}

function findBow(bot, options = {}) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return null;
  const names = Array.isArray(options.names) ? options.names.map(String) : [];
  const bows = bot.inventory.items().filter((item) => isBow(item, names));
  if (!bows.length) return null;
  return bows.find((item) => inHotbar(item, bot)) || bows[0];
}

function findArrows(bot, options = {}) {
  const empty = { item: null, count: 0 };
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return empty;
  const names = Array.isArray(options.names) ? options.names.map(String) : [];
  let best = empty;
  for (const item of bot.inventory.items()) {
    if (!isArrow(item, names)) continue;
    const count = Number(item.count);
    if (!Number.isFinite(count) || count <= 0) continue;
    if (count > best.count) best = { item, count };
  }
  return best;
}

function duration(value, fallback, min, max) {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, raw));
}

function chargeMs(settings = {}) {
  return duration(settings.chargeMs, DEFAULT_CHARGE_MS, MIN_CHARGE_MS, MAX_CHARGE_MS);
}

function shotDelayMs(settings = {}) {
  return duration(settings.shotDelayMs, DEFAULT_SHOT_DELAY_MS, MIN_SHOT_DELAY_MS, MAX_SHOT_DELAY_MS);
}

function heightOf(entity) {
  return entity && typeof entity.height === 'number' && entity.height > 0 ? entity.height : 1.8;
}

// Panah jatuh selama terbang, jadi bidikan lurus kena di bawah mob pada jarak
// jauh. Koreksi kecil ini mengangkat crosshair sesuai estimasi waktu tempuh.
function aimPoint(bot, entity, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || !entity || !entity.position) return null;
  const height = heightOf(entity);
  const raw = Number(options.aimHeight);
  const wanted = Number.isFinite(raw) ? raw : DEFAULT_AIM_HEIGHT;
  // Jangan pernah bidik di atas hitbox, termasuk setelah koreksi jatuh panah.
  const maxAim = Math.max(0.05, height - 0.1);
  const base = Math.max(0.05, Math.min(wanted, maxAim));
  const point = entity.position.offset(0, base, 0);
  if (options.dropCompensation === false) return point;

  const eye = bot.entity.position.offset(0, bot.entity.eyeHeight || 1.62, 0);
  const flat = Math.hypot(point.x - eye.x, point.z - eye.z);
  const speed = duration(options.arrowSpeed, DEFAULT_ARROW_SPEED, 5, 100);
  const gravity = duration(options.gravity, DEFAULT_GRAVITY, 0, 50);
  const liftMax = duration(options.maxLift, DEFAULT_MAX_LIFT, 0, 3);
  const flight = flat / speed;
  point.y = Math.min(point.y + Math.min(0.5 * gravity * flight * flight, liftMax), entity.position.y + maxAim);
  return point;
}

function attachArchery(bot, config, logger, hooks = {}) {
  const settings = { ...((config && config.archery) || {}) };
  const log = logger || { debug() {}, info() {}, warn() {}, success() {} };
  const yieldBusy = typeof hooks.yieldBusy === 'function' ? hooks.yieldBusy : () => false;
  const bowNames = Array.isArray(settings.bowNames) ? settings.bowNames.map(String) : [];
  const arrowNames = Array.isArray(settings.arrowNames) ? settings.arrowNames.map(String) : [];
  const requireArrows = settings.requireArrows !== false
    && settings.requireArrows !== '0'
    && settings.requireArrows !== 'false';
  const standStill = settings.standStill !== false;
  const loopMs = duration(settings.loopMs, DEFAULT_LOOP_MS, 100, 5000);
  const equipRetryMs = duration(settings.equipRetryMs, 1200, 200, 10000);
  const range = Math.max(1, Number(settings.range) || 16);

  const stats = {
    shots: 0,
    kills: 0,
    targets: 0,
    equips: 0,
    lastTarget: null,
    lastShotAt: 0,
    action: 'idle',
    distance: null,
    bow: null,
    arrows: 0,
    lastError: null
  };

  let started = false;
  let currentId = null;
  let charging = false;
  let chargeStart = 0;
  let chargeTarget = null;
  let releasePending = false;
  let releaseArmed = false;
  let nextShotAt = 0;
  let loopTimer = null;
  let equipPending = false;
  let lastEquipAt = 0;
  let cachedBow = null;
  let cachedArrows = 0;
  let announcedTarget = false;
  const reported = new Set();

  function report(key, level, message) {
    if (reported.has(key)) return;
    reported.add(key);
    stats.lastError = level === 'debug' ? null : message;
    log[level](message);
  }

  function yielding() {
    try {
      return yieldBusy() === true;
    } catch {
      return false;
    }
  }

  function clearMovement() {
    if (!standStill) return;
    try {
      bot.stop('forward');
      bot.stop('back');
      bot.stop('sprint');
    } catch {
      /* bot sudah tertutup */
    }
  }

  function aimAt(point) {
    if (!point) return;
    try {
      void bot.lookAt(point, true);
    } catch {
      /* bot sudah tertutup */
    }
  }

  function cancelCharge(release = true) {
    if (!charging) return;
    charging = false;
    chargeStart = 0;
    chargeTarget = null;
    releasePending = false;
    releaseArmed = false;
    if (release) {
      try {
        bot.deactivateItem();
      } catch {
        /* bot sudah tertutup */
      }
    }
  }

  function forgetTarget() {
    if (currentId === null) return;
    currentId = null;
    announcedTarget = false;
    cancelCharge(true);
    clearMovement();
  }

  function refreshInventory() {
    cachedBow = findBow(bot, { names: bowNames });
    const arrows = findArrows(bot, { names: arrowNames });
    cachedArrows = arrows.count;
    stats.bow = cachedBow ? cachedBow.name || cachedBow.displayName || 'bow' : null;
    stats.arrows = cachedArrows;
    return { bow: cachedBow, arrows };
  }

  function bowHeld() {
    return isBow(bot && bot.heldItem, bowNames);
  }

  function equipBow(now) {
    if (bowHeld()) return true;
    if (equipPending || now - lastEquipAt < equipRetryMs) return false;
    if (!cachedBow) {
      report('no-bow', 'warn', 'bow tidak ada di inventory, auto-archery menunggu');
      return false;
    }
    reported.delete('no-bow');
    lastEquipAt = now;
    equipPending = true;
    try {
      const pending = bot.equip(cachedBow.item || cachedBow, 'hand');
      Promise.resolve(pending)
        .then(() => {
          stats.bow = cachedBow.name || cachedBow.displayName || 'bow';
          stats.equips += 1;
          stats.lastError = null;
          log.info(`pegang ${stats.bow} untuk auto-archery`);
        })
        .catch((err) => {
          stats.lastError = `gagal pegang bow: ${err.message}`;
          report(`equip-${err.message}`, 'warn', stats.lastError);
        })
        .finally(() => {
          equipPending = false;
        });
    } catch (err) {
      equipPending = false;
      stats.lastError = `gagal pegang bow: ${err.message}`;
      report(`equip-${err.message}`, 'warn', stats.lastError);
    }
    return false;
  }

  function targetOptions() {
    return {
      range,
      whitelist: settings.whitelist,
      ignore: settings.ignore,
      attackPlayers: settings.attackPlayers
    };
  }

  function findTarget() {
    if (!bot || !bot.entities) return null;
    const options = targetOptions();
    if (currentId !== null) {
      const held = bot.entities[currentId];
      if (held && held !== bot.entity && isHostile(held, options)) {
        const distance = distanceTo(bot.entity.position, held.position);
        if (distance <= range * 1.25) {
          return { entity: held, kind: entityKind(held), distance };
        }
      }
    }
    return findNearestTarget(bot, options);
  }

  function finishShot(target) {
    if (!started || !charging) return;
    if (isIncapacitated(bot)) {
      cancelCharge(false);
      return;
    }
    const now = Date.now();
    try {
      bot.deactivateItem();
    } catch (err) {
      stats.lastError = `gagal melepas panah: ${err.message}`;
      cancelCharge(false);
      return;
    }
    charging = false;
    chargeStart = 0;
    chargeTarget = null;
    releasePending = false;
    releaseArmed = false;
    stats.shots += 1;
    stats.lastShotAt = now;
    if (target) stats.lastTarget = target.kind || entityKind(target.entity) || stats.lastTarget;
    nextShotAt = now + shotDelayMs(settings);
    const name = target ? target.kind || 'target' : 'target';
    const id = target && target.entity ? `#${target.entity.id} ` : '';
    log.info(`[${bot.username || 'bot'}] SHOOT -> ${name} ${id}bow=${stats.bow || '?'} (total ${stats.shots})`);
  }

  // Paket look dikirim physics tick, jadi tembakan dilepas di tick berikutnya
  // (setImmediate setelah tick berjalan) supaya server memakai arah yang baru.
  function onPhysicsTick() {
    if (!started || !charging || !releasePending) return;
    releasePending = false;
    releaseArmed = true;
    setImmediate(() => {
      if (!releaseArmed) return;
      releaseArmed = false;
      finishShot(chargeTarget);
    });
  }

  function onEntityDead(entity) {
    if (currentId === null) return;
    if (entity && entity.id !== undefined && entity.id !== currentId) return;
    stats.kills += 1;
    stats.lastTarget = entityKind(entity) || stats.lastTarget;
    log.success(`mob kena panah: ${stats.lastTarget || '?'} (total ${stats.kills})`);
    forgetTarget();
  }

  function onEntityGone(entity) {
    if (currentId !== null && entity && entity.id === currentId) forgetTarget();
  }

  function onDeath() {
    cancelCharge(false);
    forgetTarget();
    cachedBow = null;
    stats.bow = null;
  }

  function onRespawn() {
    cancelCharge(false);
    currentId = null;
    announcedTarget = false;
    chargeStart = 0;
    nextShotAt = 0;
    lastEquipAt = 0;
    equipPending = false;
    cachedBow = null;
    stats.bow = null;
    clearMovement();
  }

  function tick() {
    if (!started || !bot.entity) return;
    if (yielding()) {
      cancelCharge(true);
      forgetTarget();
      clearMovement();
      stats.action = 'yield';
      return;
    }
    if (isIncapacitated(bot)) {
      cancelCharge(false);
      clearMovement();
      stats.action = 'idle';
      return;
    }

    const now = Date.now();
    refreshInventory();
    if (!cachedBow || !equipBow(now)) {
      // Equip butuh beberapa klik window; tembakan pertama baru jalan setelah
      // bow benar-benar di tangan, bukan saat inventory masih berubah.
      if (!bowHeld()) {
        cancelCharge(true);
        clearMovement();
        stats.action = 'equip';
        return;
      }
    }
    reported.delete('no-bow');
    if (!bowHeld()) {
      cancelCharge(true);
      clearMovement();
      stats.action = 'equip';
      return;
    }

    if (requireArrows && cachedArrows <= 0) {
      report('no-arrow', 'warn', 'panah tidak ada di inventory, auto-archery menunggu');
      cancelCharge(true);
      clearMovement();
      stats.action = 'no-arrow';
      return;
    }
    reported.delete('no-arrow');
    stats.lastError = null;

    const target = findTarget();
    if (!target) {
      forgetTarget();
      stats.action = 'idle';
      stats.distance = null;
      return;
    }

    if (target.entity.id !== currentId) {
      currentId = target.entity.id;
      stats.targets += 1;
      announcedTarget = false;
      log.info(`target panah baru: ${target.kind} pada jarak ${target.distance.toFixed(1)}`);
    }
    stats.distance = Number(target.distance.toFixed(1));
    if (!announcedTarget) {
      announcedTarget = true;
      log.info(`membidik ${target.kind} #${target.entity.id} dengan ${stats.bow || 'bow'}`);
    }
    clearMovement();

    const point = aimPoint(bot, target.entity, settings) || target.entity.position;
    // Arah terus diperbarui selama menarik bow: mob bisa jalan saat charge.
    aimAt(point);

    if (!charging) {
      if (now < nextShotAt) {
        stats.action = 'wait';
        return;
      }
      chargeTarget = { entity: target.entity, kind: target.kind };
      chargeStart = now;
      charging = true;
      try {
        bot.activateItem();
      } catch (err) {
        charging = false;
        chargeTarget = null;
        stats.lastError = `gagal menarik bow: ${err.message}`;
        report(`charge-${err.message}`, 'warn', stats.lastError);
        return;
      }
      stats.action = 'charge';
      return;
    }

    chargeTarget = { entity: target.entity, kind: target.kind };
    stats.action = 'charge';
    if (now - chargeStart < chargeMs(settings)) return;
    // Tunggu physics tick berikutnya supaya rotasi terkirim lebih dulu.
    aimAt(point);
    releasePending = true;
  }

  function loop() {
    if (!started) return;
    try {
      tick();
    } catch (err) {
      log.debug(`tick archery gagal: ${err.message}`);
    }
    loopTimer = setTimeout(loop, loopMs);
    if (loopTimer.unref) loopTimer.unref();
  }

  function start(force) {
    if (started) return;
    if (!settings.enabled && !force) return;
    started = true;
    releaseArmed = false;
    refreshInventory();
    bot.on('entityDead', onEntityDead);
    bot.on('entityGone', onEntityGone);
    bot.on('death', onDeath);
    bot.on('spawn', onRespawn);
    bot.on('physicsTick', onPhysicsTick);
    loop();
    log.info(
      `auto-archery aktif (cari mob sampai ${range} blok, bow di inventory dipegang otomatis, ` +
      `tarik ${chargeMs(settings)} ms, jeda ${shotDelayMs(settings)} ms` +
      `${requireArrows ? ', butuh panah' : ''})`
    );
  }

  function stop() {
    started = false;
    cancelCharge(true);
    currentId = null;
    announcedTarget = false;
    releasePending = false;
    releaseArmed = false;
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
    try {
      bot.removeListener('entityDead', onEntityDead);
      bot.removeListener('entityGone', onEntityGone);
      bot.removeListener('death', onDeath);
      bot.removeListener('spawn', onRespawn);
      bot.removeListener('physicsTick', onPhysicsTick);
    } catch {
      /* bot sudah tertutup */
    }
    equipPending = false;
    nextShotAt = 0;
    stats.action = 'idle';
    stats.distance = null;
    clearMovement();
  }

  function setEnabled(value) {
    if (value) start(true);
    else stop();
  }

  function status() {
    return {
      enabled: started,
      active: started && Boolean(cachedBow) && (!requireArrows || cachedArrows > 0),
      busy: started && currentId !== null,
      bow: stats.bow,
      held: bowHeld(),
      arrows: cachedArrows,
      action: stats.action,
      distance: stats.distance,
      stats: { ...stats }
    };
  }

  return {
    stats,
    start,
    stop,
    tick,
    setEnabled,
    status,
    get enabled() { return started; },
    // combat/farm/fishing/mining melihat flag ini untuk mengosongkan tangan.
    get active() { return started && Boolean(cachedBow) && (!requireArrows || cachedArrows > 0); },
    get busy() { return started && currentId !== null; },
    get targetId() { return currentId; },
    get weapon() { return bowHeld() ? stats.bow || 'bow' : null; }
  };
}

module.exports = {
  attachArchery,
  isBow,
  isArrow,
  findBow,
  findArrows,
  aimPoint,
  chargeMs,
  shotDelayMs,
  DEFAULT_BOW_NAMES,
  DEFAULT_ARROW_NAMES
};
