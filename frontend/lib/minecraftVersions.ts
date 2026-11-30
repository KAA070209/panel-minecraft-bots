// Versi yang didukung oleh mineflayer/minecraft-protocol yang dipakai worker.
// Jangan memasukkan versi di luar daftar ini (mis. 26.2/26.3) karena parser
// protokol bisa kehilangan sinkronisasi saat server mengirim packet.
export const MINECRAFT_VERSIONS = [
  '26.1',
  '1.21.11',
  '1.21.9',
  '1.21.8',
  '1.21.4',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.1',
  '1.19.4',
  '1.18.2',
  '1.16.5',
  '1.12.2'
] as const;
