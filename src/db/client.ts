import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import * as schema from './schema';

const connectionString =
  (typeof process !== 'undefined' && process.env?.DATABASE_URL) ||
  import.meta.env.DATABASE_URL ||
  '';

if (!connectionString) {
  throw new Error('DATABASE_URL is not set (see .env.example)');
}

const client = neon(connectionString);

export const db = drizzle(client, { schema });
