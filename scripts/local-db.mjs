import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
export function localDB(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY)')
  for (const f of readdirSync('drizzle')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (!db.prepare('SELECT name FROM _local_migrations WHERE name=?').get(f)) {
      db.exec(readFileSync('drizzle/' + f, 'utf-8'))
      db.prepare('INSERT INTO _local_migrations VALUES(?)').run(f)
    }
  }
  return {
    prepare(sql) {
      const stmt = db.prepare(sql)
      const bind = (...args) => ({
        first: () => stmt.get(...args),
        run: () => ({
          meta: stmt.run(...args.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v)))
        })
      })
      return { ...bind(), bind }
    }
  }
}
