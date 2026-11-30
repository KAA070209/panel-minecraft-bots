'use strict';

/**
 * Spike engine Bedrock. Masih sengaja minimal: koneksi, login offline, join,
 * chat masuk/keluar, reconnect, dan status untuk control API panel.
 *
 * Fitur mineflayer (combat/farm/mining/...) belum dipakai di sini. Adapter
 * state/inventory/world akan dibangun di fase berikutnya after spike ini
 * terbukti bisa join ke server target.
 */

function defaultClientFactory(options) {
  let bedrock;
  try {
    bedrock = require('bedrock-protocol');
  } catch {
    throw new Error(
      'bedrock-protocol belum terpasang. Jalankan: cd mc-afk-bot && npm install'
    );
  }
  return bedrock.createClient(options);
}

function createBedrockRunner({ config, logger, clientFactory = defaultClientFactory } = {}) {
  if (!config || !config.server || !config.account) {
    throw new Error('createBedrockRunner butuh config.server dan config.account');
  }
  const log = logger || {
    info: () => {}, warn: () => {}, error: () => {}, debug: () => {}, success: () => {}
  };

  const state = {
    status: 'connecting',
    bot: { version: config.version || 'auto' },
    statusText: 'connecting',
    joinedAt: null,
    joins: 0,
    registerStatus: 'disabled',
    featuresStopped: true,
    backoff: { attempt: 0 },
    client: null,
    error: null
  };

  let stopping = false;
  let reconnectTimer = null;

  function notify(status, detail) {
    state.status = status;
    state.statusText = status;
    log.info(`status ${status}${detail ? ` | ${detail}` : ''}`);
  }

  function clearReconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function scheduleReconnect(reason) {
    if (stopping) return;
    clearReconnect();
    state.backoff.attempt += 1;
    const settings = config.reconnect || {};
    const base = Math.max(100, Number(settings.baseMs) || 6000);
    const max = Math.max(base, Number(settings.maxMs) || 180000);
    const factor = Number(settings.factor) > 1 ? Number(settings.factor) : 1.8;
    const jitter = Math.min(1, Math.max(0, Number(settings.jitter) || 0));
    const raw = Math.min(max, base * Math.pow(factor, state.backoff.attempt - 1));
    const delay = Math.round(raw * (1 + (Math.random() * 2 - 1) * jitter));
    state.error = reason;
    notify('reconnecting', `${reason}, mencoba lagi dalam ${delay}ms`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
    reconnectTimer.unref?.();
  }

  function closeClient() {
    const client = state.client;
    state.client = null;
    if (!client) return;
    try {
      client.close();
    } catch {
      // koneksi bisa sudah tertutup saat kick/close event masuk.
    }
  }

  function connect() {
    if (stopping) return;
    clearReconnect();
    notify('connecting');

    let client;
    try {
      client = clientFactory({
        host: config.server.host,
        port: Number(config.server.port) || 19132,
        username: config.account.username,
        // Panel hanya mendukung akun offline; server online-mode butuh token
        // Microsoft/Xbox yang belum tersedia di alur panel ini.
        offline: true,
        ...(config.version ? { version: String(config.version) } : {}),
        // Hindari ketergantungan kompilasi native raknet di worker Docker.
        raknetBackend: 'jsp-raknet',
        conLog: null
      });
    } catch (error) {
      state.error = (error && error.message) || String(error);
      notify('fatal', state.error);
      scheduleReconnect(state.error);
      return;
    }

    state.client = client;
    state.error = null;

    client.on('connect', () => log.info('RakNet terhubung, menunggu login...'));
    client.on('login', () => log.info('login offline diterima server'));
    client.on('join', () => {
      state.backoff.attempt = 0;
      state.joinedAt = Date.now();
      state.joins += 1;
      state.error = null;
      notify('online', `join sebagai ${config.account.username}`);
      if (runnerOptions.sendGreeting) {
        client.queue('text', {
          type: 'chat',
          needs_translation: false,
          source_name: config.account.username,
          xuid: '',
          platform_chat_id: '',
          filtered_message: '',
          message: '[BedrockSpike] bot terhubung'
        });
      }
    });
    client.on('spawn', () => log.info('spawn diterima, world siap'));
    client.on('text', (packet) => {
      const source = packet && packet.source_name ? String(packet.source_name) : '?';
      const message = packet && packet.message ? String(packet.message) : '';
      if (source === config.account.username) return;
      log.info(`chat <${source}> ${message}`);
    });
    client.on('kick', (packet) => {
      const reason = packet && packet.message ? String(packet.message) : 'kick dari server';
      log.warn(`kick: ${reason}`);
      closeClient();
      state.joinedAt = null;
      scheduleReconnect(reason);
    });
    client.on('close', () => {
      // closeClient() mengosongkan state.client lebih dulu, jadi event close
      // akibat kick/error tidak boleh menjadwalkan reconnect dua kali.
      if (stopping || !state.client) return;
      state.joinedAt = null;
      scheduleReconnect('koneksi tertutup');
    });
    client.on('error', (error) => {
      const reason = (error && error.message) || String(error);
      log.error(`error koneksi: ${reason}`);
      closeClient();
      state.joinedAt = null;
      scheduleReconnect(reason);
    });
  }

  const runnerOptions = { sendGreeting: false };

  function shutdown(reason = 'dimatikan') {
    if (stopping) return;
    stopping = true;
    clearReconnect();
    notify('stopped', reason);
    closeClient();
  }

  function getTarget() {
    return {
      name: config.account.username,
      config,
      runner: { state },
      get status() { return state.status; },
      get register() { return state.registerStatus; },
      get joins() { return state.joins; },
      get error() { return state.error || undefined; }
    };
  }

  return { state, connect, shutdown, getTarget, setOptions: (options) => Object.assign(runnerOptions, options) };
}

module.exports = { createBedrockRunner };
