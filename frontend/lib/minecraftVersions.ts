// Versi Bedrock yang dikenal oleh bedrock-protocol 3.59 (kompatibel Node 22).
// Engine Bedrock saat ini masih tahap spike: koneksi + join + chat.
export const BEDROCK_VERSIONS = [
  '1.21.130',
  '1.21.124',
  '1.21.120',
  '1.21.111',
  '1.21.100',
  '1.21.90',
  '1.21.80',
  '1.21.60',
  '1.21.42',
  '1.21.2',
  '1.21.0',
  '1.20.80'
] as const;

export type MinecraftEdition = 'java' | 'bedrock';

export function versionsForEdition(edition: MinecraftEdition): readonly string[] {
  return edition === 'bedrock' ? BEDROCK_VERSIONS : MINECRAFT_VERSIONS;
}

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
