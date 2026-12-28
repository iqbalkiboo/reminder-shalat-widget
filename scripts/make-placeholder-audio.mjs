// Membuat placeholder WAV (bukan MP3 adzan!) untuk pengembangan.
// HAPUS dan ganti dengan rekaman adzan berlisensi sebelum rilis (§7.4).
import { writeFileSync } from 'node:fs';

function wav(path, seconds = 2, freq = 440) {
  const rate = 8000;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const v = Math.sin((2 * Math.PI * freq * i) / rate) * 0.3;
    const fade = Math.min(1, i / 800, (n - i) / 800);
    data.writeInt16LE(Math.round(v * fade * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([header, data]));
}

const dir = new URL('../public/assets/audio/', import.meta.url).pathname.slice(1);
wav(`${dir}adzan-reguler.wav`);
wav(`${dir}adzan-subuh.wav`);
console.log('Placeholder audio dibuat (WAV). Ganti dengan rekaman adzan berlisensi sebelum rilis.');
