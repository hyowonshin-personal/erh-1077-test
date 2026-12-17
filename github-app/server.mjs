// ERH managed template: a dependency-free Node.js Hosted App (docs/hosted-apps.md,
// "Managed templates"). Start: ["node", "server.mjs"] from the artifact folder ".".
import { createServer } from 'node:http';
import { handle, json } from './app.mjs';

const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    console.error('request failed:', error instanceof Error ? error.message : error);
    if (response.headersSent) response.destroy();
    else json(response, 500, { error: 'internal' });
  });
});
// ERH sets PORT=8080 and routes to that port; PORT stays overridable for a local test run.
server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
  console.log(`listening on port ${server.address().port}`);
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
