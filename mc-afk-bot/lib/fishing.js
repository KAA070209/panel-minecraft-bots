'use strict';

const { Vec3 } = require('vec3');

const DEFAULT_ROD_NAMES = ['fishing_rod', 'fishingrod', 'fishing_pole', 'fishing pole', 'pancing', 'pancingan'];
const BOBBER_NAMES = new Set(['fishing_bobber', 'fishingbobber', 'fishing_bobber_entity']);
const WATER_BLOCKS = new Set(['water', 'flowing_water']);
const AIR_BLOCKS = new Set(['air', 'cave_air', 'void_air']);
// Saat mancing, bot hanya boleh membidik air di depan. Memutar ke samping
// bikin lemparan ke kiri/kanan, jadi yaw tidak pernah diubah saat fishing.
const FORWARD_CONE_DEG = 20;

function normalizeName(value) {
  return String(value == null ? '' : value).toLowerCase().replace(/[\s-]+/g, '_');
}

function isFishingRod(item, extraNames = []) {
  if (!item) return false;
  const names = [...DEFAULT_ROD_NAMES, ...extraNames].map(normalizeName).filter(Boolean);
  const labels = [item.name, item.displayName, item.customName].filter(Boolean).map(normalizeName);
  if (!labels.length) return false;
  return names.some((name) => labels.some((label) => label === name || label.includes(name)));
}

// Cari pancingan di seluruh inventory. Slot hotbar lebih diprioritaskan supaya
// bot tidak perlu menukar terlalu banyak item kalau ada beberapa pancingan.
function findFishingRod(bot, options = {}) {
  if (!bot || !bot.inventory || typeof bot.inventory.items !== 'function') return null;
  const extra = Array.isArray(options.names) ? options.names : [];
  const rods = bot.inventory.items().filter((item) => isFishingRod(item, extra));
  if (!rods.length) return null;
  return rods.find((item) => Number(item.slot) >= 9 && Number(item.slot) <= 17) || rods[0];
}

function isBobberEntity(entity, bot) {
  if (!entity) return false;
  const raw = entity.name || (entity.entityType && entity.entityType.name) || entity.type;
  if (typeof raw === 'string') return BOBBER_NAMES.has(normalizeName(raw));
  const id = bot && bot.registry && bot.registry.entitiesByName && bot.registry.entitiesByName.fishing_bobber
    ? Number(bot.registry.entitiesByName.fishing_bobber.id)
    : 90;
  return Number.isFinite(id) && Number(raw) === id;
}

function findBobber(bot) {
  if (!bot || !bot.entities) return null;
  for (const entity of Object.values(bot.entities)) {
    if (isBobberEntity(entity, bot)) return entity;
  }
  return null;
}

// Mineflayer mendeteksi gigitan dari partikel "fishing"/"bubble" di sekitar
// bobber. Pakai aturan yang sama, tapi versi packet lama dan baru sama-sama
// diterima (amount vs particles, particle.type vs particleId).
function isBiteParticle(packet, bobber, bot) {
  if (!packet || !bobber || !bobber.position) return false;
  const amount = packet.amount === undefined ? packet.particles : packet.amount;
  if (!Number.isFinite(Number(amount)) || Number(amount) < 6) return false;
  if (!Number.isFinite(Number(packet.x)) || !Number.isFinite(Number(packet.z))) return false;

  let name = packet.particle;
  if (name && typeof name === 'object') name = name.type === undefined ? name.name : name.type;
  // Packet versi lama memakai particleId, versi baru memakai particle.type.
  if (name === undefined || name === null) name = packet.particleId;
  let match = false;
  if (typeof name === 'string') {
    match = /fishing|bubble/.test(normalizeName(name));
  } else if (name !== undefined && name !== null) {
    const registry = bot && bot.registry;
    const ids = ['fishing', 'bubble']
      .map((key) => registry && registry.particlesByName && registry.particlesByName[key])
      .map((entry) => (entry && typeof entry === 'object' ? entry.id : entry))
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id));
    match = ids.includes(Number(name));
  }
  if (!match) return false;

  const dx = Number(packet.x) - bobber.position.x;
  const dz = Number(packet.z) - bobber.position.z;
  return Math.hypot(dx, dz) <= 1.23;
}

function duration(value, fallback, minimum) {
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum ? number : fallback;
}

function blockName(block) {
  if (!block || typeof block.name !== 'string') return '';
  // Terima baik "water" maupun "minecraft:water".
  return normalizeName(block.name).replace(/^minecraft[:_]/, '');
}

function isWaterBlock(block) {
  return WATER_BLOCKS.has(blockName(block));
}

// Cari permukaan air terdekat di sekitar bot. Air yang tertutup blok padat
// (atau masih di bawah permukaan air lain) dilewati karena bobber tidak bisa
// dilempar ke sana.
function findWater(bot, options = {}) {
  if (!bot || !bot.entity || !bot.entity.position || typeof bot.blockAt !== 'function') return null;
  const radius = Math.max(1, Math.min(24, Math.floor(duration(options.radius, 8, 1))));
  const base = bot.entity.position;
  const originX = Math.floor(base.x);
  const originY = Math.floor(base.y);
  const originZ = Math.floor(base.z);
  // options.yaw membatasi pencarian ke depan (dipakai auto-mancing). Tanpa yaw,
  // findWater tetap mencari ke segala arah seperti pemakaian langsung/lainnya.
  const forwardYaw = Number(options.yaw);
  const rawCone = Number(options.coneDeg);
  const coneRad = (Math.max(0, Math.min(90, Number.isFinite(rawCone) ? rawCone : FORWARD_CONE_DEG)) * Math.PI) / 180;
  const block = (x, y, z) => {
    try {
      return bot.blockAt(new Vec3(x, y, z));
    } catch {
      return null;
    }
  };

  // Cincin dari dalam ke luar supaya air terdekat dipilih. Dy dicek lebih
  // dulu dari permukaan setinggi kaki, baru yang lebih rendah/tinggi.
  for (let ring = 0; ring <= radius; ring += 1) {
    for (const dy of [-1, 0, -2, 1]) {
      for (let dx = -ring; dx <= ring; dx += 1) {
        for (let dz = -ring; dz <= ring; dz += 1) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dz) !== ring) continue;
          const x = originX + dx;
          const y = originY + dy;
          const z = originZ + dz;
          if (Number.isFinite(forwardYaw)) {
            const toward = Math.atan2(-(x + 0.5 - base.x), -(z + 0.5 - base.z));
            const diff = Math.atan2(Math.sin(toward - forwardYaw), Math.cos(toward - forwardYaw));
            if (Math.abs(diff) > coneRad) continue;
          }
          if (!isWaterBlock(block(x, y, z))) continue;
          if (!AIR_BLOCKS.has(blockName(block(x, y + 1, z)))) continue;
          return {
            x: x + 0.5,
            y: y + 0.5,
            z: z + 0.5,
            blockX: x,
            blockY: y,
            blockZ: z,
            dy,
            distance: Math.hypot(x + 0.5 - base.x, z + 0.5 - base.z)
          };
        }
      }
    }
  }
  return null;
}

// Cek apakah bobber benar-benar jatuh di air. Posisi bobber bisa sedikit di
// atas permukaan, jadi blok di posisinya dan satu blok di bawahnya sama-sama
// diperiksa. null = chunk belum termuat, tidak dianggap salah lempar.
function bobberInWater(bot, bobber) {
  if (!bot || !bobber || !bobber.position || typeof bot.blockAt !== 'function') return null;
  const position = bobber.position;
  const points = [position, new Vec3(position.x, position.y - 1, position.z)];
  let sawBlock = false;
  for (const point of points) {
    let block = null;
    try {
      block = bot.blockAt(point);
    } catch {
      block = null;
    }
    if (!block) continue;
    sawBlock = true;
    if (isWaterBlock(block)) return true;
  }
  return sawBlock ? false : null;
}

function attachFishing(bot, config, logger, hooks = {}) {
  const settings = (config && config.fishing) || {};
  const log = logger || { debug() {}, info() {}, warn() {}, success() {} };
  const combatBusy = typeof hooks.combatBusy === 'function' ? hooks.combatBusy : () => false;
  const archeryBusy = typeof hooks.archeryBusy === 'function' ? hooks.archeryBusy : () => false;
  function yielding() {
    try {
      return combatBusy() === true || archeryBusy() === true;
    } catch {
      return false;
    }
  }

  const rodNames = Array.isArray(settings.rodNames) ? settings.rodNames.map(String) : [];
  // Default: lempar sekali lalu diam. Server yang melanjutkan auto-fishing,
  // jadi bot tidak perlu mendeteksi gigitan/reel/cast ulang.
  const once = settings.once !== false && settings.once !== '0' && settings.once !== 'false';
  const loopMs = Math.max(100, duration(settings.loopMs, 500, 1));
  const biteTimeoutMs = Math.max(1000, duration(settings.biteTimeoutMs, 25000, 1));
  const castTimeoutMs = Math.min(biteTimeoutMs, Math.max(1000, duration(settings.castTimeoutMs, 4000, 1)));
  const reelDelayMs = Math.max(0, duration(settings.reelDelayMs, 800, 0));
  const equipRetryMs = Math.max(200, duration(settings.equipRetryMs, 1500, 1));
  // Default: cari air dulu lalu arahkan bidikan ke sana sebelum melempar.
  // false = lempar mengikuti arah bot terakhir (misal diatur manual).
  const aimAtWaterEnabled = settings.aimAtWater !== false
    && settings.aimAtWater !== '0'
    && settings.aimAtWater !== 'false';
  const waterRadius = Math.max(1, Math.min(24, Math.floor(duration(settings.waterRadius, 12, 1))));
  // Setelah lempar, cek bobber. Kalau tidak masuk air, tarik lalu lempar lagi.
  const verifyWaterEnabled = settings.verifyWater !== false
    && settings.verifyWater !== '0'
    && settings.verifyWater !== 'false';
  const waterCheckDelayMs = Math.min(biteTimeoutMs, Math.max(100, duration(settings.waterCheckDelayMs, 1500, 1)));
  const rawMaxWaterRetries = Number(settings.maxWaterRetries);
  const maxWaterRetries = Number.isFinite(rawMaxWaterRetries)
    ? Math.max(0, Math.floor(rawMaxWaterRetries))
    : 5;

  const stats = {
    casts: 0,
    bites: 0,
    catches: 0,
    timeouts: 0,
    reels: 0,
    equips: 0,
    waterCasts: 0,
    waterRetries: 0,
    landedInWater: 0,
    lastWater: null,
    lastCatchAt: 0,
    lastActionAt: 0,
    lastError: null
  };

  let started = false;
  let rodName = null;
  let bobber = null;
  let casting = false;
  let castAt = 0;
  let nextCastAt = 0;
  let equipPending = false;
  let lastEquipAt = 0;
  let castOnceDone = false;
  let castHadWaterTarget = false;
  let waterChecked = false;
  let waterRetryCount = 0;
  const timers = new Set();
  const reported = new Set();

  function schedule(fn, ms) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
    return timer;
  }

  function clearScheduled() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }

  function report(key, level, message) {
    if (reported.has(key)) return;
    reported.add(key);
    log[level](message);
  }

  function rodHeld() {
    const held = bot && bot.heldItem;
    if (held && typeof held === 'object') {
      if (isFishingRod(held, rodNames)) {
        rodName = held.name || rodName;
        return true;
      }
      return false;
    }
    // heldItem undefined = informasi tidak tersedia; percayakan equip yang
    // baru saja berhasil selama beberapa detik seperti yang dilakukan combat.
    if (held === undefined && rodName && Date.now() - lastEquipAt < equipRetryMs) return true;
    return false;
  }

  function equipRod() {
    if (equipPending || Date.now() - lastEquipAt < equipRetryMs) return false;
    const rod = findFishingRod(bot, { names: rodNames });
    if (!rod) {
      report('no-rod', 'warn', 'pancingan tidak ada di inventory, auto-mancing menunggu');
      stats.lastError = 'pancingan tidak ditemukan di inventory';
      return false;
    }
    reported.delete('no-rod');
    lastEquipAt = Date.now();
    equipPending = true;
    try {
      const pending = bot.equip(rod.item || rod, 'hand');
      Promise.resolve(pending)
        .then(() => {
          rodName = rod.name || rodName;
          stats.equips += 1;
          stats.lastError = null;
          log.info(`pegang ${rod.label || rod.name || 'fishing_rod'} untuk auto-mancing`);
        })
        .catch((err) => {
          stats.lastError = `gagal pegang pancingan: ${err.message}`;
          report(`equip-${err.message}`, 'warn', stats.lastError);
        })
        .finally(() => {
          equipPending = false;
        });
    } catch (err) {
      equipPending = false;
      stats.lastError = `gagal pegang pancingan: ${err.message}`;
      report(`equip-${err.message}`, 'warn', stats.lastError);
    }
    return true;
  }

  // Bidik permukaan air tepat di depan sebelum melempar. Yaw bot tidak diubah
  // supaya pancingan selalu lurus ke arah hadap; hanya pitch yang menyesuaikan
  // tinggi air. Kalau tidak ada air di depan, bot tetap melempar lurus saja.
  function aimAtWater() {
    if (!aimAtWaterEnabled) return null;
    const yaw = bot.entity && Number.isFinite(bot.entity.yaw) ? bot.entity.yaw : 0;
    const target = findWater(bot, { radius: waterRadius, yaw, coneDeg: FORWARD_CONE_DEG });
    if (!target || !bot.entity || typeof bot.look !== 'function') return null;
    const eye = bot.entity.position.y + (bot.entity.eyeHeight || 1.62);
    const dx = target.x - bot.entity.position.x;
    const dz = target.z - bot.entity.position.z;
    const dy = target.y - eye;
    // Sama seperti kompas mineflayer: pitch negatif = lihat ke bawah. Dibatasi
    // supaya tidak menembak lurus ke kaki sendiri. Yaw dipertahankan apa adanya.
    const pitch = Math.max(-1.2, Math.min(0.8, Math.atan2(dy, Math.hypot(dx, dz))));
    void bot.look(yaw, pitch, true);
    stats.waterCasts += 1;
    stats.lastWater = { x: target.blockX, y: target.blockY, z: target.blockZ };
    report('water-aim', 'info', `pancingan diarahkan ke air di ${target.blockX}, ${target.blockY}, ${target.blockZ}`);
    return target;
  }

  function cast() {
    if (!rodHeld()) return false;
    castHadWaterTarget = Boolean(aimAtWater());
    // Lemparan tanpa target air (atau dengan cek dimatikan) tidak perlu
    // diverifikasi: sekali lempar langsung selesai seperti semula.
    if (!castHadWaterTarget) waterRetryCount = 0;
    if (!verifyWaterEnabled || !castHadWaterTarget) castOnceDone = true;
    waterChecked = false;
    try {
      bot.activateItem();
    } catch (err) {
      stats.lastError = `gagal melempar pancingan: ${err.message}`;
      report('cast-error', 'warn', stats.lastError);
      return false;
    }
    casting = true;
    castAt = Date.now();
    bobber = findBobber(bot);
    stats.casts += 1;
    stats.lastActionAt = Date.now();
    stats.lastError = null;
    return true;
  }

  function reel(reason) {
    if (rodHeld()) {
      try {
        bot.activateItem();
      } catch (err) {
        stats.lastError = `gagal menarik pancingan: ${err.message}`;
        report('reel-error', 'warn', stats.lastError);
      }
    }
    if (reason === 'bite') {
      stats.catches += 1;
      stats.lastCatchAt = Date.now();
      log.success(`ikan kena, pancingan ditarik (total ${stats.catches})`);
    } else if (reason === 'timeout') {
      stats.timeouts += 1;
      log.debug(`tidak ada gigitan dalam ${Math.round(biteTimeoutMs / 1000)}s, lempar lagi`);
    } else if (reason === 'wrong-water') {
      waterRetryCount += 1;
      stats.waterRetries += 1;
      const limit = maxWaterRetries === 0 ? '' : `/${maxWaterRetries}`;
      log.info(`bobber tidak masuk air, tarik dan lempar ulang (${waterRetryCount}${limit})`);
    }
    casting = false;
    bobber = null;
    castAt = 0;
    nextCastAt = Date.now() + reelDelayMs;
    stats.reels += 1;
    stats.lastActionAt = Date.now();
  }

  function canWaterRetry() {
    if (!verifyWaterEnabled || !castHadWaterTarget) return false;
    // 0 = tanpa batas, seperti konvensi opsi "max" lain di bot ini.
    if (maxWaterRetries === 0) return true;
    return waterRetryCount < maxWaterRetries;
  }

  // 'ok' = mendarat di air, 'retry' = sudah ditarik untuk lempar lagi,
  // 'limit' = gagal terus sampai batas, 'wait' = bobber belum muncul.
  function verifyWaterCast() {
    if (!casting || !verifyWaterEnabled || !castHadWaterTarget) {
      // Tidak ada yang diverifikasi: jangan pernah menghalangi timeout/miss.
      waterChecked = true;
      return 'skip';
    }
    if (waterChecked) return 'skip';
    if (Date.now() - castAt < waterCheckDelayMs) return 'wait';
    const current = findBobber(bot);
    if (!current && Date.now() - castAt < castTimeoutMs) return 'wait';
    waterChecked = true;
    const inWater = current ? bobberInWater(bot, current) : false;
    if (inWater === null || inWater === true) {
      if (inWater === true) stats.landedInWater += 1;
      waterRetryCount = 0;
      return 'ok';
    }
    if (!canWaterRetry()) {
      stats.lastError = 'bobber tidak masuk air sampai batas lempar ulang';
      report('water-retry-limit', 'warn', stats.lastError);
      // Mode sekali berhenti benar-benar (tarik bobber yang salah tempat).
      // Mode loop membiarkannya supaya logika timeout/orphan yang mengambil alih.
      if (once) reel('stop');
      return 'limit';
    }
    reel('wrong-water');
    return 'retry';
  }

  function onParticle(packet) {
    if (!started || !casting || !bobber || yielding()) return;
    if (!isBiteParticle(packet, bobber, bot)) return;
    stats.bites += 1;
    reel('bite');
  }

  function onEntitySpawn(entity) {
    if (isBobberEntity(entity, bot)) bobber = entity;
  }

  function onEntityGone(entity) {
    if (bobber && entity && entity.id === bobber.id) bobber = null;
  }

  function listen() {
    if (bot && bot._client && typeof bot._client.on === 'function') {
      bot._client.on('world_particles', onParticle);
    }
    if (bot && typeof bot.on === 'function') {
      bot.on('entitySpawn', onEntitySpawn);
      bot.on('entityGone', onEntityGone);
    }
  }

  function unlisten() {
    if (bot && bot._client && typeof bot._client.removeListener === 'function') {
      bot._client.removeListener('world_particles', onParticle);
    }
    if (bot && typeof bot.removeListener === 'function') {
      bot.removeListener('entitySpawn', onEntitySpawn);
      bot.removeListener('entityGone', onEntityGone);
    }
  }

  function loop() {
    if (!started) return;
    if (!bot || !bot.entity) {
      schedule(loop, once ? equipRetryMs : loopMs);
      return;
    }

    // Sedang duel: combat butuh tangan dan bidikan, jadi pancingan ditarik dulu.
    if (yielding()) {
      if (casting && rodHeld()) reel('combat');
      // Lemparan yang terputus duel dianggap belum selesai, jadi setelah
      // combat usai mode sekali lempar boleh melempar satu kali lagi.
      if (once) castOnceDone = false;
      schedule(loop, once ? equipRetryMs : Math.max(1000, loopMs * 2));
      return;
    }

    if (!rodHeld()) {
      casting = false;
      castAt = 0;
      bobber = null;
      castOnceDone = false;
      equipRod();
      schedule(loop, equipRetryMs);
      return;
    }
    reported.delete('no-rod');

    if (once) {
      if (!castOnceDone) {
        const verdict = verifyWaterCast();
        // castOnceDone baru dipasang kalau lemparan sudah terbukti masuk air
        // (atau batas percobaan habis). 'retry' sudah menarik pancingan,
        // sehingga lempar berikutnya menunggu nextCastAt seperti biasa.
        if (verdict === 'ok' || verdict === 'limit') castOnceDone = true;
      }
      if (!castOnceDone && !casting && Date.now() >= nextCastAt && cast()) {
        log.info('pancingan dilempar ke air; reel/cast ulang otomatis dimatikan');
      }
      // Timer pelan tetap jalan hanya untuk menjaga konflik combat/pancingan
      // hilang. Setelah bobber masuk air tidak ada aksi mancing lagi.
      schedule(loop, castOnceDone ? Math.max(equipRetryMs, loopMs * 2) : Math.min(equipRetryMs, loopMs));
      return;
    }

    const found = findBobber(bot);
    bobber = found;
    if (bobber && !casting) {
      // Bobber tertinggal (misal selesai makan), tarik dulu sebelum lempar lagi.
      // nextCastAt dicek supaya satu tarikan tidak terulang tiap loop sebelum
      // server sempat menghapus entity bobber lama.
      if (Date.now() >= nextCastAt) reel('orphan');
    } else if (!casting) {
      if (Date.now() >= nextCastAt) cast();
    } else if (casting && !waterChecked) {
      // Salah arah/darat: tarik segera, jangan tunggu biteTimeout penuh.
      verifyWaterCast();
    } else if (bobber && Date.now() - castAt >= biteTimeoutMs) {
      reel('timeout');
    } else if (!bobber && Date.now() - castAt >= castTimeoutMs) {
      reel('miss');
    }
    schedule(loop, loopMs);
  }

  function start(force) {
    if (started) return;
    if (!settings.enabled && !force) return;
    started = true;
    if (!once) listen();
    if (once) {
      log.info('auto-mancing aktif: cari pancingan, lempar sekali, lalu serahkan ke server');
    } else {
      log.info(`auto-mancing aktif: cari pancingan di inventory (jeda ${Math.round(biteTimeoutMs / 1000)}s per lemparan)`);
    }
    loop();
  }

  function stop() {
    if (!started) return;
    started = false;
    clearScheduled();
    unlisten();
    if (casting && rodHeld()) reel('stop');
    casting = false;
    bobber = null;
    castOnceDone = false;
    castHadWaterTarget = false;
    waterChecked = false;
    waterRetryCount = 0;
  }

  function setEnabled(value) {
    if (value) start(true);
    else stop();
  }

  function status() {
    const rod = findFishingRod(bot, { names: rodNames });
    return {
      enabled: started,
      rod: rod ? rod.label || rod.name : null,
      rodName: rod ? rod.name : null,
      held: rodHeld(),
      casting,
      once,
      aimAtWater: aimAtWaterEnabled,
      waterRadius,
      water: stats.lastWater ? { ...stats.lastWater } : null,
      verifyWater: verifyWaterEnabled,
      waterCheckDelayMs,
      maxWaterRetries,
      waterRetryCount,
      bobber: bobber ? bobber.id : null,
      biteTimeoutMs,
      castTimeoutMs,
      reelDelayMs,
      stats: { ...stats }
    };
  }

  return {
    stats,
    start,
    stop,
    setEnabled,
    status,
    cast,
    reel,
    get enabled() { return started; },
    // Dipakai hook farm/anti-AFK: fitur dianggap sibuk hanya kalau agent aktif
    // DAN pancingan benar-benar ada di tangan. Tanpa pancingan, bot boleh
    // tetap panen/berjalan seperti biasa.
    get busy() { return started && rodHeld(); },
    get casting() { return casting; },
    get rod() { return rodName; }
  };
}

module.exports = {
  attachFishing,
  findFishingRod,
  isFishingRod,
  findBobber,
  isBobberEntity,
  isBiteParticle,
  findWater,
  bobberInWater,
  DEFAULT_ROD_NAMES
};
