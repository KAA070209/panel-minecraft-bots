'use strict';

// Kirim perintah kembali ke server utama (default `/survival`) saat bot
// dikeluarkan dari server tersebut dan dipindahkan ke hub/lobby.
//
// Kasus umum di proxy (BungeeCord/Velocity): bot di-kick dari server Survival
// dengan pesan chat seperti:
//   "You were kicked from Survival: You are sending too many packets, :("
// Koneksi ke proxy tetap hidup, jadi bot tidak reconnect - hanya pindah ke hub.
// Tanpa perintah tambahan bot akan diam di hub, jadi modul ini mendeteksi pesan
// tersebut lalu mengirim `/survival` setelah jeda singkat.

const DEFAULTS = {
  enabled: true,
  command: '/survival',
  pattern: 'kicked from survival',
  delayMs: 2000,
  cooldownMs: 10000
};

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function readSettings(config) {
  const survival = config && config.survival ? config.survival : {};
  const enabled = survival.rejoinOnKick !== false
    && survival.rejoinOnKick !== '0'
    && survival.rejoinOnKick !== 'false';
  const command = typeof survival.rejoinCommand === 'string' && survival.rejoinCommand.trim()
    ? survival.rejoinCommand.trim()
    : DEFAULTS.command;
  const pattern = typeof survival.rejoinPattern === 'string' && survival.rejoinPattern.trim()
    ? survival.rejoinPattern.trim()
    : DEFAULTS.pattern;
  const delayMs = clamp(survival.rejoinDelayMs, 0, 60000, DEFAULTS.delayMs);
  const cooldownMs = clamp(survival.rejoinCooldownMs, 0, 300000, DEFAULTS.cooldownMs);
  return { enabled, command, pattern, delayMs, cooldownMs };
}

function attachServerRejoin(bot, config, logger) {
  const settings = readSettings(config);
  let matcher = null;
  try {
    matcher = new RegExp(settings.pattern, 'i');
  } catch (err) {
    if (logger && logger.warn) {
      logger.warn(`pola rejoin tidak valid (${settings.pattern}): ${err.message}; fitur rejoin dimatikan`);
    }
    settings.enabled = false;
  }

  let started = false;
  let timer = null;
  let pending = false;
  let lastSentAt = 0;
  let rejoins = 0;
  let lastMatch = null;

  function clearTimer() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
  }

  function matches(message) {
    if (!matcher) return false;
    return matcher.test(message);
  }

  function scheduleSend(reason, delay = settings.delayMs) {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      pending = false;
      send(reason);
    }, delay);
    if (timer.unref) timer.unref();
  }

  function send(reason) {
    if (!started) return;
    if (bot.killed || typeof bot.chat !== 'function') return;

    const now = Date.now();
    if (now - lastSentAt < settings.cooldownMs) {
      if (logger && logger.debug) {
        logger.debug(`rejoin ${settings.command} dilewati (cooldown ${settings.cooldownMs}ms)`);
      }
      return;
    }
    lastSentAt = now;

    try {
      bot.chat(settings.command);
      rejoins += 1;
      logger.info(`dipindahkan ke hub (${reason}), kirim ${settings.command}`);
    } catch (err) {
      logger.warn(`gagal mengirim ${settings.command}: ${err.message}`);
    }
  }

  function onMessage(message) {
    if (!started || !settings.enabled) return;
    const text = String(message || '').trim();
    if (!text || !matches(text)) return;

    lastMatch = text;
    pending = true;
    // Jeda singkat dulu; kalau bot ternyata masih dalam proses pindah server,
    // event spawn berikutnya akan menjadwalkan ulang supaya chat tidak hilang.
    scheduleSend(text);
  }

  function onSpawn() {
    if (!started || !pending) return;
    scheduleSend(lastMatch || 'spawn setelah kick');
  }

  function onEnd() {
    pending = false;
    clearTimer();
  }

  function start() {
    if (started || !settings.enabled) return;
    started = true;
    bot.on('messagestr', onMessage);
    bot.on('spawn', onSpawn);
    bot.on('end', onEnd);
  }

  function stop() {
    if (!started) return;
    started = false;
    pending = false;
    clearTimer();
    try {
      bot.removeListener('messagestr', onMessage);
      bot.removeListener('spawn', onSpawn);
      bot.removeListener('end', onEnd);
    } catch {
      /* bot sudah tertutup */
    }
  }

  return { start, stop, settings, stats: () => ({ rejoins, lastMatch }) };
}

module.exports = { attachServerRejoin, readSettings, DEFAULTS };
