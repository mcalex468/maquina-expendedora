import { Pool, type PoolClient, type QueryResultRow } from "pg";

const connectionString =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.DATABASE_POSTGRES_URL;

declare global {
  // eslint-disable-next-line no-var
  var __ppPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __ppSchema: Promise<void> | undefined;
}

function pool(): Pool {
  if (!connectionString) {
    throw new Error("Falta DATABASE_URL: conecta la base de datos Neon al proyecto en Vercel (Storage).");
  }
  if (!global.__ppPool) {
    const local = /localhost|127\.0\.0\.1/.test(connectionString);
    global.__ppPool = new Pool({
      connectionString,
      max: 5,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return global.__ppPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const r = await pool().query<T>(text, params);
  return r.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Crea las tablas si no existen (idempotente). Se ejecuta una vez por arranque. */
export function ensureSchema(): Promise<void> {
  if (!global.__ppSchema) {
    global.__ppSchema = pool()
      .query(SCHEMA)
      .then(() => undefined)
      .catch((e) => {
        global.__ppSchema = undefined;
        throw e;
      });
  }
  return global.__ppSchema;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'reponedor',
  permissions text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id serial PRIMARY KEY,
  code text NOT NULL DEFAULT '',
  name text NOT NULL,
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  code text NOT NULL DEFAULT '',
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL,
  cost numeric(10,2) NOT NULL DEFAULT 0,
  vat numeric(5,2) NOT NULL DEFAULT 21,
  category_id int REFERENCES categories(id) ON DELETE SET NULL,
  image_url text NOT NULL DEFAULT '',
  adult_only boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS machines (
  id serial PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT 'VM-M04',
  location text NOT NULL DEFAULT '',
  grid_rows int NOT NULL DEFAULT 5,
  grid_cols int NOT NULL DEFAULT 3,
  token text UNIQUE NOT NULL,
  last_seen timestamptz,
  status jsonb NOT NULL DEFAULT '{}'::jsonb,
  ui jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lanes (
  machine_id int NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
  lane int NOT NULL,
  product_id int REFERENCES products(id) ON DELETE SET NULL,
  capacity int NOT NULL DEFAULT 9,
  stock int NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (machine_id, lane)
);

CREATE TABLE IF NOT EXISTS sales (
  id bigserial PRIMARY KEY,
  machine_id int REFERENCES machines(id) ON DELETE SET NULL,
  client_id text UNIQUE,
  lane int,
  product_id int REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL DEFAULT 0,
  cost numeric(10,2) NOT NULL DEFAULT 0,
  vat numeric(5,2) NOT NULL DEFAULT 21,
  result text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_created_idx ON sales (created_at DESC);

-- La VM-M04 tiene 15 carriles (101-103 ... 501-503): corrige una vez las maquinas creadas con 5x10
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_settings WHERE key = 'migr_vm04_15') THEN
    UPDATE machines SET grid_cols = 3 WHERE model = 'VM-M04' AND grid_cols = 10;
    DELETE FROM lanes l USING machines m
     WHERE l.machine_id = m.id AND m.model = 'VM-M04' AND (l.lane % 100) > m.grid_cols AND l.product_id IS NULL;
    INSERT INTO app_settings (key, value) VALUES ('migr_vm04_15', '1');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ads (
  id serial PRIMARY KEY,
  kind text NOT NULL DEFAULT 'image',
  url text NOT NULL,
  title text NOT NULL DEFAULT '',
  duration_s int NOT NULL DEFAULT 8,
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS restocks (
  id bigserial PRIMARY KEY,
  machine_id int REFERENCES machines(id) ON DELETE CASCADE,
  user_id int REFERENCES users(id) ON DELETE SET NULL,
  lane int NOT NULL,
  before int NOT NULL,
  after int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Ofertas / packs: un precio para varios productos que la maquina suelta de sus carriles
CREATE TABLE IF NOT EXISTS offers (
  id serial PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL,
  image_url text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  auto_apply boolean NOT NULL DEFAULT false,
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS offer_items (
  offer_id int NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  product_id int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty int NOT NULL DEFAULT 1,
  PRIMARY KEY (offer_id, product_id)
);

-- Ventas de varios productos en un solo pago (cesta u oferta)
ALTER TABLE sales ADD COLUMN IF NOT EXISTS order_ref text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS offer_id int REFERENCES offers(id) ON DELETE SET NULL;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS offer_name text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS sales_order_idx ON sales (order_ref);

-- Ocultar productos automaticamente ciertos dias (0 = domingo ... 6 = sabado)
ALTER TABLE products ADD COLUMN IF NOT EXISTS hidden_days int[] NOT NULL DEFAULT '{}';

-- Seguridad: cerrar sesiones al cambiar contrasena y limitar intentos de entrada
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version int NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS login_attempts (
  id bigserial PRIMARY KEY,
  email text NOT NULL,
  ip text NOT NULL DEFAULT '',
  ok boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts (email, created_at);
CREATE INDEX IF NOT EXISTS login_attempts_ip_idx ON login_attempts (ip, created_at);

-- Anuncios: donde salen (pantalla completa en reposo, banner de arriba o los dos)
ALTER TABLE ads ADD COLUMN IF NOT EXISTS slot text NOT NULL DEFAULT 'ambos';

-- Sabor / variante del producto en ese carril (p.ej. vapers): el cliente lo elige
ALTER TABLE lanes ADD COLUMN IF NOT EXISTS variant text NOT NULL DEFAULT '';

-- Tira LED de la maquina (encendido, efecto, brillo y horario)
ALTER TABLE machines ADD COLUMN IF NOT EXISTS lights jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Incidencias: avisos de clientes (QR) y fallos detectados por la maquina (no cayo el producto)
CREATE TABLE IF NOT EXISTS incidents (
  id serial PRIMARY KEY,
  machine_id int REFERENCES machines(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'cliente',
  kind text NOT NULL DEFAULT '',
  order_ref text,
  contact text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  amount numeric(10,2) NOT NULL DEFAULT 0,
  ip text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'abierta',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incidents_created_idx ON incidents (created_at DESC);
CREATE INDEX IF NOT EXISTS incidents_ip_idx ON incidents (ip, created_at);
-- Aviso de stock bajo: true cuando ya se aviso de ese carril (vuelve a false al reponer)
ALTER TABLE lanes ADD COLUMN IF NOT EXISTS low_alert boolean NOT NULL DEFAULT false;
`;
