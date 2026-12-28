import { defineConfig } from 'vitest/config';

// Test paket konten tidak boleh ikut memuat vite.config.ts milik app web di root.
export default defineConfig({
  test: {
    root: import.meta.dirname,
  },
});
