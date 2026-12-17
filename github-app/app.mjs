// The app's routes. server.mjs listens on the platform's port and passes each request here.
import { readFile } from 'node:fs/promises';
import { addItem, listItems } from './lib/db.mjs';
import { principal } from './lib/erh.mjs';

const root = new URL('./public/', import.meta.url);
const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
};

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'cache-control': 'no-store', ...headers });
  response.end(body);
}

export function json(response, status, value) {
  send(response, status, JSON.stringify(value), { 'content-type': 'application/json' });
}

async function body(request, limit = 64 * 1024) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > limit) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function handle(request, response) {
  const url = new URL(request.url ?? '/', 'http://app.invalid');
  const caller = principal(new Headers(request.headers));
  // The platform's readiness check: answer 200 quickly, without the Database or any write.
  if (url.pathname === '/healthz') return send(response, 200, 'ok');
  const asset = assets[url.pathname];
  if (asset !== undefined && request.method === 'GET') {
    const bytes = await readFile(new URL(asset[0], root));
    return send(response, 200, bytes, { 'content-type': asset[1] });
  }
  if (url.pathname === '/api/session' && request.method === 'GET')
    return json(response, 200, { signedIn: caller !== null, caller });
  // An operation for app operators. In an anonymous app the visitor has no principal, so the
  // app answers 401 and the page starts the operator sign-in (public/app.js).
  if (url.pathname === '/api/items') {
    if (caller === null) return json(response, 401, { error: 'sign_in_required' });
    if (request.method === 'GET') {
      const items = await listItems();
      return json(response, 200, { items: items ?? [], database: items !== null });
    }
    if (request.method === 'POST') {
      if (!caller.operator) return json(response, 403, { error: 'operator_required' });
      const title = (await body(request))?.title;
      if (typeof title !== 'string' || title.trim() === '' || title.length > 200)
        return json(response, 400, { error: 'invalid_title' });
      const item = await addItem(title.trim());
      return item === null
        ? json(response, 409, { error: 'database_not_connected' })
        : json(response, 201, { item });
    }
    return json(response, 405, { error: 'method_not_allowed' });
  }
  return json(response, 404, { error: 'not_found' });
}
