import dotenv from 'dotenv';
import { closeMongo, getMongoDb, pingMongo } from '../server/mongo.js';

dotenv.config({ quiet: true });

try {
  const result = await pingMongo();
  const db = await getMongoDb();
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();

  process.stdout.write(`MongoDB ping: ok (${result.database}, ${result.latencyMs} ms)\n`);
  process.stdout.write(
    `Collections:  ${collections.map((entry) => entry.name).join(', ') || '(none yet — run npm run db:init)'}\n`,
  );
} catch (error) {
  process.stderr.write(`MongoDB ping failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  await closeMongo();
}
