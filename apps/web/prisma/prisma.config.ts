import path from 'node:path';
import { defineConfig } from 'prisma/config';

// Load .env.local from the web app root
import 'dotenv/config';
import { config } from 'dotenv';
config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!dbUrl) {
  throw new Error('DIRECT_URL or DATABASE_URL must be set in .env.local');
}

export default defineConfig({
  earlyAccess: true,
  schema: path.join(import.meta.dirname, 'schema.prisma'),
  datasource: {
    url: dbUrl,
  },
  migrate: {
    url: dbUrl,
  },
});
