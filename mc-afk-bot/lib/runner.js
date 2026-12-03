'use strict';

const mineflayer = require('mineflayer');

const { Backoff } = require('./backoff');
const { isProtocolDesyncError, isUnsupportedFutureVersion } = require('./protocolErrors');
const { attachBehaviors, getHealth } = require('./behaviors');
const { attachCombat } = require('./combat');
const { attachArchery } = require('./archery');
const { attachFarm } = require('./farm');
const { attachFishing } = require('./fishing');
const { attachAlchemy } = require('./alchemy');
const { attachForaging } = require('./foraging');
const { attachMining } = require('./mining');
const { attachShop } = require('./shop');
const { createRegisterAgent } = require('./register');
const { createChatGameAgent } = require('./chatgame');
const { attachDeathBack } = require('./deathback');
const { attachServerRejoin } = require('./rejoin');
const { formatDuration } = require('./logger');

const AFK_KICK_PATTERN = /afk|idle|inactive|terlalu lama|too long|spam/i;
// Anti-bot (Sonar / Valoria Protect) menolak koneksi sementara. Mencoba terlalu
// cepat justru memperpanjang masa tunggu, jadi jeda diperpanjang.
const DENIED_KICK_PATTERN = /denied from entering|wait a few minutes|sonar\.top|valoria protect|anti.?bot/i;
const AUTH_KICK_PATTERN = /not logged into your minecraft account|failed to verify|invalid session|not registered|belum terdaftar|belum login|you must register/i;
const ONLINE_MODE_KICK_PATTERN = /you are not logged into your minecraft account|failed to verify|invalid session|multiplayer.*not.*enabled|online.?mode/i;
const FEATURE_KEYS = ['combat', 'archery', 'shop', 'fishing', 'farm', 'mining', 'foraging', 'alchemy'];

// Saat boot (atau saat semua fitur sengaja dimatikan), agent dipasang dengan
// enabled=false supaya tidak auto-start. Setelah reconnect, status ON/OFF terakhir
// dipakai kembali, jadi pilihan user tidak hilang begitu saja.
function resolveFeatureConfig(config, state) {
  const overrides = state.savedFeatureEnabled;
  const stopped = !overrides && state.featuresStopped === true;
  if (!overrides && !stopped) return config;
  const out = { ...config };
  for (const key of FEATURE_KEYS) {
    out[key] = { ...(config[key] || {}), enabled: stopped ? false : overrides[key] === true };
  }
  return out;
}

function extractKickReason(payload) {
  if (!payload) return null;
  if (typeof payload === 'string') return payload;
  if (Array.isArray(payload)) return payload.map(extractKickReason).filter(Boolean).join(' | ') || JSON.stringify(payload);
  if (typeof payload === 'object') {
    if (typeof payload.text === 'string') return payload.text;
    if (typeof payload.description === 'string') return payload.description;
    if (payload.extra) return extractKickReason(payload.extra);
  }
  return JSON.stringify(payload);
}

function createRunner({ config, logger, onStateChange }) {
  const backoff = new Backoff(config.reconnect);
  const label = config.account.username;

  const register = createRegisterAgent({
    config,
    logger,
    username: label,
    onAction: (action) => {
      state.registerStatus = action.type === 'register' ? 'registering' : 'logging-in';
    }
  });

  const chatGame = createChatGameAgent({ config, logger, username: label });

  const state = {
    bot: null,
    behavior: null,
    combat: null,
    archery: null,
    shop: null,
    farm: null,
    fishing: null,
    mining: null,
    foraging: null,
    alchemy: null,
    deathBack: null,
    serverRejoin: null,
    // startup.stopAll = true membuat semua fitur mati saat proses baru jalan.
    // Agent tetap dipasang supaya bisa dinyalakan lewat `forage on` dan teman-temannya.
    featuresStopped: Boolean(config.startup && config.startup.stopAll === true),
    savedFeatureEnabled: null,
    connecting: false,
    stopping: false,
    joinedAt: null,
    startedAt: Date.now(),
    joins: 0,
    lastKick: null,
    lastError: null,
    spawnTimer: null,
    reconnectTimer: null,
    heartbeatTimer: null,
    status: 'idle',
    fatal: null,
    backoff,
    registerStatus: config.register.enabled ? 'pending' : 'disabled',
    authFailures: 0
  };

  if (state.featuresStopped) {
    logger.info('startup stopall: semua fitur mati, nyalakan manual (misalnya `forage on`)');
  }

  const notify = (status, detail) => {
    if (state.status === status && !detail) return;
    state.status = status;
    if (onStateChange) onStateChange(state, status, detail);
  };

  function buildOptions() {
    const { account, server, version, proxy } = config;
    const options = {
      host: server.host,
      port: server.port,
      username: account.username,
      version: version || false,
      hideErrors: true
    };

    if (!options.version) {
      logger.warn('versi Minecraft tidak di-set; bot menebak dari server. Untuk server ViaVersion, set versi eksplisit (misalnya 1.21.4).');
    } else if (isUnsupportedFutureVersion(options.version)) {
      logger.warn(`versi ${options.version} belum didukung library ini, diturunkan ke 26.1`);
      options.version = '26.1';
    }

    if (proxy && proxy.enabled && proxy.host && proxy.port) {
      options.connect = (client) => {
        let SocksClient;
        try {
          ({ SocksClient } = require('socks'));
        } catch (err) {
          client.emit('error', new Error(`Modul socks tidak tersedia: ${err.message}`));
          return;
        }

        const proxyType = proxy.type === 'socks4' ? 4 : 5;
        const username = proxy.username != null ? String(proxy.username) : '';
        const password = proxy.password != null ? String(proxy.password) : '';
        const proxyAuth = username
          ? { userId: username, ...(proxyType === 5 ? { password } : {}) }
          : {};

        SocksClient.createConnection({
          proxy: {
            host: proxy.host,
            port: Number(proxy.port),
            type: proxyType,
            ...proxyAuth
          },
          command: 'connect',
          destination: { host: server.host, port: Number(server.port) }
        }).then((info) => {
          client.setSocket(info.socket);
          client.emit('connect');
        }).catch((err) => {
          client.emit('error', err);
        });
      };
    }

    return options;
  }

  function clearSpawnTimer() {
    if (state.spawnTimer) {
      clearTimeout(state.spawnTimer);
      state.spawnTimer = null;
    }
  }

  function startHeartbeat() {
    if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = setInterval(() => {
      const bot = state.bot;
      if (!bot || !bot.entity) return;
      const s = state.behavior ? state.behavior.stats : null;
      const extra = [
        state.combat && state.combat.stats.attacks ? `pukul=${state.combat.stats.attacks} mob=${state.combat.stats.kills}` : '',
        state.archery && state.archery.stats.shots ? `panah=${state.archery.stats.shots} kena=${state.archery.stats.kills}` : '',
        state.farm && state.farm.stats.harvests ? `panen=${state.farm.stats.harvests}` : '',
        state.fishing && state.fishing.stats.catches ? `mancing=${state.fishing.stats.catches}` : '',
        state.mining && state.mining.stats.blocks ? `mining=${state.mining.stats.blocks} hindar=${state.mining.stats.evasions}` : '',
        state.foraging && state.foraging.stats.logs ? `foraging=${state.foraging.stats.logs} kayu jalan=${state.foraging.stats.walks}` : '',
        state.alchemy && state.alchemy.stats.eaten ? `alchemy=${state.alchemy.stats.eaten} gapple=${state.alchemy.stats.golden} egapple=${state.alchemy.stats.enchanted}` : '',
        state.shop && state.shop.stats.buys ? `beli=${state.shop.stats.buys} buang=${state.shop.stats.drops}` : ''
      ].filter(Boolean);
      logger.info(
        `online ${formatDuration(Date.now() - state.joinedAt)} | ` +
        `dunia=${bot.game.dimension} pos=${bot.entity.position.floored()} | ` +
        `hp=${getHealth(bot)} food=${bot.food} reg=${state.registerStatus} | ` +
        `aksi=${s ? s.idleActions : 0} (jmp=${s ? s.jumps : 0} eat=${s ? s.eats : 0} rescue=${s ? s.resafes : 0})` +
        (extra.length ? ` | ${extra.join(' ')}` : '')
      );
    }, config.logging.heartbeatMs || 300000);
  }

  function startFeatures() {
    const featureConfig = resolveFeatureConfig(config, state);
    const foragingBusy = () => Boolean(state.foraging && state.foraging.busy());
    const miningBusy = () => Boolean(state.mining && state.mining.busy());

    // Archery dipasang lebih dulu supaya fitur lain bisa bertanya apakah bot
    // sedang memegang bow. Selama bow + panah tersedia, melee/panen/mancing/
    // mining/foraging ditunda: semuanya rebut tangan dan arah pandang yang sama.
    state.archery = attachArchery(state.bot, featureConfig, logger);
    state.combat = attachCombat(state.bot, featureConfig, logger, {
      yieldBusy: () => Boolean(state.archery && state.archery.active)
    });
    state.shop = attachShop(state.bot, featureConfig, logger);
    // Auto-mancing memakai tangan dan arah pandang yang sama dengan fitur lain.
    // Fishing menarik bobber dulu kalau combat/archery mulai menyerang.
    state.fishing = attachFishing(state.bot, featureConfig, logger, {
      combatBusy: () => Boolean(state.combat && state.combat.fighting),
      archeryBusy: () => Boolean(state.archery && state.archery.active)
    });
    // Auto-panen dan auto-combat sama-sama menggerakkan bot lewat control
    // state, jadi farm diberi tahu kalau combat sedang memegang target:
    // kalau tidak, keduanya rebut arah dan combat tidak pernah sampai ke mob.
    state.farm = attachFarm(state.bot, featureConfig, logger, {
      combatBusy: () => Boolean(state.combat && state.combat.fighting),
      fishingBusy: () => Boolean(state.fishing && state.fishing.busy),
      // Mining dan foraging memegang arah serta kontrol jalan yang sama.
      miningBusy: () => miningBusy() || foragingBusy(),
      archeryBusy: () => Boolean(state.archery && state.archery.active)
    });
    // Foraging dipasang sebelum mining supaya mining bisa bertanya apakah
    // foraging sedang menebang/menghindar; keduanya sama-sama menggerakkan bot.
    state.foraging = attachForaging(state.bot, featureConfig, logger, {
      combatBusy: () => Boolean(state.combat && state.combat.fighting),
      fishingBusy: () => Boolean(state.fishing && state.fishing.busy),
      farmBusy: () => Boolean(state.farm && state.farm.harvesting),
      miningBusy,
      archeryBusy: () => Boolean(state.archery && state.archery.active)
    });
    state.mining = attachMining(state.bot, featureConfig, logger, {
      combatBusy: () => Boolean(state.combat && state.combat.fighting),
      fishingBusy: () => Boolean(state.fishing && state.fishing.busy),
      farmBusy: () => Boolean(state.farm && state.farm.harvesting),
      archeryBusy: () => Boolean(state.archery && state.archery.active),
      // Foraging dan mining tidak boleh menyetir bot bersamaan.
      foragingBusy
    });
    state.alchemy = attachAlchemy(state.bot, featureConfig, logger, {
      combatBusy: () => Boolean(state.combat && state.combat.fighting),
      archeryBusy: () => Boolean(state.archery && state.archery.active),
      fishingBusy: () => Boolean(state.fishing && state.fishing.busy),
      farmBusy: () => Boolean(state.farm && state.farm.harvesting),
      miningBusy,
      foragingBusy
    });
    // Auto-/back bukan bagian dari FEATURE_KEYS: tetap jalan walau semua fitur
    // sengaja dimatikan lewat startup.stopAll.
    state.deathBack = attachDeathBack(state.bot, featureConfig, logger);
    state.deathBack.start();
    // Sama seperti /back: auto `/survival` tetap jalan walau fitur dimatikan.
    state.serverRejoin = attachServerRejoin(state.bot, featureConfig, logger);
    state.serverRejoin.start();
    state.archery.start();
    state.combat.start();
    state.farm.start();
    state.shop.start();
    state.fishing.start();
    state.foraging.start();
    state.mining.start();
    state.alchemy.start();
  }

  function teardown(reason) {
    clearSpawnTimer();
    register.stop();
    chatGame.stop();
    // Simpan ON/OFF terakhir supaya sambung ulang tidak menyalakan semua fitur
    // dari config saat user sengaja hanya menyalakan foraging, misalnya.
    state.savedFeatureEnabled = {};
    for (const key of FEATURE_KEYS) {
      state.savedFeatureEnabled[key] = Boolean(state[key] && state[key].enabled);
    }
    if (state.combat) {
      state.combat.stop();
      state.combat = null;
    }
    if (state.archery) {
      state.archery.stop();
      state.archery = null;
    }
    if (state.shop) {
      state.shop.stop();
      state.shop = null;
    }
    if (state.farm) {
      state.farm.stop();
      state.farm = null;
    }
    if (state.fishing) {
      state.fishing.stop();
      state.fishing = null;
    }
    if (state.mining) {
      state.mining.stop();
      state.mining = null;
    }
    if (state.foraging) {
      state.foraging.stop();
      state.foraging = null;
    }
    if (state.alchemy) {
      state.alchemy.stop();
      state.alchemy = null;
    }
    if (state.deathBack) {
      state.deathBack.stop();
      state.deathBack = null;
    }
    if (state.serverRejoin) {
      state.serverRejoin.stop();
      state.serverRejoin = null;
    }
    if (state.behavior) {
      state.behavior.stop();
      state.behavior = null;
    }
    if (state.heartbeatTimer) {
      clearInterval(state.heartbeatTimer);
      state.heartbeatTimer = null;
    }
    state.bot = null;
    state.connecting = false;
    if (state.joinedAt) {
      logger.info(`sesi berakhir setelah ${formatDuration(Date.now() - state.joinedAt)} (${reason})`);
      state.joinedAt = null;
    }
  }

  function scheduleReconnect(reason, extraMs = 0) {
    if (state.stopping) return;
    if (!config.join.autoReconnect) {
      logger.error('auto-reconnect dimatikan di config, bot berhenti');
      shutdown('auto-reconnect dimatikan');
      return;
    }
    if (config.reconnect.maxAttempts > 0 && backoff.attempt >= config.reconnect.maxAttempts) {
      logger.error(`gagal ${backoff.attempt}x berturut-turut, berhenti sesuai maxAttempts`);
      shutdown('max attempts tercapai');
      return;
    }
    if (state.reconnectTimer) return;

    const delay = backoff.next(extraMs);
    notify('reconnecting');
    logger.warn(`${reason} - sambung ulang dalam ${formatDuration(delay)} (percobaan ke-${backoff.attempt})`);
    state.reconnectTimer = setTimeout(() => {
      state.reconnectTimer = null;
      connect();
    }, delay);
  }

  function connect() {
    if (state.stopping || state.fatal) return;
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
    if (state.connecting || state.bot) return;

    state.connecting = true;
    state.lastError = null;
    notify('connecting');
    logger.info(`menghubungkan ke ${config.server.host}:${config.server.port} sebagai "${label}" ...`);

    let bot;
    let desyncHandled = false;
    try {
      bot = mineflayer.createBot(buildOptions());
    } catch (err) {
      state.connecting = false;
      logger.error(`gagal membuat koneksi: ${err.message}`);
      scheduleReconnect('Gagal membuat koneksi');
      return;
    }
    state.bot = bot;

    bot.once('login', () => {
      notify('authenticated');
      logger.success(`login berhasil - versi ${bot.version}, protocol ${bot.protocolVersion}`);
    });

    // Server yang mewajibkan resource pack akan menolak/mengeluarkan bot kalau
    // paket tidak dijawab. Terima otomatis di semua fase/state; mineflayer juga
    // auto-accept di fase configuration, jadi panggilan ganda di sana aman.
    // Argumen event bervariasi antar versi mineflayer: (url, hash) atau (uuid, url).
    bot.on('resourcePack', (...args) => {
      const url = args.find((a) => typeof a === 'string' && /^https?:|^http?:/.test(a))
        || args.find((a) => typeof a === 'string')
        || '(tanpa url)';
      logger.info(`server meminta resource pack, menerima otomatis: ${url}`);
      try {
        if (typeof bot.acceptResourcePack === 'function') {
          bot.acceptResourcePack();
        } else if (bot._client) {
          // Fallback lama: kirim status ACCEPTED + SUCCESSFULLY_LOADED.
          bot._client.write('resource_pack_receive', { result: 3 });
          bot._client.write('resource_pack_receive', { result: 0 });
        }
      } catch (err) {
        logger.warn(`gagal menerima resource pack: ${err.message}`);
      }
    });

    bot.once('spawn', () => {
      state.connecting = false;
      state.joinedAt = Date.now();
      state.joins += 1;
      backoff.reset();
      clearSpawnTimer();
      state.behavior = attachBehaviors(bot, config, logger, {
        // Aksi AFK yang memutar kepala membatalkan bidikan kaki ke mob.
        combatBusy: () => Boolean(state.combat && state.combat.fighting),
        // Ayunan tangan/jalan bisa mengganggu pancingan yang sedang dipasang.
        fishingBusy: () => Boolean(state.fishing && state.fishing.busy),
        // Putar kepala anti-AFK bisa membatalkan bidikan/ayunan mining.
        miningBusy: () => Boolean(state.mining && state.mining.busy()),
        // ...juga bisa membatalkan bidikan sebelum kapak menebang log.
        foragingBusy: () => Boolean(state.foraging && state.foraging.busy()),
        // Putar kepala saat bow sedang ditarik membatalkan arah panah.
        archeryBusy: () => Boolean(state.archery && state.archery.busy),
        // Auto-alchemy mengelola golden apple sendiri; jangan rebutan dengan auto-eat.
        alchemyActive: () => Boolean(state.alchemy && state.alchemy.enabled)
      });
      startFeatures();
      startHeartbeat();
      if (config.chatGame && config.chatGame.enabled) chatGame.start(bot);
      if (config.register.enabled) {
        state.registerStatus = 'pending';
        register.start(bot);
        logger.info(
          `auto-register siap (mode ${config.register.mode}, password: ${
            config.register.password ? 'dari config' : 'sama dengan username'
          })`
        );
      }
      notify('online');
      logger.success(`spawn di ${bot.game.dimension} ${bot.entity.position.floored()} - AFK bot aktif (mode ${config.afk.mode})`);
    });

    bot.on('messagestr', (message) => {
      const kind = register.handleChat(message);
      if (kind && (kind === 'registered' || kind === 'logged-in')) {
        state.registerStatus = 'authenticated';
      }
      if (config.chatGame && config.chatGame.enabled) {
        const game = chatGame.handleChat(message);
        if (game && (game.type === 'answered' || game.type === 'unknown')) {
          state.chatGame = game.type;
        }
      }
      if (!config.logging.logChat || message.length > 400) return;
      logger.raw('gray', `chat> ${message}`);
    });

    // Teks soal bisa tersembunyi di hoverEvent dan tidak muncul di messagestr.
    bot.on('message', (jsonMsg) => {
      if (!config.chatGame || !config.chatGame.enabled) return;
      const game = chatGame.handleJson(jsonMsg);
      if (game && (game.type === 'answered' || game.type === 'unknown')) {
        state.chatGame = game.type;
      }
    });

    // Plugin "ketik kode" biasanya menaruh soal di action bar / title, bukan chat.
    bot.on('actionBar', (jsonMsg) => {
      if (!config.chatGame || !config.chatGame.enabled) return;
      const game = chatGame.handleScreen(jsonMsg, 'actionbar');
      if (game && (game.type === 'answered' || game.type === 'unknown')) {
        state.chatGame = game.type;
      }
    });

    bot.on('title', (text, type) => {
      if (!config.chatGame || !config.chatGame.enabled) return;
      const game = chatGame.handleScreen(text, `title:${type}`);
      if (game && (game.type === 'answered' || game.type === 'unknown')) {
        state.chatGame = game.type;
      }
    });

    bot.on('kicked', (payload) => {
      state.lastKick = extractKickReason(payload);
    });

    bot.on('error', (err) => {
      if (state.stopping) return;
      const now = Date.now();
      const desync = isProtocolDesyncError(err);
      const duplicate = state.lastError && state.lastError.message === err.message && now - state.lastError.at < 2000;
      if (!duplicate) {
        state.lastError = { message: err.message, at: now };
        logger.error(`error koneksi: ${err.message}`);
      }

      // Parser sudah tidak sinkron: paket berikutnya juga akan salah dibaca dan
      // koneksi baru putus setelah keepalive timeout. Putus sekarang supaya
      // backoff reconnect langsung jalan.
      if (!desync || desyncHandled || state.bot !== bot) return;
      desyncHandled = true;
      logger.warn('packet server gagal diparse (umumnya versi/NBT tidak cocok) - memutus koneksi untuk sambung ulang cepat');
      logger.warn('jika berulang, coba versi 1.21.4 / 26.1 atau versi lain yang paling dekat dengan backend survival');
      try {
        bot.quit('protocol desync');
      } catch (quitErr) {
        logger.warn(`gagal menutup koneksi setelah desync: ${quitErr.message}`);
      }
    });

    bot.once('end', (reason) => {
      const kick = state.lastKick;
      state.lastKick = null;
      if (state.stopping) {
        teardown('dimatikan manual');
        notify('stopped');
        return;
      }
      const isAfkKick = kick ? AFK_KICK_PATTERN.test(kick) : false;
      const isAuthKick = kick ? AUTH_KICK_PATTERN.test(kick) : false;
      const isDeniedKick = kick ? DENIED_KICK_PATTERN.test(kick) : false;
      teardown(reason ? `putus: ${reason}` : 'putus dari server');
      notify('offline');

      if (isAuthKick) {
        state.authFailures += 1;
        state.registerStatus = 'auth-failed';
        logger.error(`kick autentikasi: ${kick}`);

        if (ONLINE_MODE_KICK_PATTERN.test(kick)) {
          logger.error('Server ini berjalan di ONLINE-MODE (wajib akun Microsoft asli).');
          logger.error('Bot ini hanya untuk server CRACKED (offline-mode), jadi tidak akan bisa masuk.');
          logger.error('Ganti server.host ke server cracked Anda di profiles.json / config.json.');
          state.fatal = 'online-mode';
          notify('auth-failed', kick);
          shutdown('server online-mode');
          return;
        }

        const maxAuthFailures = Number(config.register.maxAuthFailures) || 3;
        if (state.authFailures >= maxAuthFailures) {
          logger.error(`gagal autentikasi/registrasi ${state.authFailures}x berturut-turut, bot berhenti.`);
          logger.error('Cek: username sudah dipakai orang lain? password cocok? perintah /register dan /login aktif di server?');
          state.fatal = 'auth-failed';
          notify('auth-failed', kick);
          shutdown('autentikasi gagal');
          return;
        }
        logger.warn(`coba daftar ulang (${state.authFailures}/${maxAuthFailures})...`);
        scheduleReconnect('kick autentikasi/registrasi', 0);
        return;
      }

      if (kick) {
        let extra = 0;
        let note = '';
        if (isDeniedKick) {
          extra = config.reconnect.deniedKickExtraMs;
          note = ` (ditolak anti-bot, menunggu ${formatDuration(extra)} dulu)`;
        } else if (isAfkKick) {
          extra = config.reconnect.afkKickExtraMs;
          note = ' (terdeteksi AFK kick, jeda diperpanjang)';
        }
        scheduleReconnect(`dikick: ${kick}${note}`, extra);
      } else {
        scheduleReconnect(reason ? `putus: ${reason}` : 'koneksi terputus');
      }
    });

    if (config.join.spawnTimeoutMs > 0) {
      state.spawnTimer = setTimeout(() => {
        if (state.bot !== bot || state.joinedAt) return;
        logger.warn(`belum spawn dalam ${formatDuration(config.join.spawnTimeoutMs)}, mencoba ulang`);
        try {
          bot.quit('spawn timeout');
        } catch {
          state.lastKick = 'spawn timeout';
        }
      }, config.join.spawnTimeoutMs);
    }
  }

  function shutdown(reason = 'dimatikan manual') {
    if (state.stopping) return Promise.resolve();
    state.stopping = true;
    logger.info(`shutdown: ${reason}`);

    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
    clearSpawnTimer();
    if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
    notify('stopping', reason);

    return new Promise((resolve) => {
      const bot = state.bot;
      if (!bot) {
        teardown('shutdown');
        notify('stopped', reason);
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        teardown('shutdown');
        notify('stopped', reason);
        resolve();
      }, 8000);
      bot.once('end', () => {
        clearTimeout(timer);
        teardown('shutdown');
        notify('stopped', reason);
        resolve();
      });
      try {
        bot.quit(reason);
      } catch {
        clearTimeout(timer);
        teardown('shutdown');
        notify('stopped', reason);
        resolve();
      }
    });
  }

  function reconnect(reason = 'manual restart') {
    state.lastKick = reason;
    state.fatal = null;
    const bot = state.bot;
    if (!bot) {
      connect();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      bot.once('end', () => resolve());
      try {
        bot.quit(reason);
      } catch {
        resolve();
      }
    });
  }

  function stats() {
    const behavior = state.behavior ? { ...state.behavior.stats } : null;
    const combat = state.combat ? { ...state.combat.stats } : null;
    const archery = state.archery ? { ...state.archery.stats } : null;
    const shop = state.shop ? { ...state.shop.stats } : null;
    const farm = state.farm ? { ...state.farm.stats } : null;
    const fishing = state.fishing ? { ...state.fishing.stats } : null;
    const mining = state.mining ? { ...state.mining.stats } : null;
    const foraging = state.foraging ? { ...state.foraging.stats } : null;
    const alchemy = state.alchemy ? { ...state.alchemy.stats } : null;
    if (!behavior && !combat && !archery && !shop && !farm && !fishing && !mining && !foraging && !alchemy) return null;
    return { ...(behavior || {}), combat, archery, shop, farm, fishing, mining, foraging, alchemy };
  }

  state.reconnect = reconnect;
  state.shutdown = shutdown;

  return {
    label,
    state,
    register,
    connect,
    shutdown,
    reconnect,
    stats,
    get bot() { return state.bot; }
  };
}

module.exports = {
  createRunner,
  resolveFeatureConfig,
  extractKickReason,
  AFK_KICK_PATTERN,
  AUTH_KICK_PATTERN,
  ONLINE_MODE_KICK_PATTERN,
  DENIED_KICK_PATTERN
};
