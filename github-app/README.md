# ERH app (Node.js template)

## Development notes

Keep this section first and short: the first 1.5 KB of this README reach every development
Run of this app. Say what the app is for and for whom, the conventions and decisions a change
must keep, and where longer notes live, and update it when one of them changes.

## How this template works

ERH wrote this folder from its managed Node.js template. It runs as is, with no build and no
dependencies: `erh-app.json` starts `node server.mjs` in this folder, which answers on port
8080 and returns 200 for `GET /healthz`.

- `server.mjs` listens; `app.mjs` holds the routes; `public/` is the page.
- `lib/erh.mjs` reads the signed-in caller from the gateway's `x-erh-principal-*` headers,
  builds `__Host-` cookies, and calls the Workspace, Knowledge, AI and API app connections
  through `ERH_SERVICES_URL`.
- `public/app.js` sends requests to this app only; on a `401` it navigates to
  `/_erh/sign-in/start` to sign in again, and on a `403` whose error code is
  `visitor_terms_required` to the refusal's `acceptanceUrl`, where the visitor accepts the
  visitor Terms.
- `db/migrations/` holds the table definitions ERH applies to the App Database.
  `lib/db.mjs` uses the Database connection named `app` (`ERH_DB_APP_URL`) once you add the
  `pg` package with its `package-lock.json` (see "Add a package without a terminal") and add
  `"build": ["npm", "ci", "--omit=dev", "--ignore-scripts"]` to `erh-app.json`.

Start a Development preview to try a change. If it fails, the preview diagnostics name the
stage (definition, build, start or health) and show the end of the output.

## Add a package without a terminal

An npm package needs three things in this folder: `package.json` listing it, its
`package-lock.json`, and the build step `"build": ["npm", "ci", "--omit=dev", "--ignore-scripts"]`
in `erh-app.json`, which installs it. The Console has no terminal to produce the lockfile, so
produce the two files in one of these ways, add the build step if it is missing, and press
**Apply changes** so the preview builds with the package:

- **The Agent**, where it has a shell: the Project's Agent execution is Limited, which a
  `multi` deployment never offers. In a Thread that writes Main, ask: "Add the pg package to
  this app: run `npm install pg --package-lock-only` in its folder and add the npm ci build
  step to erh-app.json." `--package-lock-only` writes the two files without `node_modules`.
- **An upload.** On your own machine, run `npm install pg --package-lock-only` in a copy of
  this folder (**Download .zip** in its menu in Files). An upload never replaces a file, so
  first delete this folder's `package.json` in Files, then upload `package.json` and
  `package-lock.json` into this folder.
- **A GitHub-linked Project.** Commit both files to the Project branch; Main takes them at
  its next update.

The Agent and the build reach `registry.npmjs.org` only while the Project's outbound
communication is Restrict or Open, not Deny, and its rules admit that host, as a new Project's
"Official package registries" rules do.

## Run it locally

Get a copy of this folder with **Download .zip** in its menu in Files. With Node.js 24, as
ERH runs it, start the app on a port of its own (ERH uses 8080):

```sh
PORT=3000 node server.mjs
```

Sign-in exists only behind ERH's gateway, which sends the app the signed-in caller in the
`x-erh-principal-*` headers. Opened in a browser, the page therefore reads "Not signed in", its
**Sign in** goes to `/_erh/sign-in/start`, which here answers with this app's own `404`, and
`/api/items` answers `401`. Send the headers yourself to act as a signed-in operator:

```sh
curl -i http://localhost:3000/api/items \
  -H 'x-erh-principal-kind: user' -H 'x-erh-principal-id: local-dev' \
  -H 'x-erh-principal-name: Local%20developer' -H 'x-erh-principal-role: operator'
```

It answers `200` with `{"items":[],"database":false}`: with no `ERH_DB_APP_URL` there is no
Database, so adding an item answers `409`. The connections through `ERH_SERVICES_URL` work only
inside ERH.
