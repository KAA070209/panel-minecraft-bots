'use strict';

// Kirim perintah "/back" otomatis setelah bot mati di dunia Minecraft.
// Mineflayer auto-respawn, jadi perintah dikirim setelah event spawn kedua,
// bukan saat event death (banyak plugin menolak /back saat masih di layar mati).

const DEFAULTS = {
  command: '/back',
  delayMs: 1000,
  timeoutMs: 15000,
  retryCount: 2,
  retryIntervalMs: 1500
};

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function readSettings(config) {
  const survival = config && config.survival ? config.survival : {};
  const enabled = survival.backOnDeath !== false
    && survival.backOnDeath !== '0'
    && survival.backOnDeath !== 'false';
  const command = typeof survival.backCommand === 'string' && survival.backCommand.trim()
    ? survival.backCommand.trim()
    : DEFAULTS.command;
  const delayMs = clamp(survival.backDelayMs, 0, 10000, DEFAULTS.delayMs);
  const timeoutMs = clamp(survival.backTimeoutMs, 100, 60000, DEFAULTS.timeoutMs);
  const retryCount = clamp(survival.backRetryCount, 0, 10, DEFAULTS.retryCount);
  const retryIntervalMs = clamp(survival.backRetryIntervalMs, 250, 10000, DEFAULTS.retryIntervalMs);
  return { enabled, command, delayMs, timeoutMs, retryCount, retryIntervalMs };
}

function attachDeathBack(bot, config, logger) {
  const settings = readSettings(config);
  let started = false;
  let pending = false;
  let timer = null;
  let deaths = 0;
  let backs = 0;
  let retriesLeft = 0;

  function clearTimer() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
  }

  function schedule(fn, ms) {
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
    if (timer.unref) timer.unref();
  }

  function send(reason) {
    if (!started || !pending) return;
    if (bot.killed || typeof bot.chat !== 'function') {
      clearTimer();
      pending = false;
      return;
    }
    try {
      bot.chat(settings.command);
      backs += 1;
      const suffix = retriesLeft > 0 ? `, sisa retry ${retriesLeft}` : '';
      logger.info(`bot mati (${reason}), kirim perintah ${settings.command}${suffix}`);
    } catch (err) {
      logger.warn(`gagal mengirim ${settings.command} setelah mati: ${err.message}`);
    }

    if (retriesLeft > 0) {
      retriesLeft -= 1;
      schedule(() => send('retry setelah respawn'), settings.retryIntervalMs);
      return;
    }
    clearTimer();
    pending = false;
  }

  function beginPending(reason) {
    if (!started || !settings.enabled) return;
    deaths += 1;
    pending = true;
    retriesLeft = settings.retryCount;
    clearTimer();
    logger.info(`bot mati, menunggu respawn untuk mengirim ${settings.command}${settings.retryCount ? ` (retry ${settings.retryCount}x)` : ''}`);
    // Cadangan kalau server tidak mengirim paket respawn (mis. butuh klik manual).
    schedule(() => send(reason), settings.timeoutMs);
  }

  function onDeath() {
    beginPending('respawn tidak terdeteksi');
  }

  function onSpawn() {
    if (!started || !pending) return;
    clearTimer();
    // Beri waktu server selesai memproses respawn sebelum chat masuk.
    schedule(() => send('setelah respawn'), settings.delayMs);
  }

  function onEnd() {
    pending = false;
    retriesLeft = 0;
    clearTimer();
  }

  function start() {
    if (started || !settings.enabled) return;
    started = true;
    bot.on('death', onDeath);
    bot.on('spawn', onSpawn);
    bot.on('end', onEnd);
  }

  function stop() {
    if (!started) return;
    started = false;
    pending = false;
    retriesLeft = 0;
    clearTimer();
    try {
      bot.removeListener('death', onDeath);
      bot.removeListener('spawn', onSpawn);
      bot.removeListener('end', onEnd);
    } catch {
      /* bot sudah tertutup */
    }
  }

  return { start, stop, settings, stats: () => ({ deaths, backs }) };
}

module.exports = { attachDeathBack, readSettings, DEFAULTS };
