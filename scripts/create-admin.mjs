import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import { createAdmin } from '../server/auth/seed-admin.js';
import { ensureIndexes, openDatabase } from '../server/db/index.js';

dotenv.config({ quiet: true });

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    password: { type: 'string' },
    name: { type: 'string' },
  },
});

const email = values.email || process.env.ADMIN_EMAIL;
const password = values.password || process.env.ADMIN_PASSWORD;
const displayName = values.name || process.env.ADMIN_DISPLAY_NAME || 'ReLoop admin';

if (!email || !password) {
  console.error('Usage: npm run admin:create -- --email admin@example.com --password "a long passphrase" [--name "Display name"]');
  process.exit(1);
}

const { repositories, mongoDb, close } = await openDatabase();

try {
  if (mongoDb) await ensureIndexes(mongoDb);
  const result = await createAdmin({ repositories, email, password, displayName });
  if (result.created) {
    console.log(`Admin created: ${email}`);
  } else if (result.promoted) {
    console.log(`Existing account promoted to admin: ${email}`);
  } else {
    console.log(`Already an admin: ${email}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await close();
}
