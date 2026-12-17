// The App Database connection `app` (ERH_DB_APP_URL), used only when the app has one.
// Node.js has no PostgreSQL client built in. To use the Database, add `pg` to package.json
// with its package-lock.json (README.md, "Add a package without a terminal"), and set
// "build": ["npm", "ci", "--omit=dev", "--ignore-scripts"] in erh-app.json so
// node_modules lands inside the artifact folder. Fetching it needs agent
// network access at Restrict or Open: a new Project's destination rules already allow npm.
import { databaseUrl } from './erh.mjs';

let pool;

async function connect() {
  const connectionString = databaseUrl('app');
  if (connectionString === null) return null;
  if (pool === undefined) {
    const { default: pg } = await import('pg').catch(() => {
      throw new Error('ERH_DB_APP_URL is set but the pg package is not installed');
    });
    // The URL already carries sslmode; the platform sets the CA bundle for Node.js. Every task
    // shares the Database login's connections, and ERH_DB_APP_MAX_CONNECTIONS is this task's part.
    const share = Number.parseInt(process.env.ERH_DB_APP_MAX_CONNECTIONS ?? '', 10);
    pool = new pg.Pool({ connectionString, max: share > 0 ? share : 4 });
  }
  return pool;
}

// Tables live in the `app_data` schema. Name every column and qualify it with its table, so a
// column a later migration adds never changes what this release reads.
export async function listItems() {
  const db = await connect();
  if (db === null) return null;
  const result = await db.query(
    `SELECT items.item_id, items.title, items.created_at
       FROM app_data.items AS items
      ORDER BY items.created_at DESC
      LIMIT 50`,
  );
  return result.rows;
}

// A write. A published release may write only after it is serving, so never write at startup
// or from GET /healthz.
export async function addItem(title) {
  const db = await connect();
  if (db === null) return null;
  const result = await db.query(
    `INSERT INTO app_data.items (item_id, title, created_at)
     VALUES (gen_random_uuid(), $1, now())
     RETURNING item_id, title, created_at`,
    [title],
  );
  return result.rows[0];
}
