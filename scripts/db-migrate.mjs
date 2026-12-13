import { parseArgs } from 'node:util';
import { Pool } from '@neondatabase/serverless';
import { operator, run } from './roster-runtime.mjs';

await run(async (load) => {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean' },
      'confirm-instance': { type: 'string' },
      'confirm-database': { type: 'string' },
    },
  });
  const { connection, query } = await operator(load, values);
  const { migrate } = await load('migrations');
  const migrations = await migrate(
    query,
    async (sql) => {
      const pool = new Pool({ connectionString: connection, max: 1 });
      try {
        await pool.query(sql);
      } finally {
        await pool.end();
      }
    },
    !!values.apply,
  );
  console.log(JSON.stringify({ applied: !!values.apply, migrations }));
});
