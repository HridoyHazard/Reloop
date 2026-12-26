import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    define: {
      'globalThis.__RELOOP_POSTAGE_PENCE__': JSON.stringify(env.POSTAGE_PENCE ?? ''),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:8787',
      },
    },
    build: {
      sourcemap: false,
    },
  };
});
