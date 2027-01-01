import { readDatabaseUrl } from '../env.ts';
import { connectDb } from './client.ts';

const databaseUrl = readDatabaseUrl();
if (!databaseUrl && process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is required in production.');
const handle = connectDb(databaseUrl, (error) => console.error(error.message));
try {
  await handle.migrate();
  console.log('Migrations applied.');
} finally {
  await handle.close();
}
