import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: {
        // Audio adzan yang pernah dimuat tetap tersedia offline (§7.4) tanpa membebani precache awal.
        runtimeCaching: [
          {
            urlPattern: /\/assets\/audio\/.*\.mp3$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'adzan-audio',
              expiration: { maxEntries: 4 },
            },
          },
        ],
      },
      manifest: {
        name: 'Pengingat Shalat',
        short_name: 'Pengingat Shalat',
        description: 'Pengingat jadwal shalat untuk Indonesia',
        lang: 'id',
        theme_color: '#0F514A',
        background_color: '#F7F5EF',
        display: 'standalone',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
});
