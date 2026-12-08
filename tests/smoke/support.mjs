// Shared helpers for the smoke and sanity suites: start the preview stand-in on a free
// port, wait for it, sign in as a sample account and call the API with plain fetch.
// Nothing here talks to AWS; the stand-in holds fictional data in memory.

/* global fetch, Buffer, URL */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = path.join(ROOT, 'frontend', 'preview-server', 'server.mjs');

// Sample accounts from frontend/preview-server/seed.mjs
export const ACCOUNTS = {
  admin: { email: 'admin@preview.test', role: 'ADMIN' },
  citizen: { email: 'citizen@preview.test', role: 'CITIZEN' },
  neighbour: { email: 'neighbour@preview.test', role: 'CITIZEN' },
  crew: { email: 'crew@preview.test', role: 'CREW' },
  crew2: { email: 'crew2@preview.test', role: 'CREW' },
  crew3: { email: 'crew3@preview.test', role: 'CREW' },
};

export async function freePort() {
  const srv = createServer();
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const { port } = srv.address();
  srv.close();
  await once(srv, 'close');
  return port;
}

export async function waitForHttp(url, { timeoutMs = 30_000, child } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) throw new Error(`process exited (${child.exitCode})`);
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      last = `status ${res.status}`;
    } catch (e) {
      last = e.message;
    }
    await delay(200);
  }
  throw new Error(`${url} was not ready after ${timeoutMs} ms (${last})`);
}

// Starts frontend/preview-server/server.mjs as its own process, as `pnpm preview` does.
export async function startStandIn() {
  const port = await freePort();
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PREVIEW_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const base = `http://127.0.0.1:${port}`;
  const started = Date.now();
  try {
    await waitForHttp(`${base}/__health`, { child, timeoutMs: 15_000 });
  } catch (e) {
    child.kill();
    throw new Error(`the preview stand-in did not start: ${e.message}\n${output}`);
  }
  return {
    base,
    bootMs: Date.now() - started,
    output: () => output,
    async stop() {
      if (child.exitCode !== null) return;
      child.kill();
      await once(child, 'exit');
    },
  };
}

export async function signIn(base, email, password = 'any-password') {
  const res = await fetch(`${base}/cognito/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
    },
    body: JSON.stringify({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: 'preview',
      AuthParameters: { USERNAME: email, PASSWORD: password },
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`sign-in for ${email} failed: ${res.status} ${body.message}`);
  return body.AuthenticationResult.IdToken;
}

// A client bound to one caller; token may be null for guest calls.
export function client(base, token) {
  const call = async (method, route, body) => {
    const res = await fetch(`${base}${route}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, body: json, text };
  };
  return {
    get: (route) => call('GET', route),
    post: (route, body = {}) => call('POST', route, body),
    patch: (route, body = {}) => call('PATCH', route, body),
    del: (route, body) => call('DELETE', route, body),
    // Uploads a file to a presigned URL the stand-in issued, like the apps do with S3.
    async put(url, bytes, contentType) {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: bytes,
      });
      return { status: res.status };
    },
  };
}

// The smallest valid PNG (1x1, transparent), used as a report or evidence photo.
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

// Serves a production build folder the way a static host does: files as they are, and
// index.html for any other path so client-side routes load the app shell.
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};
export async function serveStatic(dir) {
  const root = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(root, `.${pathname}`);
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
      file = path.join(root, 'index.html');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    });
    res.end(readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

// Runs a pnpm command in a project folder and fails with its output if it fails.
export async function runPnpm(cwd, args, env = {}) {
  const child = spawn(['pnpm', ...args].join(' '), {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const [code] = await once(child, 'exit');
  if (code !== 0)
    throw new Error(`pnpm ${args.join(' ')} failed (${code})
${output}`);
  return output;
}

// Settings that point a build at the stand-in, never at a real stack (see start.mjs).
export function previewEnv(api = 'http://127.0.0.1:4010') {
  return {
    VITE_PREVIEW: 'true',
    VITE_API_URL: api,
    VITE_COGNITO_ENDPOINT: `${api}/cognito/`,
    VITE_COGNITO_REGION: 'preview',
    VITE_COGNITO_CLIENT_ID: 'preview',
    EXPO_PUBLIC_PREVIEW: 'true',
    EXPO_PUBLIC_API_URL: api,
    EXPO_PUBLIC_COGNITO_ENDPOINT: `${api}/cognito/`,
    EXPO_PUBLIC_COGNITO_REGION: 'preview',
    EXPO_PUBLIC_COGNITO_CLIENT_ID: 'preview',
    EXPO_PUBLIC_COGNITO_DOMAIN: 'preview',
  };
}
