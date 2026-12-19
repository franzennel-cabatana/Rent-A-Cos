import postgres from 'postgres'
import { createHash } from 'node:crypto'

// Use the IPv4 session pooler. Credentials are independent fields, so passwords
// containing #, @, / or % never need URL encoding.
export function poolSettings(env) {
  for (const name of [
    'SUPABASE_DB_HOST',
    'SUPABASE_DB_USER',
    'SUPABASE_DB_PASSWORD',
    'RENT_A_COS_MFA_KEY',
    'RENT_A_COS_ADMIN_SETUP'
  ]) {
    if (!env[name]?.trim()) throw Error('Missing ' + name + '. Check your server environment.')
  }
  const host = env.SUPABASE_DB_HOST.trim().toLowerCase()
  const user = env.SUPABASE_DB_USER.trim()
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.pooler\.supabase\.com$/.test(host))
    throw Error('SUPABASE_DB_HOST must be the Session pooler hostname without a port or URL.')
  if (!/^[a-z_][a-z0-9_-]*\.[a-z0-9]+$/i.test(user))
    throw Error('Use the full Session pooler user, including the project reference.')
  const key = env.RENT_A_COS_MFA_KEY
  if (Buffer.from(key, 'base64').length !== 32 || Buffer.from(key, 'base64').toString('base64') !== key)
    throw Error('RENT_A_COS_MFA_KEY must contain exactly 32 bytes encoded in Base64.')
  return {
    host,
    port: 5432,
    user,
    password: env.SUPABASE_DB_PASSWORD,
    database: 'postgres',
    ssl: { rejectUnauthorized: true },
    max: 3,
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false,
    onnotice: () => {},
    connection: { application_name: 'rent-a-cos' }
  }
}

class StorageError extends Error {}
export async function connectSupabase(env, backup) {
  const sql = postgres(poolSettings(env))
  try {
    return await initialize(sql, env.RENT_A_COS_MFA_KEY, backup)
  } catch (e) {
    await sql.end({ timeout: 1 }).catch(() => {})
    if (e instanceof StorageError) throw e
    // Never include connection details, bound values or raw provider responses in server logs.
    const code = /^[A-Z0-9_]+$/.test(e.code) ? e.code : 'CONNECTION_ERROR'
    throw Error(
      'Supabase startup failed (' +
        code +
        '). Check the Session pooler settings, project status and database access.'
    )
  }
}

// Only the Node server connects. No app data or password hashes go in the public API schema.
export async function initialize(sql, key, backup) {
  const keyId = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex')
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(817311995)`
    await tx`create schema if not exists rent_a_cos`
    await tx`revoke all on schema rent_a_cos from public`
    await tx`create table if not exists rent_a_cos.settings (
      id integer primary key check (id = 1), key_id text not null)`
    await tx`create table if not exists rent_a_cos.shops (
      id text primary key, version integer not null, content text not null)`
    await tx`create table if not exists rent_a_cos.photos (
      id text primary key, photo bytea not null)`
    await tx`revoke all on all tables in schema rent_a_cos from public`
    await tx`insert into rent_a_cos.settings(id,key_id) values (1,${keyId}) on conflict do nothing`
    const [settings] = await tx`select key_id from rent_a_cos.settings where id=1`
    if (settings.key_id !== keyId)
      throw new StorageError(
        'The MFA key has changed. Restore the original RENT_A_COS_MFA_KEY for this project.'
      )
    if (backup) {
      await tx`lock table rent_a_cos.shops, rent_a_cos.photos in access exclusive mode`
      const [used] = await tx`select exists(select 1 from rent_a_cos.shops)
          or exists(select 1 from rent_a_cos.photos) as occupied`
      if (used.occupied)
        throw new StorageError(
          'Import stopped. Use a fresh Supabase project. No existing data was changed.'
        )
      const { version, content } = backup.shop
      await tx`insert into rent_a_cos.shops(id,version,content) values ('main',${version},${content})`
      for (const row of backup.photos)
        await tx`insert into rent_a_cos.photos(id,photo) values (${row.id},${Buffer.from(row.photo)})`
    }
  })
  return adapter(sql)
}

// Map the seven statements in the rental API to parameterized PostgreSQL queries.
// Preserve the version check so concurrent bookings cannot overwrite each other.
function adapter(sql) {
  const queries = {
    "SELECT content FROM shops WHERE id='main'": () =>
      sql`select content from rent_a_cos.shops where id='main'`,
    "SELECT version, content FROM shops WHERE id='main'": () =>
      sql`select version,content from rent_a_cos.shops where id='main'`,
    "INSERT OR IGNORE INTO shops(id,version,content) VALUES('main',0,?)": (content) =>
      sql`insert into rent_a_cos.shops (id,version,content) values ('main',0,${content}) on conflict (id) do nothing`,
    "UPDATE shops SET content=?,version=version+1 WHERE id='main' AND version=?": (content, version) =>
      sql`update rent_a_cos.shops set content=${content}, version=version+1 where id='main' and version=${version}`,
    'SELECT photo FROM photos WHERE id=?': (id) =>
      sql`select photo from rent_a_cos.photos where id=${id}`,
    'INSERT INTO photos(id,photo) VALUES(?,?)': (id, bytes) =>
      sql`insert into rent_a_cos.photos (id,photo) values (${id},${Buffer.from(bytes)})`,
    'DELETE FROM photos WHERE id=?': (id) => sql`delete from rent_a_cos.photos where id=${id}`
  }
  return {
    close: () => sql.end({ timeout: 5 }),
    prepare(query) {
      if (!Object.hasOwn(queries, query)) throw Error('Unsupported rental database operation.')
      const execute = async (args) => {
        try {
          return await queries[query](...args)
        } catch {
          throw Error('Supabase query failed. Check connectivity and project status.')
        }
      }
      const bind = (...args) => ({
        first: async () => (await execute(args))[0],
        run: async () => ({ meta: { changes: (await execute(args)).count } })
      })
      return { ...bind(), bind }
    }
  }
}
