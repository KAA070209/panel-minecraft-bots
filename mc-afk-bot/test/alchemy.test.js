'use strict';

const EventEmitter = require('events');
const assert = require('assert');

const { attachAlchemy, findAlchemyFood, countAlchemyFood } = require('../lib/alchemy');
const { loadConfig } = require('../lib/config');
const { createController } = require('../lib/control');
const { resolveFeatureConfig } = require('../lib/runner');

let checks = 0;
function check(label, condition, extra) {
  checks += 1;
  assert.ok(condition, `${label}${extra ? ` (${extra})` : ''}`);
}

function quietLogger() {
  return { debug() {}, info() {}, warn() {}, success() {}, error() {} };
}

function makeBot(items = []) {
  const bot = new EventEmitter();
  bot.entity = { id: 0, position: { x: 0, y: 64, z: 0 } };
  bot.heldItem = null;
  bot.inventory = { items: () => items };
  bot.equip = async (item) => { bot.heldItem = item; };
  bot.consume = async () => {
    const held = bot.heldItem;
    if (!held) throw new Error('tidak ada item di tangan');
    held.count -= 1;
    if (held.count <= 0) {
      const idx = items.indexOf(held);
      if (idx !== -1) items.splice(idx, 1);
      if (bot.heldItem === held) bot.heldItem = null;
    }
  };
  return bot;
}

const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

process.stdout.write('\n');
process.stdout.write('[alchemy] deteksi item golden apple\n');
{
  const items = [
    { name: 'dirt', count: 64 },
    { name: 'enchanted_golden_apple', count: 1 },
    { name: 'golden_apple', count: 3 }
  ];
  const bot = makeBot(items);
  check('golden apple biasa diprioritaskan default', findAlchemyFood(bot).name === 'golden_apple');
  check('jumlah total gapple dihitung', countAlchemyFood(bot) === 4, String(countAlchemyFood(bot)));
  check('item lain diabaikan', findAlchemyFood(makeBot([{ name: 'apple', count: 5 }])) === null);
  check('count 0 diabaikan', findAlchemyFood(makeBot([{ name: 'golden_apple', count: 0 }])) === null);
  check('bot tanpa inventory aman', findAlchemyFood({}) === null);
}

process.stdout.write('\n');
process.stdout.write('[alchemy] config default + normalisasi\n');
{
  const defaults = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json' });
  check('alchemy default mati', defaults.alchemy.enabled === false);
  check('item default berisi golden apple', defaults.alchemy.items.includes('golden_apple'));
  check('item default berisi enchanted golden apple', defaults.alchemy.items.includes('enchanted_golden_apple'));

  const envOn = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json', MC_ALCHEMY: '1' });
  check('MC_ALCHEMY=1 menyalakan', envOn.alchemy.enabled === true);

  const custom = loadConfig([], {
    MC_NO_ENV_FILE: '1',
    MC_CONFIG_JSON: JSON.stringify({ alchemy: { enabled: true, loopMs: 10, retryMs: 10, idleRetryMs: 10, items: ['enchanted_golden_apple'] } })
  });
  check('custom item terbaca', custom.alchemy.items.length === 1 && custom.alchemy.items[0] === 'enchanted_golden_apple');
  check('loopMs dibatasi minimal', loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG_JSON: JSON.stringify({ alchemy: { loopMs: 1 } }) }).alchemy.loopMs >= 100);
}

process.stdout.write('\n');
process.stdout.write('[alchemy] resolveFeatureConfig + command metadata\n');
{
  const config = loadConfig([], { MC_NO_ENV_FILE: '1', MC_CONFIG: 'nonexistent-config.json' });
  const boot = resolveFeatureConfig(config, { featuresStopped: true, savedFeatureEnabled: null });
  check('boot stopall mematikan alchemy', boot.alchemy.enabled === false);
  const resumed = resolveFeatureConfig(config, {
    featuresStopped: true,
    savedFeatureEnabled: { combat: false, archery: false, shop: false, fishing: false, farm: false, mining: false, foraging: false, alchemy: true }
  });
  check('status reconnect alchemy dipakai kembali', resumed.alchemy.enabled === true);

  const controller = createController({ getTargets: () => [] });
  check('perintah alchemy ada di help', controller.help().some((line) => line.startsWith('alchemy ')));
}

async function agentTests() {
  process.stdout.write('\n');
  process.stdout.write('[alchemy] makan golden apple sampai habis lalu cek ulang inventory\n');
  {
    const items = [{ name: 'golden_apple', count: 2 }, { name: 'dirt', count: 64 }];
    const bot = makeBot(items);
    const agent = attachAlchemy(bot, {
      alchemy: { enabled: true, loopMs: 30, retryMs: 30, idleRetryMs: 50, items: ['golden_apple', 'enchanted_golden_apple'] }
    }, quietLogger());

    try {
      await wait(350);
      check('semua golden apple dimakan', agent.stats.golden === 2, String(agent.stats.golden));
      check('inventory gapple habis', countAlchemyFood(bot) === 0, String(countAlchemyFood(bot)));
      check('agent tetap aktif saat habis', agent.enabled === true);

      // recheck: tambah golden apple lagi setelah habis
      items.push({ name: 'golden_apple', count: 1 });
      await wait(250);
      check('gapple baru setelah habis ikut dimakan', agent.stats.golden === 3, String(agent.stats.golden));
    } finally {
      agent.stop();
    }
  }

  process.stdout.write('\n');
  process.stdout.write('[alchemy] yield saat combat busy\n');
  {
    const items = [{ name: 'golden_apple', count: 2 }];
    const bot = makeBot(items);
    let combat = true;
    const agent = attachAlchemy(bot, {
      alchemy: { enabled: true, loopMs: 30, retryMs: 30, idleRetryMs: 30 }
    }, quietLogger(), { combatBusy: () => combat });

    try {
      await wait(150);
      check('tidak makan saat combat busy', agent.stats.eaten === 0, String(agent.stats.eaten));
      combat = false;
      await wait(250);
      check('makan lanjut setelah combat selesai', agent.stats.eaten >= 1, String(agent.stats.eaten));
    } finally {
      agent.stop();
    }
  }
}

async function controlTests() {
  process.stdout.write('\n');
  process.stdout.write('[alchemy] kontrol command\n');
  {
    const bot = makeBot([{ name: 'golden_apple', count: 1 }]);
    const alchemy = attachAlchemy(bot, { alchemy: { enabled: false, loopMs: 30, retryMs: 30, idleRetryMs: 30 } }, quietLogger());
    const controller = createController({
      getTargets: () => [{ name: 'bot1', runner: { state: { bot, alchemy } } }]
    });

    const off = await controller.execute('alchemy bot1');
    check('status alchemy bisa dibaca', off.ok === true && /OFF/.test(off.results[0].lines[0]), JSON.stringify(off.results));
    const on = await controller.execute('alchemy bot1 on');
    check('alchemy on menyalakan', on.ok === true && alchemy.enabled === true);
    await controller.execute('stop bot1');
    check('stop mematikan alchemy', alchemy.enabled === false);
    alchemy.stop();
  }
}

(async () => {
  await agentTests();
  await controlTests();
  process.stdout.write(`\n${checks} pemeriksaan alchemy lolos\n`);
})().catch((err) => {
  process.stderr.write(`\nFAIL  ${err.message}\n`);
  process.exitCode = 1;
});
