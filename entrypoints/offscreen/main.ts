// Tanpa UI: hanya memutar audio dan melaporkan status (§7.4).
let current: HTMLAudioElement | null = null;
let stopTimer: number | undefined;

browser.runtime.onMessage.addListener((msg: unknown) => {
  const m = msg as { type?: string; asset?: string; volume?: number } | undefined;
  if (m?.type === 'play') {
    void play(m.asset ?? 'adzan-reguler', m.volume ?? 0.8);
  }
  if (m?.type === 'stop') stop();
});

// Beri tahu background bahwa pendengar pesan sudah siap (hindari pesan play hilang).
void browser.runtime.sendMessage({ type: 'offscreenReady' }).catch(() => {});

async function play(asset: string, volume: number) {
  stop();
  const audio = new Audio(`${browser.runtime.getURL('/')}assets/audio/${asset}.mp3`);
  audio.volume = volume;
  current = audio;
  audio.addEventListener('ended', stop);
  try {
    await audio.play();
  } catch {
    report(false);
    return; // fallback: notifikasi tetap tampil dengan tombol Putar Adzan
  }
  // Batas pengaman durasi: 5 menit (file adzan nyata ≤ ~3 menit).
  stopTimer = window.setTimeout(stop, 5 * 60_000);
  report(true, asset);
}

function report(playing: boolean, asset?: string) {
  void browser.runtime.sendMessage({ type: 'adhanState', playing, asset }).catch(() => {});
}

function stop() {
  if (stopTimer) clearTimeout(stopTimer);
  if (current) {
    current.pause();
    current = null;
    report(false);
  }
}



