import { readEnv } from '../env.ts';
import { connectDb } from './client.ts';

const handle = connectDb(readEnv().DATABASE_URL, (error) => console.error(error.message));
try {
  await handle.migrate();
  console.log('Migrations applied.');
} finally {
  await handle.close();
}
