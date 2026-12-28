import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Pengingat Shalat',
    version: '0.1.0',
    description: 'Pengingat jadwal shalat, adzan Makkah, dan hadits pengingat untuk Indonesia.',
    permissions: ['storage', 'alarms', 'notifications', 'offscreen', 'geolocation'],
    // Toast hanya di UI milik produk; tanpa content script/host permission (§7.6, §10).
    icons: { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
    action: {
      default_title: 'Pengingat Shalat',
      default_icon: { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
    },
  },
});
