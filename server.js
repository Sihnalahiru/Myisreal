import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Do not expose server or project config files over HTTP
const BLOCKED_FILES = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/README.md',
  '/tracker/make_icons.py',
]);
app.use((req, res, next) => {
  if (BLOCKED_FILES.has(req.path)) return res.status(404).end();
  next();
});

// Serve the imported static application and /tracker sub-app
app.use(express.static(__dirname, {
  index: 'index.html',
  extensions: ['html'],
  redirect: true,
  dotfiles: 'ignore',
}));

// Explicit route for root SPA entry
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Explicit route for tracker sub-app
app.get('/tracker/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'tracker', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
