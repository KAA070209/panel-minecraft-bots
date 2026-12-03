'use strict';

const fs = require('fs');
const path = require('path');

// Batas jeda ayunan milik combat, dipakai untuk mengubahnya jadi batas CPS
// yang valid (cpsMin/cpsMax) supaya dua tempat tidak punya angka sendiri.
const { MIN_ATTACK_INTERVAL, MAX_ATTACK_INTERVAL } = require('./combat');
const { DEFAULT_BOW_NAMES, DEFAULT_ARROW_NAMES } = require('./archery');
const { DEFAULT_AXE_NAMES } = require('./foraging');

const VALID_REGISTER_MODES = ['off', 'auto', 'login', 'register'];

// Kotak lahan (farm.area.bounds) dibatasi 256 blok per sisi supaya scan penuh
// tidak bisa meledak jadi ratusan ribu blockAt.
const MAX_FARM_SPAN = 256;

const DEFAULTS = {
  server: { host: 'valoriasmp.id', port: 25565 },
  account: { username: 'jack01' },
  edition: 'java',
  version: null,
  proxy: { enabled: false, type: 'socks5', host: null, port: null, username: null, password: null },
  bedrock: { connectTimeoutMs: 30000, skipPing: true },
  join: { spawnTimeoutMs: 90000, autoJoin: true, autoReconnect: true },
  // Saat proses baru dinyalakan, semua fitur dimatikan dulu (stopall). Bot baru
  // bertindak setelah diaktifkan manual, misalnya lewat perintah `forage on`.
  startup: { stopAll: true },
  register: {
    enabled: true,
    mode: 'auto',
    password: null,
    delayMs: 1500,
    retryMs: 6000,
    maxAttempts: 3,
    maxAuthFailures: 3
  },
  chatGame: {
    enabled: false,
    delayMs: 20,
    minIntervalMs: 700,
    maxQueue: 5,
    solo: true,
    soloWindowMs: 10000,
    mathFirst: true,
    debugRaw: false,
    minRiddleChars: 4,
    minResidueChars: 6,
    fuzzyThreshold: 0.84,
    dedupeMs: 3000,
    maxAnswerLength: 48,
    storeFile: null,
    answersFile: null,
    patterns: {
      detect: '(chat\\s*games?|tebak|guess|riddle|谜语|謎語)',
      reveal: 'jawaban\\s*:\\s*(.+)',
      ignore: '(hadiah|tercepat|berhasil|terkirim|peringkat|per peringkat|selamat|menang|kalah|memperoleh|pemenang|\\bskor\\b|\\bboard\\b|\\btop\\s*\\d|untuk\\s+peringkat)'
    },
    api: {
      enabled: true,
      endpoint: '',
      apiKey: '',
      model: 'gpt-4o-mini',
      maxTokens: 16,
      timeoutMs: 1500,
      systemPrompt:
        'Kamu menjawab soal game chat. Balas HANYA jawaban final, satu kata atau satu angka, tanpa tanda kutip, tanpa penjelasan, tanpa satuan.'
    }
  },
  afk: {
    mode: 'safe',
    minIntervalMs: 25000,
    maxIntervalMs: 55000,
    yawStepDeg: 70,
    pitchMinDeg: -25,
    pitchMaxDeg: 15,
    swingArm: true,
    jumpChance: 0.45
  },
  survival: {
    autoEat: true,
    eatBelowFood: 18,
    eatBelowHealth: 17,
    rescue: true,
    lowHealthQuit: 0,
    // Setelah mati, bot kirim /back otomatis begitu respawn (EssentialsX dll).
    backOnDeath: true,
    backCommand: '/back',
    backDelayMs: 1000,
    backTimeoutMs: 15000,
    backRetryCount: 2,
    backRetryIntervalMs: 1500,
    // Kalau bot di-kick dari server Survival ke hub (proxy), kirim perintah
    // ini otomatis supaya bot kembali ke Survival.
    rejoinOnKick: true,
    rejoinCommand: '/survival',
    rejoinPattern: 'kicked from survival',
    rejoinDelayMs: 2000,
    rejoinCooldownMs: 10000
  },
  alchemy: {
    enabled: false,
    loopMs: 250,
    retryMs: 1000,
    idleRetryMs: 1500,
    items: ['golden_apple', 'enchanted_golden_apple']
  },
  combat: {
    enabled: false,
    range: 12,
    // Default: kejar mob sampai masuk jangkauan serang agar auto-combat efektif.
    approach: true,
    // Pakai jangkauan pedang vanilla agar bot bisa menyerang dari balik pagar/blok.
    attackRange: 3,
    intervalMs: 500,
    attackCooldownMs: 1000,
    // Jeda minimum antar serangan (ms): damage penuh sempat masuk dulu sebelum
    // pukulan berikutnya, jadi tidak ada spam yang damage-nya terbuang.
    attackDelayMs: 2000,
    // Auto clicker: click rate diacak antara batas ini tiap klik, supaya pola
    // ayunan tidak terlihat tetap. null/null = pakai attackCooldownMs tetap.
    cpsMin: null,
    cpsMax: null,
    equipRetryMs: 1000,
    // Tinggi bidikan di atas kaki mob: 0,8 = bagian bawah badan, cukup rendah
    // untuk mob kecil (slime, tupai) tapi tidak menusuk tanah.
    aimHeight: 0.8,
    retreatBelowHealth: 6,
    jumpWhenBlocked: true,
    stuckTimeoutMs: 3000,
    giveUpMs: 15000,
    attackPlayers: false,
    // Mob yang tidak boleh didekati: bot diam di posisinya (mis. di atas
    // spawner) dan hanya memukul saat mob masuk jangkauan. Kalau bot berdiri
    // di atas blok spawner, bot juga tidak mundur saat HP rendah (anchor).
    holdStill: ['warden'],
    whitelist: [],
    ignore: []
  },
  archery: {
    // Sama seperti fishing/mining: aktif otomatis kalau bow ada di inventory.
    // Selama archery aktif, melee/fishing/mining/farm ditunda supaya tidak
    // rebut tangan dan arah pandang.
    enabled: true,
    range: 16,
    bowNames: [],
    arrowNames: [],
    requireArrows: true,
    chargeMs: 950,
    shotDelayMs: 450,
    aimHeight: 1.15,
    dropCompensation: true,
    arrowSpeed: 42,
    gravity: 20,
    maxLift: 1.2,
    standStill: true,
    loopMs: 250,
    equipRetryMs: 1200,
    whitelist: [],
    ignore: [],
    attackPlayers: false
  },
  fishing: {
    // Auto-aktif kalau ada pancingan di inventory. Tanpa pancingan, fitur diam.
    enabled: true,
    // sekali lempar lalu diam (server yang lanjut auto-fishing). false = loop
    // lempar/reel sendiri seperti sebelumnya.
    once: true,
    // Cari permukaan air tepat di depan dan sesuaikan pitch saja (yaw tidak
    // diubah, jadi lemparan tidak ke kiri/kanan). false = pakai arah bot
    // terakhir tanpa scan air.
    aimAtWater: true,
    waterRadius: 12,
    // Cek bobber setelah lempar: kalau tidak masuk air, tarik + lempar lagi.
    verifyWater: true,
    waterCheckDelayMs: 1500,
    maxWaterRetries: 5,
    rodNames: [],
    loopMs: 500,
    castTimeoutMs: 4000,
    biteTimeoutMs: 25000,
    reelDelayMs: 800,
    equipRetryMs: 1500
  },
  mining: {
    // Otomatis jalan kalau ada beliung di inventory, seperti auto-mancing.
    enabled: true,
    pickaxeNames: [],
    only: [],
    ignore: [],
    reach: 3.2,
    scanDistance: 1.05,
    lateralScan: true,
    loopMs: 250,
    stepMs: 300,
    evadeStepMs: 160,
    evadeRadius: 5,
    evadeRetryMs: 1500,
    equipRetryMs: 1500,
    noPickaxeRetryMs: 5000,
    digFailRetryMs: 1500,
    sprint: false,
    maxBlocksPerCycle: 0,
    betweenCycleMs: 400
  },
  foraging: {
    // Sama seperti mining: jalan kalau kapak tersedia, tapi tetap tunduk pada
    // startup.stopAll saat proses baru saja dinyalakan.
    enabled: true,
    axeNames: [],
    logs: [],
    ignore: [],
    reach: 3.2,
    scanDistance: 1.05,
    lateralScan: true,
    loopMs: 250,
    stepMs: 300,
    evadeStepMs: 160,
    evadeRadius: 5,
    evadeRetryMs: 1500,
    equipRetryMs: 1500,
    noAxeRetryMs: 5000,
    chopFailRetryMs: 1500,
    sprint: false,
    maxLogsPerCycle: 0,
    betweenCycleMs: 400,
    searchRadius: 8,
    maxTreeLogs: 64,
    treeScanMs: 500,
    unreachableRetryMs: 5000,
    jumpWhenBlocked: true,
    jumpCooldownMs: 450,
    jumpMs: 320
  },
  shop: {
    enabled: false,
    mode: 'gui',
    command: '/shop',
    items: ['carrot', 'wheat', 'cooked_beef'],
    amount: 64,
    amounts: {},
    intervalMs: 300000,
    buyIntervalMs: 1500,
    openDelayMs: 1500,
    dumpDelayMs: 1000,
    maxBuyPerCycle: 8,
    dumpWhenFull: true,
    reserveSlots: 1,
    shiftBuy: false,
    closeAfter: true,
    keep: ['shield', 'elytra', 'totem_of_undying']
  },
  farm: {
    enabled: false,
    area: { x: 0, y: 64, z: 0, radius: 8 },
    crops: ['carrots', 'wheat', 'potatoes'],
    scanHeight: 2,
    scanIntervalMs: 15000,
    harvestIntervalMs: 400,
    approachStepMs: 150,
    approachAttempts: 12,
    reach: 3.2,
    walkToRadius: 24,
    maxWalkDistance: 64,
    autoDiscover: true,
    searchRadius: 32,
    searchIntervalMs: 30000,
    walkTimeoutMs: 8000,
    walkStepMs: 250,
    dropWaitMs: 1500,
    dropStepMs: 150,
    pickupRadius: 12,
    pickupStepMs: 150,
    pickupAttempts: 14,
    dropMemoryMs: 120000,
    sweepDrops: true,
    sweepLimit: 8,
    maxPerCycle: 0,
    betweenCycleMs: 600,
    pathRadius: 24,
    replant: true,
    replantItem: null,
    useTool: true,
    cropWalkSteps: 0,
    chaseRange: 0,
    harvestCooldownMs: 60000,
    jumpToClimb: false,
    jumpCooldownMs: 1500,
    sprint: false
  },
  reconnect: { baseMs: 6000, maxMs: 180000, factor: 1.8, jitter: 0.3, maxAttempts: 0, afkKickExtraMs: 90000, deniedKickExtraMs: 180000 },
  logging: { level: 'info', file: './logs/afk-bot.log', color: true, logChat: true, maxLogFileBytes: 5242880 },
  console: { enabled: true, commandPrefix: '!' },
  // API kontrol lokal (dipakai discord-bot lewat HTTP). Wajib diisi token kalau
  // diaktifkan, karena proses ini bisa menyalakan/mematikan bot.
  api: { enabled: false, host: '127.0.0.1', port: 8787, token: null, logRequests: true }
};

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeDeep(base, override) {
  const result = { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (value === undefined) continue;
    result[key] = isPlainObject(value) && isPlainObject(base[key]) ? mergeDeep(base[key], value) : value;
  }
  return result;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const body = token.slice(2);
    const eq = body.indexOf('=');
    if (eq !== -1) {
      args[body.slice(0, eq)] = body.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args[body] = argv[i + 1];
      i += 1;
    } else {
      args[body] = true;
    }
  }
  return args;
}

function coerce(raw) {
  if (typeof raw !== 'string') return raw;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  if (raw !== '' && !Number.isNaN(Number(raw))) return Number(raw);
  return raw;
}

function fromEnv(env) {
  const out = {};
  if (env.MC_HOST) out.server = { host: env.MC_HOST };
  if (env.MC_PORT) out.server = { ...out.server, port: Number(env.MC_PORT) };
  if (env.MC_USERNAME) out.account = { ...out.account, username: env.MC_USERNAME };
  if (env.MC_EDITION) out.edition = env.MC_EDITION;
  if (env.MC_VERSION) out.version = env.MC_VERSION;
  if (env.MC_BEDROCK_CONNECT_TIMEOUT_MS) {
    out.bedrock = { ...out.bedrock, connectTimeoutMs: Number(env.MC_BEDROCK_CONNECT_TIMEOUT_MS) };
  }
  if (env.MC_BEDROCK_SKIP_PING) {
    out.bedrock = {
      ...out.bedrock,
      skipPing: env.MC_BEDROCK_SKIP_PING !== '0' && env.MC_BEDROCK_SKIP_PING !== 'false'
    };
  }
  if (env.MC_REGISTER_MODE) out.register = { mode: env.MC_REGISTER_MODE };
  if (env.MC_REGISTER_PASSWORD) out.register = { ...out.register, password: env.MC_REGISTER_PASSWORD };
  if (env.MC_NO_REGISTER) out.register = { enabled: false };
  if (env.MC_AFK_MODE) out.afk = { mode: env.MC_AFK_MODE };
  if (env.MC_AFK_INTERVAL) {
    const interval = Number(env.MC_AFK_INTERVAL);
    out.afk = { ...out.afk, minIntervalMs: interval, maxIntervalMs: interval };
  }
  if (env.MC_COMBAT) out.combat = { enabled: env.MC_COMBAT !== '0' && env.MC_COMBAT !== 'false' };
  if (env.MC_ALCHEMY) out.alchemy = { enabled: env.MC_ALCHEMY !== '0' && env.MC_ALCHEMY !== 'false' };
  if (env.MC_ARCHERY) out.archery = { enabled: env.MC_ARCHERY !== '0' && env.MC_ARCHERY !== 'false' };
  if (env.MC_ARCHERY_RANGE) out.archery = { ...out.archery, range: Number(env.MC_ARCHERY_RANGE) };
  if (env.MC_ARCHERY_CHARGE_MS) out.archery = { ...out.archery, chargeMs: Number(env.MC_ARCHERY_CHARGE_MS) };
  if (env.MC_FISHING) out.fishing = { enabled: env.MC_FISHING !== '0' && env.MC_FISHING !== 'false' };
  if (env.MC_FISHING_ONCE) {
    out.fishing = { ...out.fishing, once: env.MC_FISHING_ONCE !== '0' && env.MC_FISHING_ONCE !== 'false' };
  }
  if (env.MC_FISHING_AIM_WATER) {
    out.fishing = {
      ...out.fishing,
      aimAtWater: env.MC_FISHING_AIM_WATER !== '0' && env.MC_FISHING_AIM_WATER !== 'false'
    };
  }
  if (env.MC_FISHING_WATER_RADIUS) {
    out.fishing = { ...out.fishing, waterRadius: Number(env.MC_FISHING_WATER_RADIUS) };
  }
  if (env.MC_FISHING_VERIFY_WATER) {
    out.fishing = {
      ...out.fishing,
      verifyWater: env.MC_FISHING_VERIFY_WATER !== '0' && env.MC_FISHING_VERIFY_WATER !== 'false'
    };
  }
  if (env.MC_FISHING_WATER_CHECK_MS) {
    out.fishing = { ...out.fishing, waterCheckDelayMs: Number(env.MC_FISHING_WATER_CHECK_MS) };
  }
  if (env.MC_FISHING_WATER_RETRIES) {
    out.fishing = { ...out.fishing, maxWaterRetries: Number(env.MC_FISHING_WATER_RETRIES) };
  }
  if (env.MC_MINING) out.mining = { enabled: env.MC_MINING !== '0' && env.MC_MINING !== 'false' };
  if (env.MC_FORAGING) out.foraging = { enabled: env.MC_FORAGING !== '0' && env.MC_FORAGING !== 'false' };
  if (env.MC_START_STOPALL) {
    out.startup = { stopAll: env.MC_START_STOPALL !== '0' && env.MC_START_STOPALL !== 'false' };
  }
  if (env.MC_BACK_ON_DEATH !== undefined) {
    out.survival = {
      ...out.survival,
      backOnDeath: env.MC_BACK_ON_DEATH !== '0' && env.MC_BACK_ON_DEATH !== 'false'
    };
  }
  if (env.MC_BACK_COMMAND) out.survival = { ...out.survival, backCommand: env.MC_BACK_COMMAND };
  if (env.MC_BACK_DELAY_MS) out.survival = { ...out.survival, backDelayMs: Number(env.MC_BACK_DELAY_MS) };
  if (env.MC_BACK_RETRY_COUNT) out.survival = { ...out.survival, backRetryCount: Number(env.MC_BACK_RETRY_COUNT) };
  if (env.MC_BACK_RETRY_INTERVAL_MS) out.survival = { ...out.survival, backRetryIntervalMs: Number(env.MC_BACK_RETRY_INTERVAL_MS) };
  if (env.MC_REJOIN_ON_KICK !== undefined) {
    out.survival = {
      ...out.survival,
      rejoinOnKick: env.MC_REJOIN_ON_KICK !== '0' && env.MC_REJOIN_ON_KICK !== 'false'
    };
  }
  if (env.MC_REJOIN_COMMAND) out.survival = { ...out.survival, rejoinCommand: env.MC_REJOIN_COMMAND };
  if (env.MC_REJOIN_PATTERN) out.survival = { ...out.survival, rejoinPattern: env.MC_REJOIN_PATTERN };
  if (env.MC_REJOIN_DELAY_MS) out.survival = { ...out.survival, rejoinDelayMs: Number(env.MC_REJOIN_DELAY_MS) };
  if (env.MC_REJOIN_COOLDOWN_MS) {
    out.survival = { ...out.survival, rejoinCooldownMs: Number(env.MC_REJOIN_COOLDOWN_MS) };
  }
  if (env.MC_SHOP) out.shop = { enabled: env.MC_SHOP !== '0' && env.MC_SHOP !== 'false' };
  if (env.MC_SHOP_COMMAND) out.shop = { ...out.shop, command: env.MC_SHOP_COMMAND };
  if (env.MC_FARM) out.farm = { enabled: env.MC_FARM !== '0' && env.MC_FARM !== 'false' };
  if (env.MC_LOG_LEVEL) out.logging = { level: env.MC_LOG_LEVEL };
  if (env.MC_API) out.api = { enabled: env.MC_API !== '0' && env.MC_API !== 'false' };
  if (env.MC_API_HOST) out.api = { ...out.api, host: env.MC_API_HOST };
  if (env.MC_API_PORT) out.api = { ...out.api, port: Number(env.MC_API_PORT) };
  if (env.MC_API_TOKEN) out.api = { ...out.api, token: env.MC_API_TOKEN };
  // Platform PaaS (Railway, Heroku) hanya menjangkau service yang bind ke
  // 0.0.0.0 dan memberi PORT sendiri, jadi pakai keduanya kalau terdeteksi.
  if (env.PORT && !env.MC_API_PORT) out.api = { ...out.api, port: Number(env.PORT) };
  if ((env.RAILWAY_ENVIRONMENT || env.RAILWAY_SERVICE_ID) && !env.MC_API_HOST) {
    out.api = { ...out.api, host: '0.0.0.0' };
  }
  return out;
}

function fromArgs(args) {
  const out = {};
  if (args.host) out.server = { host: args.host };
  if (args.port) out.server = { ...out.server, port: Number(args.port) };
  if (args.username || args.name) out.account = { ...out.account, username: args.username || args.name };
  if (args.edition) out.edition = args.edition;
  if (args.version) out.version = args.version;
  if (args.register) out.register = { mode: args.register };
  if (args.registerPassword) out.register = { ...out.register, password: args.registerPassword };
  if (args.noRegister) out.register = { enabled: false };
  if (args.log) out.logging = { level: args.log };
  if (args.afk) out.afk = { mode: args.afk };
  if (args.afkInterval) {
    out.afk = { ...out.afk, minIntervalMs: Number(args.afkInterval), maxIntervalMs: Number(args.afkInterval) };
  }
  if (args.noFile) out.logging = { file: null };
  if (args.combat) out.combat = { enabled: true };
  if (args.alchemy !== undefined) {
    out.alchemy = { enabled: args.alchemy !== false && args.alchemy !== 'false' && args.alchemy !== '0' };
  }
  if (args.noAlchemy || args['no-alchemy']) out.alchemy = { enabled: false };
  if (args.archery !== undefined) {
    out.archery = { enabled: args.archery !== false && args.archery !== 'false' && args.archery !== '0' };
  }
  if (args.noArchery || args['no-archery']) out.archery = { enabled: false };
  if (args.fishing !== undefined) {
    out.fishing = { enabled: args.fishing !== false && args.fishing !== 'false' && args.fishing !== '0' };
  }
  if (args.noFishing || args['no-fishing']) out.fishing = { enabled: false };
  if (args.fishingLoop || args['fishing-loop']) out.fishing = { ...(out.fishing || {}), once: false };
  if (args.fishingAimWater !== undefined) {
    out.fishing = {
      ...(out.fishing || {}),
      aimAtWater: args.fishingAimWater !== false && args.fishingAimWater !== 'false' && args.fishingAimWater !== '0'
    };
  }
  if (args.noFishingAimWater || args['no-fishing-aim-water']) {
    out.fishing = { ...(out.fishing || {}), aimAtWater: false };
  }
  if (args.fishingWaterRadius || args['fishing-water-radius']) {
    out.fishing = {
      ...(out.fishing || {}),
      waterRadius: Number(args.fishingWaterRadius || args['fishing-water-radius'])
    };
  }
  if (args.fishingVerifyWater !== undefined) {
    out.fishing = {
      ...(out.fishing || {}),
      verifyWater: args.fishingVerifyWater !== false
        && args.fishingVerifyWater !== 'false'
        && args.fishingVerifyWater !== '0'
    };
  }
  if (args.noFishingVerifyWater || args['no-fishing-verify-water']) {
    out.fishing = { ...(out.fishing || {}), verifyWater: false };
  }
  if (args.fishingWaterCheckMs || args['fishing-water-check-ms']) {
    out.fishing = {
      ...(out.fishing || {}),
      waterCheckDelayMs: Number(args.fishingWaterCheckMs || args['fishing-water-check-ms'])
    };
  }
  if (args.fishingWaterRetries !== undefined) {
    out.fishing = { ...(out.fishing || {}), maxWaterRetries: Number(args.fishingWaterRetries) };
  }
  if (args.mining !== undefined) {
    out.mining = { enabled: args.mining !== false && args.mining !== 'false' && args.mining !== '0' };
  }
  if (args.noMining || args['no-mining']) out.mining = { enabled: false };
  if (args.foraging !== undefined) {
    out.foraging = { enabled: args.foraging !== false && args.foraging !== 'false' && args.foraging !== '0' };
  }
  if (args.noForaging || args['no-foraging']) out.foraging = { enabled: false };
  if (args.noStopAll || args['no-stopall']) out.startup = { stopAll: false };
  if (args.shop) out.shop = { ...(out.shop || {}), enabled: true, command: args.shop };
  if (args.farm) out.farm = { enabled: true };
  if (args.api) out.api = { enabled: true };
  if (args.apiHost) out.api = { ...out.api, host: args.apiHost };
  if (args.apiPort) out.api = { ...out.api, port: Number(args.apiPort) };
  if (args.apiToken) out.api = { ...out.api, token: args.apiToken };
  return out;
}

function readLocalEnvFile(file) {
  // .env.local dipakai untuk setting mesin ini saja (token API, port, dst) dan
  // tidak ikut ter-commit. Nilai asli dari environment selalu menang.
  if (!file || !fs.existsSync(file)) return {};
  const out = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').trim().replace(/^export\s+/, '');
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1).trim();
    }
    if (key) out[key] = value;
  }
  return out;
}

function loadConfig(argv = process.argv.slice(2), env = process.env) {
  const root = path.join(__dirname, '..');
  // MC_ENV_FILE menunjuk file .env lain (dipakai test), default .env.local.
  const localEnvFile = env.MC_ENV_FILE ? path.resolve(env.MC_ENV_FILE) : path.join(root, '.env.local');
  const fileEnv = env.MC_NO_ENV_FILE ? {} : readLocalEnvFile(localEnvFile);
  const mergedEnv = { ...fileEnv, ...env };
  const configPath = mergedEnv.MC_CONFIG ? path.resolve(mergedEnv.MC_CONFIG) : path.join(root, 'config.json');
  let fileConfig = {};
  if (fs.existsSync(configPath)) {
    fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }

  if (mergedEnv.MC_CONFIG_JSON) {
    try {
      fileConfig = mergeDeep(fileConfig, JSON.parse(mergedEnv.MC_CONFIG_JSON));
    } catch (err) {
      process.stderr.write(`MC_CONFIG_JSON tidak bisa di-parse, diabaikan: ${err.message}\n`);
    }
  }

  const args = parseArgs(argv);
  const argsConfig = fromArgs(args);
  const envConfig = fromEnv(mergedEnv);

  let config = mergeDeep(DEFAULTS, fileConfig);
  config = mergeDeep(config, envConfig);
  config = mergeDeep(config, argsConfig);

  config.server.port = Number(config.server.port);
  config.edition = String(config.edition || 'java').trim().toLowerCase();
  if (config.edition !== 'java' && config.edition !== 'bedrock') {
    throw new Error(`edition tidak dikenal: ${JSON.stringify(config.edition)} (pakai "java" atau "bedrock")`);
  }
  if (!config.startup || typeof config.startup !== 'object') config.startup = { ...DEFAULTS.startup };
  config.startup.stopAll = config.startup.stopAll !== false
    && config.startup.stopAll !== '0'
    && config.startup.stopAll !== 'false';
  config.join.spawnTimeoutMs = Number(config.join.spawnTimeoutMs);
  if (!config.bedrock || typeof config.bedrock !== 'object') config.bedrock = { ...DEFAULTS.bedrock };
  config.bedrock.connectTimeoutMs = Math.min(
    120000,
    Math.max(1000, Number(config.bedrock.connectTimeoutMs) || DEFAULTS.bedrock.connectTimeoutMs)
  );
  config.bedrock.skipPing = config.bedrock.skipPing !== false
    && config.bedrock.skipPing !== '0'
    && config.bedrock.skipPing !== 'false';
  if (!config.survival || typeof config.survival !== 'object') config.survival = { ...DEFAULTS.survival };
  config.survival = { ...DEFAULTS.survival, ...config.survival };
  config.survival.backOnDeath = config.survival.backOnDeath !== false
    && config.survival.backOnDeath !== '0'
    && config.survival.backOnDeath !== 'false';
  config.survival.backCommand = typeof config.survival.backCommand === 'string' && config.survival.backCommand.trim()
    ? config.survival.backCommand.trim()
    : DEFAULTS.survival.backCommand;
  config.survival.backDelayMs = Math.min(
    10000,
    Math.max(0, Number(config.survival.backDelayMs) || 0)
  );
  config.survival.backTimeoutMs = Math.min(
    60000,
    Math.max(100, Number(config.survival.backTimeoutMs) || DEFAULTS.survival.backTimeoutMs)
  );
  const backRetryCount = Number(config.survival.backRetryCount);
  config.survival.backRetryCount = Number.isFinite(backRetryCount)
    ? Math.min(10, Math.max(0, Math.floor(backRetryCount)))
    : DEFAULTS.survival.backRetryCount;
  config.survival.backRetryIntervalMs = Math.min(
    10000,
    Math.max(250, Number(config.survival.backRetryIntervalMs) || DEFAULTS.survival.backRetryIntervalMs)
  );
  config.survival.rejoinOnKick = config.survival.rejoinOnKick !== false
    && config.survival.rejoinOnKick !== '0'
    && config.survival.rejoinOnKick !== 'false';
  config.survival.rejoinCommand = typeof config.survival.rejoinCommand === 'string' && config.survival.rejoinCommand.trim()
    ? config.survival.rejoinCommand.trim()
    : DEFAULTS.survival.rejoinCommand;
  config.survival.rejoinPattern = typeof config.survival.rejoinPattern === 'string' && config.survival.rejoinPattern.trim()
    ? config.survival.rejoinPattern.trim()
    : DEFAULTS.survival.rejoinPattern;
  config.survival.rejoinDelayMs = Math.min(
    60000,
    Math.max(0, Number(config.survival.rejoinDelayMs) || 0)
  );
  config.survival.rejoinCooldownMs = Math.min(
    300000,
    Math.max(0, Number(config.survival.rejoinCooldownMs) || 0)
  );
  config.register.delayMs = Number(config.register.delayMs);
  config.register.retryMs = Number(config.register.retryMs);
  config.register.maxAttempts = Number(config.register.maxAttempts);
  config.register.maxAuthFailures = Number(config.register.maxAuthFailures);
  config.afk.minIntervalMs = Number(config.afk.minIntervalMs);
  config.afk.maxIntervalMs = Number(config.afk.maxIntervalMs);
  if (config.afk.maxIntervalMs < config.afk.minIntervalMs) {
    config.afk.maxIntervalMs = config.afk.minIntervalMs;
  }

  config.combat.range = Number(config.combat.range) || 12;
  // false = jangandekati: target langsung dipukul dari posisi bot, jadi bot
  // tidak akan pernah dicoret karena gagal mendekati mob.
  config.combat.approach = config.combat.approach !== false;
  config.combat.attackRange = Math.max(0.5, Number(config.combat.attackRange) || 3);
  config.combat.intervalMs = Math.max(100, Number(config.combat.intervalMs) || 500);
  // 0 = spam tanpa jeda (auto clicker), combat.js yang membatasi minimalnya
  // supaya loop tidak jadi spinning 100% CPU.
  config.combat.attackCooldownMs = Math.min(
    2000,
    Math.max(0, Number(config.combat.attackCooldownMs) || 0)
  );
  // Jeda minimum antar serangan: 0 = tanpa patokan, lebih besar dari jeda klik
  // mana pun (batas 2000 ms) supaya setiap pukulan benar-benar masuk full.
  const rawAttackDelay = Number(config.combat.attackDelayMs);
  config.combat.attackDelayMs = Number.isFinite(rawAttackDelay) && rawAttackDelay >= 0
    ? rawAttackDelay
    : DEFAULTS.combat.attackDelayMs;
  // CPS acak: hanya dipakai kalau cpsMin valid. Batas mengikuti jeda ayunan
  // (25-2000 ms), jadi "40" = secepat batas, 0.5 = satu klik tiap 2 detik.
  const MIN_CLICK_CPS = 1000 / MAX_ATTACK_INTERVAL;
  const MAX_CLICK_CPS = 1000 / MIN_ATTACK_INTERVAL;
  for (const key of ['cpsMin', 'cpsMax']) {
    const raw = Number(config.combat[key]);
    config.combat[key] = Number.isFinite(raw) && raw > 0
      ? Math.min(MAX_CLICK_CPS, Math.max(MIN_CLICK_CPS, raw))
      : null;
  }
  if (config.combat.cpsMax !== null && config.combat.cpsMin !== null && config.combat.cpsMax < config.combat.cpsMin) {
    config.combat.cpsMax = config.combat.cpsMin;
  }
  config.combat.equipRetryMs = Math.max(0, Number(config.combat.equipRetryMs) || 1000);
      // Bidikan dibatasi di dalam hitbox mob (0..1.8 blok dari kakinya).
      if (config.combat.aimHeight !== undefined) {
        config.combat.aimHeight = Math.min(1.8, Math.max(0, Number(config.combat.aimHeight) || 0));
      }
  config.combat.stuckTimeoutMs = Math.max(500, Number(config.combat.stuckTimeoutMs) || 3000);
  config.combat.giveUpMs = Math.max(1000, Number(config.combat.giveUpMs) || 15000);
  config.combat.jumpWhenBlocked = config.combat.jumpWhenBlocked !== false;
  if (!Array.isArray(config.combat.whitelist)) config.combat.whitelist = [];
  if (!Array.isArray(config.combat.holdStill)) config.combat.holdStill = [];
  else config.combat.holdStill = config.combat.holdStill.filter((entry) => typeof entry === 'string' && entry.trim());
  if (!Array.isArray(config.combat.ignore)) config.combat.ignore = [];

  if (!config.archery || typeof config.archery !== 'object') config.archery = { ...DEFAULTS.archery };
  config.archery.enabled = config.archery.enabled === true;
  config.archery.range = Math.min(64, Math.max(1, Math.floor(Number(config.archery.range) || 16)));
  for (const key of ['bowNames', 'arrowNames']) {
    if (!Array.isArray(config.archery[key])) config.archery[key] = [];
    else config.archery[key] = config.archery[key].map((name) => String(name).trim()).filter((name) => name.length > 0);
  }
  config.archery.requireArrows = config.archery.requireArrows !== false
    && config.archery.requireArrows !== '0'
    && config.archery.requireArrows !== 'false';
  config.archery.chargeMs = Math.min(5000, Math.max(100, Number(config.archery.chargeMs) || 950));
  config.archery.shotDelayMs = Math.min(10000, Math.max(100, Number(config.archery.shotDelayMs) || 450));
  config.archery.loopMs = Math.min(5000, Math.max(100, Number(config.archery.loopMs) || 250));
  config.archery.equipRetryMs = Math.min(10000, Math.max(200, Number(config.archery.equipRetryMs) || 1200));
  config.archery.arrowSpeed = Math.min(100, Math.max(5, Number(config.archery.arrowSpeed) || 42));
  config.archery.gravity = Math.min(50, Math.max(0, Number(config.archery.gravity) || 0));
  config.archery.maxLift = Math.min(3, Math.max(0, Number(config.archery.maxLift) || 0));
  config.archery.aimHeight = Math.min(3, Math.max(0, Number(config.archery.aimHeight) || 0));
  config.archery.dropCompensation = config.archery.dropCompensation !== false
    && config.archery.dropCompensation !== '0'
    && config.archery.dropCompensation !== 'false';
  config.archery.standStill = config.archery.standStill !== false
    && config.archery.standStill !== '0'
    && config.archery.standStill !== 'false';
  config.archery.attackPlayers = config.archery.attackPlayers === true;
  if (!Array.isArray(config.archery.whitelist)) config.archery.whitelist = [];
  if (!Array.isArray(config.archery.ignore)) config.archery.ignore = [];

  if (!config.fishing || typeof config.fishing !== 'object') config.fishing = { ...DEFAULTS.fishing };
  config.fishing.enabled = config.fishing.enabled === true;
  config.fishing.once = config.fishing.once !== false && config.fishing.once !== '0' && config.fishing.once !== 'false';
  config.fishing.aimAtWater = config.fishing.aimAtWater !== false
    && config.fishing.aimAtWater !== '0'
    && config.fishing.aimAtWater !== 'false';
  config.fishing.waterRadius = Math.min(
    24,
    Math.max(1, Math.floor(Number(config.fishing.waterRadius) || DEFAULTS.fishing.waterRadius))
  );
  config.fishing.verifyWater = config.fishing.verifyWater !== false
    && config.fishing.verifyWater !== '0'
    && config.fishing.verifyWater !== 'false';
  config.fishing.waterCheckDelayMs = Math.max(
    100,
    Math.floor(Number(config.fishing.waterCheckDelayMs) || DEFAULTS.fishing.waterCheckDelayMs)
  );
  const rawMaxWaterRetries = Number(config.fishing.maxWaterRetries);
  config.fishing.maxWaterRetries = Number.isFinite(rawMaxWaterRetries)
    ? Math.max(0, Math.floor(rawMaxWaterRetries))
    : DEFAULTS.fishing.maxWaterRetries;
  if (!Array.isArray(config.fishing.rodNames)) config.fishing.rodNames = [];
  else config.fishing.rodNames = config.fishing.rodNames
    .map((name) => String(name).trim())
    .filter((name) => name.length > 0);
  config.fishing.loopMs = Math.max(100, Number(config.fishing.loopMs) || DEFAULTS.fishing.loopMs);
  config.fishing.castTimeoutMs = Math.max(1000, Number(config.fishing.castTimeoutMs) || DEFAULTS.fishing.castTimeoutMs);
  config.fishing.biteTimeoutMs = Math.max(1000, Number(config.fishing.biteTimeoutMs) || DEFAULTS.fishing.biteTimeoutMs);
  config.fishing.reelDelayMs = Math.max(0, Number(config.fishing.reelDelayMs) || 0);
  config.fishing.equipRetryMs = Math.max(200, Number(config.fishing.equipRetryMs) || DEFAULTS.fishing.equipRetryMs);

  if (!config.mining || typeof config.mining !== 'object') config.mining = { ...DEFAULTS.mining };
  config.mining.enabled = config.mining.enabled === true;
  for (const key of ['pickaxeNames', 'only', 'ignore']) {
    if (!Array.isArray(config.mining[key])) config.mining[key] = [];
    else config.mining[key] = config.mining[key].map((name) => String(name).trim()).filter((name) => name.length > 0);
  }
  config.mining.reach = Math.max(1, Number(config.mining.reach) || DEFAULTS.mining.reach);
  config.mining.scanDistance = Math.min(3, Math.max(0.5, Number(config.mining.scanDistance) || DEFAULTS.mining.scanDistance));
  config.mining.lateralScan = config.mining.lateralScan !== false;
  config.mining.loopMs = Math.max(80, Number(config.mining.loopMs) || DEFAULTS.mining.loopMs);
  config.mining.stepMs = Math.max(50, Number(config.mining.stepMs) || DEFAULTS.mining.stepMs);
  config.mining.evadeStepMs = Math.max(50, Number(config.mining.evadeStepMs) || DEFAULTS.mining.evadeStepMs);
  config.mining.evadeRadius = Math.min(10, Math.max(1, Math.floor(Number(config.mining.evadeRadius) || DEFAULTS.mining.evadeRadius)));
  for (const key of ['evadeRetryMs', 'equipRetryMs', 'noPickaxeRetryMs', 'digFailRetryMs']) {
    config.mining[key] = Math.max(200, Number(config.mining[key]) || DEFAULTS.mining[key]);
  }
  config.mining.noPickaxeRetryMs = Math.max(500, config.mining.noPickaxeRetryMs);
  config.mining.sprint = config.mining.sprint === true;
  config.mining.maxBlocksPerCycle = Math.max(0, Math.floor(Number(config.mining.maxBlocksPerCycle) || 0));
  config.mining.betweenCycleMs = Math.max(0, Number(config.mining.betweenCycleMs) || 0);

  if (!config.foraging || typeof config.foraging !== 'object') config.foraging = { ...DEFAULTS.foraging };
  config.foraging.enabled = config.foraging.enabled === true;
  for (const key of ['axeNames', 'logs', 'ignore']) {
    if (!Array.isArray(config.foraging[key])) config.foraging[key] = [];
    else config.foraging[key] = config.foraging[key].map((name) => String(name).trim()).filter((name) => name.length > 0);
  }
  config.foraging.reach = Math.max(1, Number(config.foraging.reach) || DEFAULTS.foraging.reach);
  config.foraging.scanDistance = Math.min(3, Math.max(0.5, Number(config.foraging.scanDistance) || DEFAULTS.foraging.scanDistance));
  config.foraging.lateralScan = config.foraging.lateralScan !== false;
  config.foraging.loopMs = Math.max(80, Number(config.foraging.loopMs) || DEFAULTS.foraging.loopMs);
  config.foraging.stepMs = Math.max(50, Number(config.foraging.stepMs) || DEFAULTS.foraging.stepMs);
  config.foraging.evadeStepMs = Math.max(50, Number(config.foraging.evadeStepMs) || DEFAULTS.foraging.evadeStepMs);
  config.foraging.evadeRadius = Math.min(10, Math.max(1, Math.floor(Number(config.foraging.evadeRadius) || DEFAULTS.foraging.evadeRadius)));
  for (const key of ['evadeRetryMs', 'equipRetryMs', 'noAxeRetryMs', 'chopFailRetryMs']) {
    config.foraging[key] = Math.max(200, Number(config.foraging[key]) || DEFAULTS.foraging[key]);
  }
  config.foraging.noAxeRetryMs = Math.max(500, config.foraging.noAxeRetryMs);
  config.foraging.sprint = config.foraging.sprint === true;
  config.foraging.maxLogsPerCycle = Math.max(0, Math.floor(Number(config.foraging.maxLogsPerCycle) || 0));
  config.foraging.betweenCycleMs = Math.max(0, Number(config.foraging.betweenCycleMs) || 0);
  const searchRadius = Number(config.foraging.searchRadius);
  config.foraging.searchRadius = Math.min(
    16,
    Math.max(0, Number.isFinite(searchRadius) ? Math.floor(searchRadius) : DEFAULTS.foraging.searchRadius)
  );
  config.foraging.maxTreeLogs = Math.max(1, Math.floor(Number(config.foraging.maxTreeLogs) || DEFAULTS.foraging.maxTreeLogs));
  config.foraging.treeScanMs = Math.max(100, Number(config.foraging.treeScanMs) || DEFAULTS.foraging.treeScanMs);
  config.foraging.unreachableRetryMs = Math.max(200, Number(config.foraging.unreachableRetryMs) || DEFAULTS.foraging.unreachableRetryMs);
  config.foraging.jumpWhenBlocked = config.foraging.jumpWhenBlocked !== false;
  config.foraging.jumpCooldownMs = Math.max(200, Number(config.foraging.jumpCooldownMs) || DEFAULTS.foraging.jumpCooldownMs);
  config.foraging.jumpMs = Math.max(50, Math.min(1000, Number(config.foraging.jumpMs) || DEFAULTS.foraging.jumpMs));

  if (!config.alchemy || typeof config.alchemy !== 'object') config.alchemy = { ...DEFAULTS.alchemy };
  config.alchemy.enabled = config.alchemy.enabled === true;
  config.alchemy.loopMs = Math.max(100, Number(config.alchemy.loopMs) || DEFAULTS.alchemy.loopMs);
  config.alchemy.retryMs = Math.max(200, Number(config.alchemy.retryMs) || DEFAULTS.alchemy.retryMs);
  config.alchemy.idleRetryMs = Math.max(200, Number(config.alchemy.idleRetryMs) || DEFAULTS.alchemy.idleRetryMs);
  if (!Array.isArray(config.alchemy.items)) config.alchemy.items = [...DEFAULTS.alchemy.items];
  else config.alchemy.items = config.alchemy.items
    .map((name) => String(name).trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/^minecraft:/, ''))
    .filter((name) => name.length > 0);
  if (!config.alchemy.items.length) config.alchemy.items = [...DEFAULTS.alchemy.items];

  if (config.shop.mode !== 'command') config.shop.mode = 'gui';
  if (!Array.isArray(config.shop.items)) config.shop.items = [];
  if (!config.shop.amounts || typeof config.shop.amounts !== 'object') config.shop.amounts = {};
  config.shop.amount = Math.max(1, Number(config.shop.amount) || 64);
  config.shop.intervalMs = Math.max(5000, Number(config.shop.intervalMs) || 300000);
  config.shop.buyIntervalMs = Math.max(200, Number(config.shop.buyIntervalMs) || 1500);
  config.shop.maxBuyPerCycle = Math.max(0, Number(config.shop.maxBuyPerCycle) || 0);
  config.shop.reserveSlots = Math.max(0, Number(config.shop.reserveSlots) || 0);
  if (!Array.isArray(config.shop.keep)) config.shop.keep = [];
  // Auto-mancing butuh pancingannya: jangan sampai dump inventory saat penuh
  // membuang alat yang sedang dipakai bot.
  if (config.fishing.enabled && !config.shop.keep.some((name) => String(name).toLowerCase().includes('fishing_rod'))) {
    // config.shop bisa masih berbagi objek dengan DEFAULTS kalau tidak ada
    // override dari file/env: bikin objek baru supaya keep tidak menempel
    // ke config berikutnya saat fishing dimatikan.
    config.shop = { ...config.shop, keep: [...config.shop.keep, 'fishing_rod'] };
  }
  // Sama seperti pancingan: beliung tidak boleh ikut dibuang saat dump.
  const PICKAXE_ITEMS = [
    'wooden_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'golden_pickaxe',
    'gold_pickaxe', 'diamond_pickaxe', 'netherite_pickaxe'
  ];
  if (config.mining.enabled && !config.shop.keep.some((name) => PICKAXE_ITEMS.includes(String(name).toLowerCase()))) {
    config.shop = { ...config.shop, keep: [...config.shop.keep, ...PICKAXE_ITEMS] };
  }
  // Kapak tidak boleh ikut dibuang saat dump, karena foraging memakainya.
  const AXE_ITEMS = [
    'wooden_axe', 'stone_axe', 'iron_axe', 'golden_axe', 'gold_axe',
    'diamond_axe', 'netherite_axe', ...DEFAULT_AXE_NAMES,
    ...config.foraging.axeNames
  ];
  if (config.foraging.enabled) {
    const missingAxes = AXE_ITEMS.filter((name) => !config.shop.keep.includes(name));
    if (missingAxes.length) config.shop = { ...config.shop, keep: [...config.shop.keep, ...missingAxes] };
  }
  // Archery butuh bow dan panah: jangan sampai dump inventory saat penuh
  // membuang alat yang sedang dipakai bot.
  if (config.archery.enabled) {
    const ARCHERY_ITEMS = [...DEFAULT_BOW_NAMES, ...DEFAULT_ARROW_NAMES,
      ...config.archery.bowNames, ...config.archery.arrowNames];
    const missing = ARCHERY_ITEMS.filter((name) => !config.shop.keep.includes(name));
    if (missing.length) config.shop = { ...config.shop, keep: [...config.shop.keep, ...missing] };
  }

  if (!config.farm.area || typeof config.farm.area !== 'object') config.farm.area = { x: 0, y: 64, z: 0, radius: 8 };
  for (const axis of ['x', 'y', 'z']) {
    if (config.farm.area[axis] !== null && config.farm.area[axis] !== undefined) {
      config.farm.area[axis] = Number(config.farm.area[axis]);
    }
  }
  config.farm.area.radius = Math.min(32, Math.max(1, Number(config.farm.area.radius) || 8));
  // Kotak lahan: min/max X dan Z, boleh jauh lebih lebar dari radius 32.
  if (config.farm.area.bounds && typeof config.farm.area.bounds === 'object' && !Array.isArray(config.farm.area.bounds)) {
    const bounds = config.farm.area.bounds;
    for (const key of ['minX', 'maxX', 'minZ', 'maxZ']) bounds[key] = Number(bounds[key]);
    if (![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every((value) => Number.isFinite(value))) {
      throw new Error('farm.area.bounds harus punya minX, maxX, minZ, maxZ (angka) untuk memanen lahan berbentuk kotak');
    }
    if (bounds.minX > bounds.maxX) [bounds.minX, bounds.maxX] = [bounds.maxX, bounds.minX];
    if (bounds.minZ > bounds.maxZ) [bounds.minZ, bounds.maxZ] = [bounds.maxZ, bounds.minZ];
    const sizeX = bounds.maxX - bounds.minX + 1;
    const sizeZ = bounds.maxZ - bounds.minZ + 1;
    if (sizeX > MAX_FARM_SPAN || sizeZ > MAX_FARM_SPAN) {
      throw new Error(`farm.area.bounds terlalu lebar (${sizeX}x${sizeZ} blok, maks ${MAX_FARM_SPAN} blok per sisi)`);
    }
  }
  if (!Array.isArray(config.farm.crops) || !config.farm.crops.length) config.farm.crops = ['carrots'];
  config.farm.scanIntervalMs = Math.max(2000, Number(config.farm.scanIntervalMs) || 15000);
  config.farm.harvestIntervalMs = Math.max(100, Number(config.farm.harvestIntervalMs) || 400);
  config.farm.maxPerCycle = Math.max(0, Number(config.farm.maxPerCycle) || 0);
  config.farm.scanHeight = Math.min(6, Math.max(1, Number(config.farm.scanHeight) || 2));
  config.farm.walkToRadius = Math.max(0, Number(config.farm.walkToRadius) || 0);
  config.farm.maxWalkDistance = Math.max(0, Number(config.farm.maxWalkDistance) || 0);
  config.farm.walkTimeoutMs = Math.max(1000, Number(config.farm.walkTimeoutMs) || 8000);
  config.farm.dropWaitMs = Math.max(0, Number(config.farm.dropWaitMs) || 0);
  config.farm.approachAttempts = Math.max(1, Number(config.farm.approachAttempts) || 12);
  config.farm.pickupAttempts = Math.max(1, Number(config.farm.pickupAttempts) || 14);
    // 0 = tanpa batas (default): panen terus sampai lahan habis atau di-stop
    const cropWalkSteps = Number(config.farm.cropWalkSteps);
    config.farm.cropWalkSteps = Number.isFinite(cropWalkSteps) && cropWalkSteps > 0
      ? Math.min(10000, Math.floor(cropWalkSteps))
      : 0;
    const chaseRange = Number(config.farm.chaseRange);
    config.farm.chaseRange = Number.isFinite(chaseRange) && chaseRange > 0
      ? Math.min(64, chaseRange)
      : 0;
    config.farm.pathRadius = Math.min(48, Math.max(4, Number(config.farm.pathRadius) || 24));
    config.farm.betweenCycleMs = Math.max(200, Number(config.farm.betweenCycleMs) || 600);
  config.farm.harvestCooldownMs = Math.max(0, Number(config.farm.harvestCooldownMs) || 0);
  config.farm.jumpCooldownMs = Math.max(500, Number(config.farm.jumpCooldownMs) || 1500);
  config.farm.jumpToClimb = config.farm.jumpToClimb === true;
  config.farm.sprint = config.farm.sprint === true;
  if (config.farm.enabled && ![config.farm.area.x, config.farm.area.y, config.farm.area.z].every((value) => Number.isFinite(value))) {
    throw new Error('farm.area harus punya x, y, dan z (angka) untuk memanen lahan');
  }
  if (typeof config.version === 'string' && config.version !== '' && !Number.isNaN(Number(config.version))) {
    config.version = Number(config.version);
  }
  if (!config.api || typeof config.api !== 'object') config.api = { ...DEFAULTS.api };
  config.api.enabled = config.api.enabled === true;
  config.api.host = String(config.api.host || DEFAULTS.api.host);
  config.api.port = Number(config.api.port) || DEFAULTS.api.port;
  config.api.token = config.api.token === null || config.api.token === undefined || config.api.token === ''
    ? null
    : String(config.api.token);
  config.api.logRequests = config.api.logRequests !== false;
  if (config.api.enabled && ['0.0.0.0', '::'].includes(config.api.host) && !config.api.token) {
    // Jangan sampai API terbuka ke publik tanpa token.
    throw new Error(
      'api.host=0.0.0.0 (terbuka ke semua interface) wajib diisi api.token - ' +
      'pakai env MC_API_TOKEN supaya tidak ikut ter-commit'
    );
  }
  if (config.api.enabled && !config.api.token) {
    throw new Error(
      'api.enabled=true butuh api.token (isi di config.json, atau set env MC_API_TOKEN) - ' +
      'API ini bisa menyalakan/mematikan bot jadi tidak boleh dibuka tanpa token'
    );
  }
  if (config.logging.file) {
    config.logging.file = path.resolve(__dirname, '..', config.logging.file);
  }
  if (!VALID_REGISTER_MODES.includes(config.register.mode)) {
    throw new Error(
      `register.mode "${config.register.mode}" tidak dikenal (pilihan: ${VALID_REGISTER_MODES.join(', ')})`
    );
  }
  if (config.register.password !== null && config.register.password !== undefined) {
    config.register.password = String(config.register.password);
  }
  for (const key of ['commandTemplate', 'loginTemplate']) {
    const value = config.register[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string' || !value.includes('{password}')) {
      throw new Error(
        `register.${key} harus string dan memuat "{password}", dapat: ${JSON.stringify(value)}`
      );
    }
  }

  if (!config.proxy || typeof config.proxy !== 'object') config.proxy = { ...DEFAULTS.proxy };
  config.proxy.enabled = config.proxy.enabled === true || config.proxy.enabled === '1' || config.proxy.enabled === 'true';
  config.proxy.type = config.proxy.type === 'socks4' ? 'socks4' : 'socks5';
  config.proxy.host = config.proxy.host ? String(config.proxy.host).trim() : null;
  config.proxy.port = config.proxy.port === null || config.proxy.port === undefined || config.proxy.port === ''
    ? null
    : Number(config.proxy.port);
  if (config.proxy.port !== null && (!Number.isInteger(config.proxy.port) || config.proxy.port < 1 || config.proxy.port > 65535)) {
    throw new Error(`proxy.port tidak valid: ${JSON.stringify(config.proxy.port)}`);
  }
  config.proxy.username = config.proxy.username ? String(config.proxy.username) : null;
  config.proxy.password = config.proxy.password ? String(config.proxy.password) : null;
  if (config.proxy.enabled && (!config.proxy.host || !config.proxy.port)) {
    throw new Error('proxy.host dan proxy.port wajib diisi saat proxy.enabled=true');
  }

  return config;
}

module.exports = { loadConfig, mergeDeep, DEFAULTS, VALID_REGISTER_MODES };
