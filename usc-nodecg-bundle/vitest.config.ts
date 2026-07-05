import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@usc-stream-overlay': `${__dirname}/src/`,
    },
  },
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
