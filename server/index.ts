import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createApp } from './app';
import { createDatabase, migrate } from './db';
import { createSecretBox, dataDirFromDatabaseUrl, loadSecretKey } from './auth/secretBox';

const PORT = Number(process.env.PORT ?? 3000);

/**
 * Where the built SPA lives. Serving it from the same process is what makes the
 * self-host story a single container and a single origin — which in turn means
 * the session cookie needs no cross-site configuration at all.
 */
const STATIC_ROOT = process.env.STATIC_ROOT ?? './dist';

async function main() {
  const { db, client } = createDatabase();
  await migrate(client);

  const databaseUrl = process.env.DATABASE_URL ?? 'file:./data/brassworth.db';
  const secretKey = loadSecretKey(process.env.APP_SECRET, dataDirFromDatabaseUrl(databaseUrl));

  const app = createApp({
    db,
    // Only mark cookies Secure (and send HSTS) when actually served over HTTPS,
    // or a LAN install on plain http:// silently loses its session.
    secureCookies: process.env.COOKIE_SECURE === 'true',
    allowSignup: process.env.ALLOW_SIGNUP !== 'false',
    trustProxy: process.env.TRUST_PROXY === 'true',
    secretBox: createSecretBox(secretKey),
    adminEmails: (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
    publicUrl: process.env.PUBLIC_URL?.trim() || null,
  });

  // Registered after createApp's middleware, so static files and the SPA shell
  // get the same security headers as the API.
  if (existsSync(STATIC_ROOT)) {
    app.use('/*', serveStatic({ root: STATIC_ROOT }));

    // Client-side routing: anything that is not an API call and not a real file
    // is a route the browser should resolve, so hand back the shell.
    const shell = await readFile(`${STATIC_ROOT}/index.html`, 'utf-8').catch(() => null);
    if (shell) {
      app.notFound((c) =>
        c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.html(shell)
      );
    }
  } else {
    console.warn(`No built frontend at ${STATIC_ROOT}; serving the API only.`);
  }

  serve({ fetch: app.fetch, port: PORT }, (info) => {
    console.log(`Brassworth listening on http://localhost:${info.port}`);
  });
}

main().catch((error) => {
  console.error('Failed to start:', error);
  process.exit(1);
});
