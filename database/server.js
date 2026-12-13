const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const mariadb = require('mariadb');

function loadEnvironment() {
  const filePath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const value = line.trim();
    if (!value || value.startsWith('#')) continue;

    const separator = value.indexOf('=');
    if (separator < 1) continue;

    const key = value.slice(0, separator).trim();
    let content = value.slice(separator + 1).trim();
    if ((content.startsWith('"') && content.endsWith('"')) ||
        (content.startsWith("'") && content.endsWith("'"))) {
      content = content.slice(1, -1);
    }

    // Bun expands dollar expressions while loading .env. Read DB credentials
    // from the raw file by default; set ASTROGUE_DB_USE_ENV=1 to override.
    const isDatabaseSetting = ['ASTROGUE_DB_HOST', 'ASTROGUE_DB_PORT', 'ASTROGUE_DB_USER', 'ASTROGUE_DB_PASSWORD', 'ASTROGUE_DB_NAME'].includes(key);
    if (isDatabaseSetting && process.env.ASTROGUE_DB_USE_ENV !== '1') {
      process.env[key] = content;
    } else if (process.env[key] === undefined || process.env[key] === '') {
      process.env[key] = content;
    }
  }
}

loadEnvironment();

const host = process.env.ASTROGUE_DB_SERVICE_HOST || '127.0.0.1';
const port = Number(process.env.ASTROGUE_DB_SERVICE_PORT) || 8081;
const databaseConfig = {
  host: process.env.ASTROGUE_DB_HOST || '127.0.0.1',
  port: Number(process.env.ASTROGUE_DB_PORT) || 3306,
  user: process.env.ASTROGUE_DB_USER || 'astrogue',
  password: process.env.ASTROGUE_DB_PASSWORD || '',
  database: process.env.ASTROGUE_DB_NAME || 'astrogue',
  connectTimeout: 10000
};

let schemaReady = false;

async function withConnection(callback) {
  const connection = await mariadb.createConnection(databaseConfig);
  try {
    return await callback(connection);
  } finally {
    await connection.end();
  }
}

async function initializeSchema() {
  await withConnection(async connection => {
    await connection.query(`CREATE TABLE IF NOT EXISTS save_slots (
      profile_id VARCHAR(191) NOT NULL DEFAULT 'default',
      slot TINYINT UNSIGNED NOT NULL,
      payload LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (profile_id, slot),
      CONSTRAINT valid_save_slot CHECK (slot BETWEEN 1 AND 3)
    )`);

    await connection.query(`CREATE TABLE IF NOT EXISTS progression_state (
      profile_id VARCHAR(191) NOT NULL DEFAULT 'default' PRIMARY KEY,
      id TINYINT UNSIGNED NOT NULL DEFAULT 1,
      payload LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT single_progression_row CHECK (id = 1)
    )`);

    await connection.query("ALTER TABLE save_slots ADD COLUMN IF NOT EXISTS profile_id VARCHAR(191) NOT NULL DEFAULT 'default' FIRST");
    await connection.query('ALTER TABLE save_slots DROP PRIMARY KEY, ADD PRIMARY KEY (profile_id, slot)');
    await connection.query("ALTER TABLE progression_state ADD COLUMN IF NOT EXISTS profile_id VARCHAR(191) NOT NULL DEFAULT 'default' FIRST");
    await connection.query('ALTER TABLE progression_state MODIFY id TINYINT UNSIGNED NOT NULL DEFAULT 1');
    await connection.query('ALTER TABLE progression_state DROP PRIMARY KEY, ADD PRIMARY KEY (profile_id)');
  });
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2 * 1024 * 1024) throw new Error('Request body is too large');
  }
  return body ? JSON.parse(body) : {};
}

async function handleRequest(request, response) {
  const url = new URL(request.url, 'http://' + host + ':' + port);

  if (request.method === 'GET' && url.pathname === '/health') {
    if (!schemaReady) {
      return sendJson(response, 503, { ok: false, error: 'Database schema is not ready' });
    }
    try {
      await withConnection(connection => connection.query('SELECT 1'));
      return sendJson(response, 200, { ok: true, service: 'astrogue-database' });
    } catch (error) {
      return sendJson(response, 503, { ok: false, error: 'Database unavailable' });
    }
  }

  const match = url.pathname.match(/^\/api\/profiles\/([^/]+)\/(save-slots(?:\/([1-3]))?|progression)$/);
  if (!match) return sendJson(response, 404, { error: 'Not found' });

  const profileId = decodeURIComponent(match[1]).slice(0, 191) || 'default';
  const resource = match[2];
  const slot = match[3] ? Number(match[3]) : null;

  try {
    const result = await withConnection(async connection => {
      if (resource === 'save-slots' && request.method === 'GET') {
        const rows = await connection.query(
          'SELECT slot, payload, updated_at FROM save_slots WHERE profile_id = ? ORDER BY slot',
          [profileId]
        );
        return rows.map(row => {
          const data = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
          data.slot = Number(row.slot);
          return { slot: Number(row.slot), data, updatedAt: row.updated_at };
        });
      }

      if (resource.startsWith('save-slots/') && request.method === 'PUT') {
        const body = await readJson(request);
        if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
          const error = new Error('A save payload is required');
          error.status = 400;
          throw error;
        }
        body.data.slot = slot;
        await connection.query(
          'INSERT INTO save_slots (profile_id, slot, payload) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = CURRENT_TIMESTAMP',
          [profileId, slot, JSON.stringify(body.data)]
        );
        return { saved: true };
      }

      if (resource.startsWith('save-slots/') && request.method === 'DELETE') {
        await connection.query('DELETE FROM save_slots WHERE profile_id = ? AND slot = ?', [profileId, slot]);
        return { deleted: true };
      }

      if (resource === 'progression' && request.method === 'GET') {
        const rows = await connection.query(
          'SELECT payload FROM progression_state WHERE profile_id = ? LIMIT 1',
          [profileId]
        );
        return { payload: rows.length ? rows[0].payload : null };
      }

      if (resource === 'progression' && request.method === 'PUT') {
        const body = await readJson(request);
        if (typeof body.payload !== 'string') {
          const error = new Error('A serialized progression payload is required');
          error.status = 400;
          throw error;
        }
        JSON.parse(body.payload);
        await connection.query(
          'INSERT INTO progression_state (id, profile_id, payload) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = CURRENT_TIMESTAMP',
          [profileId, body.payload]
        );
        return { saved: true };
      }

      if (resource === 'progression' && request.method === 'DELETE') {
        await connection.query('DELETE FROM progression_state WHERE profile_id = ?', [profileId]);
        return { deleted: true };
      }

      const error = new Error('Method not allowed');
      error.status = 405;
      throw error;
    });

    return sendJson(response, 200, result);
  } catch (error) {
    const status = error.status || 503;
    console.error('[Database] Request failed:', error.message);
    return sendJson(response, status, { error: status === 503 ? 'Database operation failed' : error.message });
  }
}

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch(error => {
    console.error('[Database] Request handler failed:', error.message);
    if (!response.headersSent) sendJson(response, 500, { error: 'Internal database service error' });
    else response.destroy();
  });
});

server.listen(port, host, async () => {
  console.log('[Database] Service listening on http://' + host + ':' + port);
  try {
    await initializeSchema();
    schemaReady = true;
    console.log('[Database] MariaDB schema ready');
  } catch (error) {
    schemaReady = false;
    console.error('[Database] MariaDB unavailable:', error.message);
  }
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 2000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
