import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['shared/**/*.test.js', 'server/**/*.test.js', 'src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['shared/**/*.js', 'server/**/*.js', 'src/lib/**/*.ts', 'src/components/EstimateCard.tsx'],
      exclude: ['shared/**/*.test.js', 'server/**/*.test.js', 'server/index.js', 'src/**/*.test.*'],
    },
  },
});
