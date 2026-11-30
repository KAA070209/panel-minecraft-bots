'use strict';

/**
 * Entry point untuk bot Bedrock (edition: "bedrock").
 * Ini masih spike: tujuannya memvalidasi koneksi/login/join/chat serta status
 * yang dikirim ke panel. Belum ada fitur AFK/farm/combat seperti engine Java.
 */

const { loadConfig } = require('./lib/config');
const { createLogger } = require('./lib/logger');
const { createBedrockRunner } = require('./lib/bedrockRunner');
const { startControlApi } = require('./lib/api');

function main() {
  const config = loadConfig();
  if (config.edition !== 'bedrock') {
    throw new Error('bedrock.js hanya untuk config.edition = "bedrock"');
  }

  const logger = createLogger({
    file: config.logging.file,
    color: config.logging.color,
    level: config.logging.level,
    maxLogFileBytes: config.logging.maxLogFileBytes
  });

  logger.info(
    `Bedrock spike: ${config.server.host}:${config.server.port} sebagai ${config.account.username} ` +
    `(versi ${config.version || 'auto'})`
  );

  const runner = createBedrockRunner({ config, logger });
  runner.setOptions({ sendGreeting: true });

  let api = null;
  startControlApi({
    config,
    logger,
    getTargets: () => [runner.getTarget()]
  }).then((server) => {
    api = server;
  }).catch((error) => {
    logger.error(`api kontrol gagal: ${error.message}`);
  });

  let stopping = false;
  async function shutdown(reason = 'dimatikan manual') {
    if (stopping) return;
    stopping = true;
    if (api) await api.close().catch(() => {});
    runner.shutdown(reason);
    logger.close();
    process.exit(0);
  }

  process.on('SIGINT', () => { void shutdown('SIGINT (Ctrl+C)'); });
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('uncaughtException', (error) => {
    logger.error(`uncaught exception: ${error && error.stack ? error.stack : error}`);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error(`unhandled rejection: ${reason}`);
  });

  runner.connect();
  return { config, logger, runner, shutdown };
}

if (require.main === module) {
  main();
}

module.exports = { main };
