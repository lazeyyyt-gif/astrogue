# Astrogue runtime architecture

Astrogue is split into three runtime layers. The frontend and Lua gameplay code do not connect to MariaDB directly.

## Services

1. **Frontend** — files in `client/`. It talks to the business server over HTTP and WebSocket.
2. **Business server** — `business/server.js`. It serves the frontend, owns the WebSocket session, starts the Lua worker, and handles game/save events.
3. **Database bridge** — `database/bridge.js`. A small HTTP client used by the business server. It contains no SQL and knows only the database service API.
4. **Database service** — `database/server.js`. Owns MariaDB credentials, connections, schema setup, and SQL operations.

The Lua worker remains in `worker/` and communicates with the business server over standard input/output.

## Local connections

| Component | Address | Purpose |
| --- | --- | --- |
| Frontend + business server | `127.0.0.1:8080` | HTTP assets and game WebSocket |
| Database service | `127.0.0.1:8081` | Private JSON API for persistence |
| MariaDB | `127.0.0.1:3306` | Persistent storage |

The database service binds only to loopback by default. It should not be exposed directly to the network.

## Database API

- `GET /health`
- `GET /api/profiles/:profileId/save-slots`
- `PUT /api/profiles/:profileId/save-slots/:slot`
- `DELETE /api/profiles/:profileId/save-slots/:slot`
- `GET /api/profiles/:profileId/progression`
- `PUT /api/profiles/:profileId/progression`
- `DELETE /api/profiles/:profileId/progression`

The business server uses the database bridge for these operations. If the database service is unavailable, the game falls back to its local save files.

## Starting Astrogue

- `bun run start` starts the database service and business server.
- `bun run dev` starts the database service and runs the business server with Bun watch mode.
- `bun test` runs the JavaScript integration tests.
- `bun run test` runs the JavaScript and Lua test suites.

The database service reads the raw database values from the project `.env` file by default. This avoids Bun's automatic expansion of dollar signs in passwords. Set `ASTROGUE_DB_USE_ENV=1` only when intentionally providing the database settings through process environment variables.
