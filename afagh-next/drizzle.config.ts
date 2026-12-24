import type { Config } from 'drizzle-kit';

export default {
  dialect: 'postgresql',
  // schema.ts (259 tables) + 8 schema-*.ts fragments (25 tables) = 284 pgTable tables.
  // schema.ts does NOT re-export the fragments, so both patterns are required.
  schema: ['./src/db/schema.ts', './src/db/schema-*.ts'],
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL || 'postgres://afagh:afagh@localhost:5432/afagh_db' },
} satisfies Config;
