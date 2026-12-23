import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// E2E entry point: start each run with an empty booking store, then boot the
// normal production server that serves the built SPA from dist/. The E2E run
// uses the in-memory store so it is repeatable and never touches the real DB.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.RELOOP_DATA_FILE || path.join(__dirname, '../server/data/e2e-bookings.json');

if (!process.env.STORAGE) process.env.STORAGE = 'memory';
fs.rmSync(dataFile, { force: true });
await import('../server/index.js');
