'use strict';

// Packet server -> client yang gagal diparse biasanya berarti stream sudah
// desync, bukan sekadar error lokal. Pola ini dipakai runner supaya koneksi
// bisa diputus dan disambung ulang lebih cepat daripada menunggu keepalive
// timeout (30 detik).
const PROTOCOL_DESYNC_PATTERN = /parse error for play\.|array size is abnormally large|invalid tag:|partialreaderror|unexpected buffer end|read error for undefined/i;

function isProtocolDesyncError(err) {
  if (!err) return false;
  const message = typeof err === 'string' ? err : String(err.message || '');
  return PROTOCOL_DESYNC_PATTERN.test(message);
}

// mineflayer/minecraft-protocol yang terpasang baru sampai 26.1. Server yang
// mengiklankan 26.2/26.3 perlu diturunkan supaya auto-detect tidak memilih
// protokol yang belum ada definisinya di library.
function isUnsupportedFutureVersion(version) {
  return /^26\.[23](\.|$)/.test(String(version || ''));
}

module.exports = { isProtocolDesyncError, isUnsupportedFutureVersion };
