import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ mode }) => ({
  plugins: mode === 'https' ? [basicSsl()] : [],
  server: {
    port: 5173
  },
  preview: {
    port: 4173
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts']
  }
}));
