// Pemutar audio adzan untuk web. Aset di /public/assets/audio (MP3).
let current: HTMLAudioElement | null = null;

export function playAdzan(prayer: string, volume = 0.8): void {
  stopAdzan();
  if (typeof Audio === 'undefined') return;
  const asset = prayer === 'fajr' ? 'adzan-subuh' : 'adzan-reguler';
  const audio = new Audio(`/assets/audio/${asset}.mp3`);
  audio.volume = Math.max(0, Math.min(1, volume));
  current = audio;
  audio.addEventListener('ended', () => {
    if (current === audio) current = null;
  });
  void audio.play().catch(() => {
    // Autoplay diblokir browser: pengguna tetap bisa menekan tombol putar manual.
    if (current === audio) current = null;
  });
}

export function stopAdzan(): void {
  if (!current) return;
  current.pause();
  current.currentTime = 0;
  current = null;
}
