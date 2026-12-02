'use strict';

const ALCHEMY_FOODS = ['golden_apple', 'enchanted_golden_apple'];

function normalizeName(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/^minecraft:/, '')
    .trim();
}

function normalizeItemList(items, fallback = ALCHEMY_FOODS) {
  const source = Array.isArray(items) && items.length ? items : fallback;
  const out = [];
  for (const item of source) {
    const name = normalizeName(item);
    if (!name || out.includes(name)) continue;
    out.push(name);
  }
  return out.length ? out : [...fallback];
}

function findAlchemyFood(bot, items = ALCHEMY_FOODS) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return null;
  const wanted = normalizeItemList(items);
  const priority = new Map(wanted.map((name, index) => [name, index]));
  let best = null;
  for (const item of bot.inventory.items()) {
    if (!item || Number(item.count) <= 0) continue;
    const name = normalizeName(item.name);
    if (!priority.has(name)) continue;
    const rank = priority.get(name);
    if (!best || rank < best.rank) best = { item, rank };
  }
  return best ? best.item : null;
}

function countAlchemyFood(bot, items = ALCHEMY_FOODS) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return 0;
  const wanted = new Set(normalizeItemList(items));
  let total = 0;
  for (const item of bot.inventory.items()) {
    if (!item || Number(item.count) <= 0) continue;
    if (wanted.has(normalizeName(item.name))) total += Number(item.count) || 0;
  }
  return total;
}

function attachAlchemy(bot, config, logger, hooks = {}) {
  const settings = (config && config.alchemy) || {};
  const log = logger || { debug() {}, info() {}, warn() {}, success() {}, error() {} };
  const combatBusy = typeof hooks.combatBusy === 'function' ? hooks.combatBusy : () => false;
  const archeryBusy = typeof hooks.archeryBusy === 'function' ? hooks.archeryBusy : () => false;
  const fishingBusy = typeof hooks.fishingBusy === 'function' ? hooks.fishingBusy : () => false;
  const farmBusy = typeof hooks.farmBusy === 'function' ? hooks.farmBusy : () => false;
  const miningBusy = typeof hooks.miningBusy === 'function' ? hooks.miningBusy : () => false;
  const foragingBusy = typeof hooks.foragingBusy === 'function' ? hooks.foragingBusy : () => false;

  const items = normalizeItemList(settings.items, ALCHEMY_FOODS);
  const loopMs = Math.max(100, Number(settings.loopMs) || 250);
  const retryMs = Math.max(200, Number(settings.retryMs) || 1000);
  const idleRetryMs = Math.max(loopMs, Number(settings.idleRetryMs) || 1500);

  const stats = {
    eaten: 0,
    golden: 0,
    enchanted: 0,
    fails: 0,
    lastItem: null,
    lastError: null,
    lastActionAt: 0
  };

  let started = false;
  let working = false;
  let timer = null;
  let nextAt = 0;

  function yielding() {
    try {
      return combatBusy() === true || archeryBusy() === true || fishingBusy() === true
        || farmBusy() === true || miningBusy() === true || foragingBusy() === true;
    } catch {
      return false;
    }
  }

  function available() {
    return findAlchemyFood(bot, items);
  }

  async function consumeOnce() {
    if (working || !started || !bot || !bot.entity) return;
    if (yielding()) {
      nextAt = Date.now() + loopMs;
      return;
    }
    const item = available();
    if (!item) {
      stats.lastItem = null;
      nextAt = Date.now() + idleRetryMs;
      return;
    }

    working = true;
    try {
      await bot.equip(item, 'hand');
      await bot.consume();
      stats.eaten += 1;
      const name = normalizeName(item.name);
      if (name === 'enchanted_golden_apple') stats.enchanted += 1;
      else if (name === 'golden_apple') stats.golden += 1;
      stats.lastItem = name;
      stats.lastError = null;
      stats.lastActionAt = Date.now();
      log.info(`alchemy makan ${name} (tersisa ${countAlchemyFood(bot, items)} golden apple di inventory)`);
      nextAt = Date.now();
      if (started && timer) {
        clearTimeout(timer);
        timer = setTimeout(loop, 0);
        if (timer.unref) timer.unref();
      }
    } catch (err) {
      stats.fails += 1;
      stats.lastError = err && err.message ? err.message : String(err);
      log.debug(`alchemy gagal makan: ${stats.lastError}`);
      nextAt = Date.now() + retryMs;
    } finally {
      working = false;
    }
  }

  function loop() {
    if (!started) return;
    if (Date.now() >= nextAt) {
      nextAt = Date.now() + loopMs;
      void consumeOnce();
    }
    timer = setTimeout(loop, loopMs);
    if (timer.unref) timer.unref();
  }

  function start(force) {
    if (started) return;
    if (settings.enabled !== true && !force) return;
    started = true;
    nextAt = Date.now();
    log.info('auto-alchemy aktif: makan golden apple sampai habis, cek inventory otomatis');
    loop();
  }

  function stop() {
    started = false;
    working = false;
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function status() {
    return {
      enabled: started,
      busy: working,
      items: [...items],
      remaining: countAlchemyFood(bot, items),
      stats: { ...stats }
    };
  }

  if (bot && bot.entity) start();
  else if (bot && typeof bot.once === 'function') bot.once('spawn', () => start());

  return {
    stats,
    start,
    stop,
    status,
    busy() { return working; },
    setEnabled(value) {
      if (value) start(true);
      else stop();
    },
    get enabled() { return started; },
    get active() { return started && working; }
  };
}

module.exports = {
  attachAlchemy,
  findAlchemyFood,
  countAlchemyFood,
  normalizeItemList,
  ALCHEMY_FOODS
};
