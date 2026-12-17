// Helpers for the ERH Hosted App platform contract (docs/hosted-apps.md, "Developer contract").
// They read only what the platform gives the app: the gateway's principal headers, the
// connection environment variables and the task's loopback services URL.

const RESERVED_COOKIE_PREFIX = '__Host-erh-';

function decoded(value) {
  if (value === null) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** The verified caller the gateway supplies, or null for an anonymous request. */
export function principal(headers) {
  const kind = headers.get('x-erh-principal-kind');
  const id = decoded(headers.get('x-erh-principal-id'));
  if (kind === null || id === null) return null;
  return {
    kind, // 'user', 'api-key' or 'app'
    id, // the same value for the same person in every app of the Tenant
    displayName: decoded(headers.get('x-erh-principal-name')),
    operator: headers.get('x-erh-principal-role') === 'operator',
    callerApp: headers.get('x-erh-caller-app'), // set only for an approved app-to-app call
  };
}

/**
 * A `Set-Cookie` value the gateway lets through: a `__Host-` name outside `__Host-erh-`,
 * `Secure`, exactly one `Path=/` and no `Domain`. The gateway drops any other cookie silently.
 */
export function appCookie(name, value, { maxAgeSeconds = 86_400 } = {}) {
  if (!name.startsWith('__Host-') || name.startsWith(RESERVED_COOKIE_PREFIX))
    throw new Error(
      `Cookie ${name} must start with __Host- and not with ${RESERVED_COOKIE_PREFIX}`,
    );
  if (!/^[A-Za-z0-9._~-]*$/u.test(value)) throw new Error('Encode the cookie value first');
  return `${name}=${value}; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/** One cookie value from a `Cookie` header, or null. */
export function readCookie(headers, name) {
  for (const part of (headers.get('cookie') ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

/** The connection string of the App Database connection `name`, or null when none is set. */
export function databaseUrl(name, env = process.env) {
  return env[`ERH_DB_${name.toUpperCase()}_URL`] ?? null;
}

/** The current value of the external secret connection `name`, or null. Never log it. */
export function secret(name, env = process.env) {
  return env[`ERH_SECRET_${name.toUpperCase()}`] ?? null;
}

/**
 * The platform services, reached through the task's loopback relay at `ERH_SERVICES_URL`.
 * The variable is absent when the deployment offers no service connections (a local Fleet).
 */
export function services({ env = process.env, fetchService = fetch } = {}) {
  const base = env.ERH_SERVICES_URL;
  function url(path) {
    if (!base) throw new Error('ERH_SERVICES_URL is not set: this deployment offers no services');
    return new URL(path, base);
  }
  function post(path, body) {
    return fetchService(url(path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(40_000),
    });
  }
  async function json(response) {
    return { status: response.status, value: await response.json().catch(() => null) };
  }
  return {
    available: Boolean(base),
    /**
     * `{state:'succeeded', hash, bytes(base64)}` or `{state:'refused', reason, retryable,
     * retryAfterSeconds?}`. On a cold Project a call can take up to 30 s while an I/O executor
     * starts: show it as preparing, and repeat a retryable refusal after `retryAfterSeconds`.
     */
    readFile: async (name, path) =>
      json(await post(`/v1/workspace/${name}/files`, { operation: 'read', path })),
    /** Creates (expectedHash null) or updates (last hash) a file; retry with the same key. */
    writeFile: async (name, { path, text, expectedHash, idempotencyKey }) =>
      json(
        await post(`/v1/workspace/${name}/files`, {
          operation: 'put',
          path,
          text,
          expectedHash,
          idempotencyKey,
        }),
      ),
    /** `{snapshotId, items:[{uri, title, snippet, contentHash, ...}], truncated}`. */
    search: async (name, query) => json(await post(`/v1/knowledge/${name}/search`, { query })),
    /**
     * Generates with the AI connection `name`: its default model answers unless
     * `modelProfileId` names another model it allows. `requestId` is a new lowercase UUID per
     * request (a reused one is refused with 409). With `stream: true` the Response is an SSE
     * stream of `delta`, `done` and `error` events.
     */
    generate: (name, { modelProfileId, input, maxOutputTokens, stream = true }) =>
      post(`/v1/ai/${name}/generate`, {
        requestId: crypto.randomUUID(),
        modelProfileId,
        input,
        maxOutputTokens,
        stream,
      }),
    /** Calls the approved API app connection `name` at `path` (for example `/items`). */
    callApi: (name, path, init = {}) =>
      fetchService(url(`/${name}${path}`), { redirect: 'error', ...init }),
  };
}
