import { defineConfig } from 'vitest/config';

// Test paket core tidak boleh ikut memuat vite.config.ts milik app web di root.
export default defineConfig({
  test: {
    root: import.meta.dirname,
  },
});
