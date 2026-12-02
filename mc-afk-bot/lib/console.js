'use strict';

const readline = require('readline');
const { formatDuration } = require('./logger');
const { getHealth, manualWalk, manualStop } = require('./behaviors');
const { inventoryReport } = require('./inventory');
const { solveOnce } = require('./chatgame');

const HELP = [
  '!help                        daftar perintah',
  '!status [nama]               status koneksi',
  '!pos [nama]                  posisi, health, food',
  '!stats [nama]                statistik AFK/pukul/panah/panen',
  '!look [nama] <yaw> [pitch]   putar kepala',
  '!walk [nama] <arah> [ms]     gerakkan bot',
  '!halts [nama]                hentikan gerakan',
  '!idle [nama]                 faksa aksi anti-AFK',
  '!eat [nama]                  faksa makan',
  '!rescue [nama]               selamatkan dari bahaya',
  '!attack [nama|all] [on|off]  pukul mob otomatis',
  '!archery [nama|all] [on|off] tembak mob pakai bow',
  '!archeryon [nama|all]        nyalakan auto-archery',
  '!archeryoff [nama|all]       matikan auto-archery',
  '!buy [nama|all]              beli item shop',
  '!dump [nama|all]             buang isi inventory',
  '!inv [nama] [filter] [max]   lihat isi inventory',
  '!invall [filter] [max]       inventory semua bot',
  '!harvest [nama|all]          panen lahan sekarang',
  '!harveststop [nama|all]      batalkan siklus panen',
  '!farm [nama|all] [on|off]    status auto-panen',
  '!farmon [nama|all]           nyalakan auto-panen',
  '!farmoff [nama|all]          matikan auto-panen',
  '!fish [nama|all] [on|off]    status auto-mancing',
  '!fishon [nama|all]           nyalakan auto-mancing',
  '!fishoff [nama|all]          matikan auto-mancing',
  '!forage [nama|all] [on|off]  status auto-foraging (tebang log pakai kapak)',
  '!forageon [nama|all]         nyalakan auto-foraging',
  '!forageoff [nama|all]        matikan auto-foraging',
  '!alchemy [nama|all] [on|off]  makan golden apple sampai habis',
  '!alchemyon [nama|all]         nyalakan auto-alchemy',
  '!alchemyoff [nama|all]        matikan auto-alchemy',
  '!stop [nama|all]             berhenti total (panen, pukul, panah, mancing, mining, foraging, alchemy, gerak)',
  '!say [nama] <pesan>          kirim chat',
  '!sayall <pesan>              chat ke semua bot',
  '!solve [nama] <soal>         jawab soal (tidak dikirim ke server)',
  '!id                          ID channel/server + daftar channel yang diizinkan',
  '!restart [nama|all]          sambung ulang bot',
  '!shutdown <nama>             matikan satu bot'
];

const STOP_WORDS = new Set(['stop', 'cancel', 'batal', 'berhenti', 'off', 'mati']);
const START_WORDS = new Set(['on', 'jalan', 'start', 'nyalakan']);

function stripPrefix(line, prefix) {
  if (!prefix) return line;
  return line.startsWith(prefix) ? line.slice(prefix.length) : line;
}

function attachConsole(ctx) {
  const { config, logger, state } = ctx;
  if (!config.console.enabled || !process.stdin.isTTY) return null;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
  const getBot = () => state.bot;
  const getBehavior = () => state.behavior;

  rl.prompt();

  rl.on('line', async (raw) => {
    const line = raw.trim();
    if (!line) {
      rl.prompt();
      return;
    }
    const command = stripPrefix(line, config.console.commandPrefix);
    const [name, ...rest] = command.split(/\s+/);
    const argument = rest.join(' ');

    try {
      switch (name.toLowerCase()) {
        case 'help':
        case '?':
          HELP.forEach((entry) => logger.plain(`  ${entry}`));
          break;

        case 'status': {
          const bot = getBot();
          const stateLabel = state.stopping ? 'stopping' : bot ? 'online' : state.connecting ? 'connecting' : 'reconnecting';
          logger.plain(`state     : ${stateLabel}`);
          logger.plain(`server    : ${config.server.host}:${config.server.port}`);
          logger.plain(`username  : ${config.account.username}`);
          logger.plain(`version   : ${bot ? bot.version : '-'}`);
          logger.plain(`uptime    : ${state.startedAt ? formatDuration(Date.now() - state.startedAt) : 'n/a'}`);
          logger.plain(`reconnect : percobaan ${state.backoff.attempt}`);
          const features = [
            config.combat && config.combat.enabled ? 'combat' : null,
            config.shop && config.shop.enabled ? 'shop' : null,
            config.farm && config.farm.enabled ? 'farm' : null,
            config.fishing && config.fishing.enabled ? 'fishing' : null,
            config.mining && config.mining.enabled ? 'mining' : null,
            config.foraging && config.foraging.enabled ? 'foraging' : null,
            config.alchemy && config.alchemy.enabled ? 'alchemy' : null
          ].filter(Boolean);
          logger.plain(`fitur     : ${features.join(', ') || '-'}`);
          if (state.featuresStopped) logger.plain('boot      : stopall (fitur mati sampai dinyalakan manual)');
          if (bot && bot.entity) {
            logger.plain(`dunia     : ${bot.game.dimension}`);
            logger.plain(`chunk     : ${bot.entity.position.floored()}`);
          }
          break;
        }

        case 'pos': {
          const bot = getBot();
          if (!bot || !bot.entity) {
            logger.warn('bot belum login');
            break;
          }
          const position = bot.entity.position;
          const below = bot.blockAt(position.offset(0, -1, 0));
          logger.plain(`posisi  : ${position.floored()}`);
          logger.plain(`health  : ${getHealth(bot)}`);
          logger.plain(`food    : ${bot.food}`);
          logger.plain(`diatas  : ${bot.blockAt(position)?.name ?? '-'}`);
          logger.plain(`dibawah : ${below?.name ?? '-'}`);
          break;
        }

        case 'stats': {
          const behavior = getBehavior();
          if (!behavior) {
            logger.warn('belum ada statistik');
            break;
          }
          const s = behavior.stats;
          logger.plain(`aksi idle   : ${s.idleActions}`);
          logger.plain(`lompat      : ${s.jumps}`);
          logger.plain(`ayunan arm  : ${s.swings}`);
          logger.plain(`jalan       : ${s.walks}`);
          logger.plain(`makan       : ${s.eats}`);
          logger.plain(`penyelamatan: ${s.resafes}`);
          logger.plain(`aksi terakhir: ${formatDuration(Date.now() - s.lastActionAt)} lalu`);
          const combat = state.combat && state.combat.stats;
          const shop = state.shop && state.shop.stats;
          const farm = state.farm && state.farm.stats;
          if (combat) {
            logger.plain(`pukul mob   : ${combat.attacks} serangan / ${combat.kills} knock (target ${combat.lastTarget || '-'})`);
            logger.plain(`senjata     : ${combat.weapon || 'tangan kosong'}`);
          }
          if (shop) logger.plain(`beli        : ${shop.buys} item, buang ${shop.drops} tumpukan`);
          if (farm) logger.plain(`panen       : ${farm.harvests} tanaman (wortel ${farm.carrots}), tanam ulang ${farm.replants}`);
          const fishStats = state.fishing && state.fishing.stats;
          if (fishStats) logger.plain(`mancing     : ${fishStats.casts} lemparan, ${fishStats.bites} gigitan, ${fishStats.catches} ikan, ${fishStats.timeouts} timeout`);
          const miningStats = state.mining && state.mining.stats;
          if (miningStats) {
            logger.plain(`mining      : ${miningStats.blocks} blok dipecah, ${miningStats.walks} langkah, ${miningStats.evasions} kali hindar lava`);
            logger.plain(`beliung     : ${state.mining.status().pickaxe || 'tidak ada di inventory'}`);
          }
          const foragingStats = state.foraging && state.foraging.stats;
          if (foragingStats) {
            logger.plain(`foraging    : ${foragingStats.logs} kayu ditebang, ${foragingStats.walks} langkah, ${foragingStats.evasions} kali hindar bahaya`);
            logger.plain(`kapak       : ${state.foraging.status().axe || 'tidak ada di inventory'}`);
          }
          const alchemyStats = state.alchemy && state.alchemy.stats;
          if (alchemyStats) {
            const remaining = state.alchemy.status ? state.alchemy.status().remaining : '-';
            logger.plain(`alchemy     : ${alchemyStats.eaten} dimakan (golden=${alchemyStats.golden} enchanted=${alchemyStats.enchanted}), sisa=${remaining}`);
          }
          break;
        }

        case 'look': {
          const bot = getBot();
          if (!bot || !bot.entity) {
            logger.warn('bot belum login');
            break;
          }
          const yaw = rest[0] !== undefined ? (Number(rest[0]) * Math.PI) / 180 : bot.entity.yaw;
          const pitch = rest[1] !== undefined ? (Number(rest[1]) * Math.PI) / 180 : bot.entity.pitch;
          bot.look(yaw, pitch, true);
          logger.success(`kepala diputar ke yaw=${yaw.toFixed(2)} pitch=${pitch.toFixed(2)}`);
          break;
        }

        case 'walk':
        case 'jalan':
        case 'move': {
          const result = manualWalk(getBot(), rest[0], rest[1]);
          if (!result.ok) logger.warn(result.error);
          else logger.success(`jalan ${rest[0]} selama ${result.ms}ms`);
          break;
        }

        case 'halts':
        case 'berhenti': {
          const stopped = manualStop(getBot());
          logger.success(stopped ? 'semua gerakan dihentikan' : 'tidak ada gerakan berjalan');
          break;
        }

        case 'idle': {
          const behavior = getBehavior();
          if (!behavior) {
            logger.warn('belum ada behavior');
            break;
          }
          behavior.idleAction();
          logger.success('aksi anti-AFK dipicu manual');
          break;
        }

        case 'eat': {
          const behavior = getBehavior();
          if (!behavior) {
            logger.warn('belum ada behavior');
            break;
          }
          await behavior.eatIfNeeded();
          break;
        }

        case 'rescue': {
          const behavior = getBehavior();
          if (!behavior) {
            logger.warn('belum ada behavior');
            break;
          }
          behavior.rescueIfNeeded();
          logger.success('cek bahaya selesai');
          break;
        }

        case 'attack':
        case 'pukul': {
          const combat = state.combat;
          if (!combat) {
            logger.warn('fitur pukul mob belum siap');
            break;
          }
          const mode = String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) combat.setEnabled(true);
          else if (STOP_WORDS.has(mode)) combat.stop();
          const target = combat.fighting ? ` | lagi menyerang #${combat.targetId}` : '';
          const weapon = combat.weapon || 'tangan kosong';
          const plan = combat.stats.action || 'idle';
          const distance = combat.stats.distance === null || combat.stats.distance === undefined
            ? '-'
            : `${combat.stats.distance} blok`;
          logger.success(
            `pukul mob ${combat.enabled ? 'ON' : 'OFF'} | aksi=${plan} jarak=${distance} | ` +
            `bidikan=${combat.stats.aimHeight === null || combat.stats.aimHeight === undefined ? '-' : `${combat.stats.aimHeight} blok dari kaki`} | ` +
            `target=${combat.stats.lastTarget || '-'} senjata=${weapon} | ` +
            `serangan=${combat.stats.attacks} knock=${combat.stats.kills} ` +
            `macet=${combat.stats.stuck}${target}`
          );
          break;
        }

        case 'archery':
        case 'panah':
        case 'bow':
        case 'busur': {
          const archery = state.archery;
          if (!archery) {
            logger.warn('fitur auto-panah belum siap');
            break;
          }
          const mode = String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) archery.setEnabled(true);
          else if (STOP_WORDS.has(mode)) archery.stop();
          const info = archery.status ? archery.status() : { enabled: archery.enabled, bow: archery.bow, held: archery.held, arrows: archery.arrows, busy: archery.busy, action: archery.action, stats: archery.stats || {} };
          const c = info.stats || {};
          logger.plain(`auto-panah  : ${info.enabled ? 'ON' : 'OFF'}${info.busy ? `  <- ${info.action || 'aktif'}` : ''}`);
          logger.plain(`bow         : ${info.bow || 'tidak ada di inventory'}${info.held ? ' (di tangan)' : ''}`);
          logger.plain(`panah       : ${info.arrows ?? '-'} di inventory`);
          logger.plain(`target      : ${c.lastTarget || '-'} | jarak ${c.distance === null || c.distance === undefined ? '-' : `${c.distance} blok`}`);
          logger.plain(`statistik   : tembakan=${c.shots || 0} kena=${c.kills || 0} target=${c.targets || 0} equip=${c.equips || 0}`);
          if (c.lastError) logger.warn(`error       : ${c.lastError}`);
          break;
        }

        case 'archeryon':
          if (state.archery) state.archery.setEnabled(true);
          else logger.warn('fitur auto-panah belum siap');
          if (state.archery) logger.success(`auto-panah ${state.archery.enabled ? 'ON' : 'OFF'}`);
          break;
        case 'archeryoff':
          if (state.archery) state.archery.stop();
          else logger.warn('fitur auto-panah belum siap');
          if (state.archery) logger.success('auto-panah OFF');
          break;

        case 'buy':
        case 'beli': {
          const shop = state.shop;
          if (!shop) {
            logger.warn('fitur shop belum siap');
            break;
          }
          const bought = await shop.buy();
          logger.success(bought ? `beli selesai: ${bought} item` : 'tidak ada yang dibeli (lihat log)');
          break;
        }

        case 'dump':
        case 'buang': {
          const shop = state.shop;
          if (!shop) {
            logger.warn('fitur shop belum siap');
            break;
          }
          const result = await shop.dump();
          logger.success(`${result.dropped} tumpukan dibuang (disimpan: ${result.kept.join(', ') || '-'})`);
          break;
        }

        case 'inv':
        case 'invall':
        case 'invntori':
        case 'inventory': {
          const bot = getBot();
          if (!bot || !bot.inventory) {
            logger.warn('bot belum login');
            break;
          }
          const limit = Number(rest[rest.length - 1]);
          const hasLimit = rest.length > 0 && Number.isFinite(limit) && limit > 0;
          const report = inventoryReport(bot, {
            query: (hasLimit ? rest.slice(0, -1) : rest).join(' '),
            limit: hasLimit ? limit : undefined
          });
          report.lines.forEach((line) => logger.plain(line));
          break;
        }

        case 'harvest':
        case 'panen': {
          const farm = state.farm;
          if (!farm) {
            logger.warn('fitur panen belum siap');
            break;
          }
          const mode = String(rest[0] || '').toLowerCase();
          if (STOP_WORDS.has(mode)) {
            const aborted = farm.abortHarvest();
            logger.success(
              aborted
                ? 'panen yang sedang jalan dibatalkan'
                : `tidak ada panen berjalan (auto-panen ${farm.enabled ? 'masih ON' : 'OFF'})`
            );
            break;
          }
          if (START_WORDS.has(mode)) {
            farm.setEnabled(true);
            logger.success(farm.enabled ? 'auto-panen ON' : 'auto-panen tidak menyala, cek farm.area di config.json');
            break;
          }
          const before = farm.aborts;
          const done = await farm.harvest();
          if (farm.aborts !== before) logger.warn('panen dihentikan sebelum selesai');
          else logger.success(done ? `${done} tanaman dipanen` : 'tidak ada tanaman siap panen');
          break;
        }

        case 'harveststop': {
          const farm = state.farm;
          if (!farm) {
            logger.warn('fitur panen belum siap');
            break;
          }
          const aborted = farm.abortHarvest();
          logger.success(
            aborted
              ? 'panen yang sedang jalan dibatalkan'
              : `tidak ada panen berjalan (auto-panen ${farm.enabled ? 'masih ON' : 'OFF'})`
          );
          break;
        }

        case 'stop':
        case 'stopall': {
          const farm = state.farm;
          const combat = state.combat;
          const fishing = state.fishing;
          const aborted = farm ? farm.abortHarvest() : false;
          if (farm) farm.stop();
          if (combat) combat.stop();
          if (state.archery) state.archery.stop();
          if (fishing) fishing.stop();
          if (state.mining) state.mining.stop();
          if (state.foraging) state.foraging.stop();
          if (state.alchemy) state.alchemy.stop();
          const moved = manualStop(getBot());
          logger.success('berhenti total');
          logger.plain(`panen     : ${aborted ? 'siklus berjalan dibatalkan' : 'dimatikan'}`);
          logger.plain(`auto-panen : OFF`);
          logger.plain(`pukul mob : OFF (serangan=${combat ? combat.stats.attacks : 0} knock=${combat ? combat.stats.kills : 0})`);
          logger.plain('auto-panah: OFF');
          logger.plain('mancing   : OFF');
          logger.plain('mining    : OFF');
          logger.plain('foraging  : OFF');
          logger.plain('alchemy   : OFF');
          logger.plain(`gerakan   : ${moved ? 'dihentikan' : 'tidak ada gerakan berjalan'}`);
          break;
        }

        case 'farmon':
        case 'farmoff':
        case 'farm': {
          const farm = state.farm;
          if (!farm) {
            logger.warn('fitur panen belum siap');
            break;
          }
          const cmd = name.toLowerCase();
          const mode = cmd === 'farmon' ? 'on' : cmd === 'farmoff' ? 'off' : String(rest[0] || '').toLowerCase();
          if (mode === 'on') farm.setEnabled(true);
          else if (mode === 'off' || mode === 'stop') farm.stop();
          const info = farm.status();
          logger.plain(`auto-panen  : ${info.enabled ? 'ON' : 'OFF'}${info.harvesting ? '  <- sedang panen sekarang' : ''}`);
          logger.plain(`area        : ${info.areaText || '-'}${info.areaConfigured ? '' : '  <- BELUM DIISI'}`);
          logger.plain(`jarak bot   : ${info.distance === null ? '-' : `${info.distance} blok`}`);
          logger.plain(`tanaman     : ${info.crops} siap (${Object.entries(info.types).map(([name, count]) => `${name} ${count}`).join(', ') || '-'})`);
          logger.plain(`filter crops: ${info.cropsFilter.join(', ')}`);
          logger.plain(`statistik   : panen=${info.stats.harvests} wortel=${info.stats.carrots} ambil=${info.stats.pickups} tanam-ulang=${info.stats.replants} scan=${info.stats.scans} cari-lahan=${info.stats.searches} jalan-memutar=${info.stats.detours || 0}`);
          logger.plain(`item jatuh  : ${info.pendingDrops || 0} hasil panen masih tertinggal di tanah${info.pendingDrops ? '  <- dicoba lagi di sapuan akhir siklus' : ''}`);
          logger.plain(`cache scan : ${info.cachedCrops ? `segar (${info.cachedArea ? `lahan ${info.cachedArea.x}, ${info.cachedArea.y}, ${info.cachedArea.z}` : 'tanaman'}), dipakai ulang tanpa scan ulang` : 'basi, siklus depan scan lagi'}${info.stats.lastScanAt ? ` | scan terakhir ${formatDuration(Date.now() - info.stats.lastScanAt)} lalu` : ''}`);
          logger.plain(`cari lahan  : ${info.autoDiscover ? `ON (radius ${info.searchRadius} blok)` : 'OFF'}${info.discovered ? ` | terrain yang ditemukan (${info.discovered.x}, ${info.discovered.y}, ${info.discovered.z})` : ''}${info.nearbyField ? ` | lahan terdekat di ${info.nearbyField.ring} blok, ${info.nearbyField.crops} tanaman` : ''}`);
          if (info.stats.lastError) logger.warn(`error terakhir: ${info.stats.lastError}`);
          break;
        }

        case 'fishon':
        case 'fishoff':
        case 'fish':
        case 'fishing':
        case 'mancing': {
          const agent = state.fishing;
          if (!agent) {
            logger.warn('fitur auto-mancing belum siap');
            break;
          }
          const cmd = name.toLowerCase();
          const mode = cmd === 'fishon' ? 'on' : cmd === 'fishoff' ? 'off' : String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) agent.setEnabled(true);
          else if (STOP_WORDS.has(mode)) agent.stop();
          const info = agent.status();
          logger.plain(`auto-mancing : ${info.enabled ? 'ON' : 'OFF'}${info.casting ? '  <- bobber sedang di air' : ''}`);
          logger.plain(`pancingan    : ${info.rod ? `${info.rod}${info.held ? ' (di tangan)' : ''}` : 'tidak ada di inventory'}`);
          logger.plain(`statistik    : lempar=${info.stats.casts} gigitan=${info.stats.bites} ikan=${info.stats.catches} timeout=${info.stats.timeouts}`);
          if (info.stats.lastCatchAt) logger.plain(`ikan terakhir: ${formatDuration(Date.now() - info.stats.lastCatchAt)} lalu`);
          if (info.stats.lastError) logger.warn(`error terakhir: ${info.stats.lastError}`);
          break;
        }

        case 'mine':
        case 'mining':
        case 'gali':
        case 'tambang': {
          const agent = state.mining;
          if (!agent) {
            logger.warn('fitur auto-mining belum siap');
            break;
          }
          const mode = String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) agent.setEnabled(true);
          else if (STOP_WORDS.has(mode)) agent.stop();
          const info = agent.status();
          logger.plain(`auto-mining : ${info.enabled ? 'ON' : 'OFF'}${info.busy ? `  <- ${info.phase}` : ''}`);
          logger.plain(`beliung     : ${info.pickaxe || 'tidak ada di inventory'}`);
          logger.plain(`statistik   : pecah=${info.stats.blocks} jalan=${info.stats.walks} hindar-lava=${info.stats.evasions} gagal=${info.stats.digFails}`);
          if (info.stats.lastError) logger.warn(`error terakhir: ${info.stats.lastError}`);
          break;
        }

        case 'forageon':
        case 'forageoff':
        case 'forage':
        case 'foraging':
        case 'kayu':
        case 'tebang': {
          const agent = state.foraging;
          if (!agent) {
            logger.warn('fitur auto-foraging belum siap');
            break;
          }
          const cmd = name.toLowerCase();
          const mode = cmd === 'forageon' ? 'on' : cmd === 'forageoff' ? 'off' : String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) agent.setEnabled(true);
          else if (STOP_WORDS.has(mode)) agent.stop();
          const info = agent.status();
          logger.plain(`auto-foraging : ${info.enabled ? 'ON' : 'OFF'}${info.busy ? `  <- ${info.phase}` : ''}`);
          logger.plain(`kapak       : ${info.axe || 'tidak ada di inventory'}`);
          logger.plain(`statistik   : kayu=${info.stats.logs} jalan=${info.stats.walks} hindar=${info.stats.evasions} gagal=${info.stats.chopFails}`);
          logger.plain(`filter kayu : ${info.logsFilter.length} jenis batang kayu`);
          if (info.stats.lastLog) logger.plain(`kayu terakhir: ${info.stats.lastLog}`);
          if (info.stats.lastError) logger.warn(`error terakhir: ${info.stats.lastError}`);
          break;
        }

        case 'alchemyon':
        case 'alchemyoff':
        case 'alchemy':
        case 'gapple':
        case 'goldenapple': {
          const agent = state.alchemy;
          if (!agent) {
            logger.warn('fitur auto-alchemy belum siap');
            break;
          }
          const cmd = name.toLowerCase();
          const mode = cmd === 'alchemyon' ? 'on' : cmd === 'alchemyoff' ? 'off' : String(rest[0] || '').toLowerCase();
          if (START_WORDS.has(mode)) agent.setEnabled(true);
          else if (STOP_WORDS.has(mode)) agent.stop();
          const info = agent.status();
          logger.plain(`auto-alchemy : ${info.enabled ? 'ON' : 'OFF'}${info.busy ? '  <- sedang makan' : ''}`);
          logger.plain(`sisa gapple  : ${info.remaining} (${(info.items || []).join(', ')})`);
          logger.plain(`statistik    : makan=${info.stats.eaten} golden=${info.stats.golden} enchanted=${info.stats.enchanted} gagal=${info.stats.fails}`);
          if (info.stats.lastItem) logger.plain(`terakhir     : ${info.stats.lastItem}`);
          if (info.stats.lastError) logger.warn(`error terakhir: ${info.stats.lastError}`);
          break;
        }

        case 'say':
        case 'sayall':
        case 'tell': {
          const bot = getBot();
          if (!bot) {
            logger.warn('bot belum login');
            break;
          }
          if (!argument) {
            logger.warn('pesan kosong');
            break;
          }
          bot.chat(argument);
          logger.success(`chat dikirim: ${argument}`);
          break;
        }

        case 'solve':
        case 'jawab': {
          const question = argument.trim();
          if (!question) {
            logger.warn('isi pertanyaan: solve <pertanyaan>');
            break;
          }
          logger.plain(`menyelesaikan: ${question}`);
          const result = await solveOnce(question, config, logger);
          if (result && result.answer) logger.success(`jawaban: ${result.answer} (${result.source})`);
          else logger.warn('tidak ada jawaban - cek MC_AI_ENDPOINT / MC_AI_KEY');
          break;
        }

        case 'id': {
          logger.plain(`server    : ${config.server.host}:${config.server.port}`);
          logger.plain(`username  : ${config.account.username}`);
          const dc = config.discord || {};
          if (dc.enabled) {
            logger.plain(`discord   : aktif`);
            if (dc.channelId) logger.plain(`channel   : ${dc.channelId}`);
            if (Array.isArray(dc.allowedChannelIds) && dc.allowedChannelIds.length) {
              logger.plain(`allowed   : ${dc.allowedChannelIds.join(', ')}`);
            }
          } else {
            logger.plain('discord   : tidak aktif / tidak dikonfigurasi di console ini');
          }
          logger.plain('catatan   : !id di Discord menampilkan ID channel/server dan daftar channel yang diizinkan');
          break;
        }

        case 'restart':
          logger.warn('restart diminta, sambung ulang...');
          await state.reconnect('manual restart');
          break;

        case 'shutdown':
        case 'quit':
        case 'exit':
          rl.close();
          await state.shutdown();
          return;

        default:
          logger.warn(`perintah tidak dikenal: ${name} (ketik "help")`);
      }
    } catch (err) {
      logger.error(`perintah "${name}" gagal: ${err.message}`);
    }
    rl.prompt();
  });

  rl.on('close', () => {
    if (!state.stopping) state.shutdown().catch(() => {});
  });

  return rl;
}

module.exports = { attachConsole, HELP, stripPrefix };
