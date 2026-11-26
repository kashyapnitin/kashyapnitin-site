#!/usr/bin/env node
// Tiny local server for dist/ — npm run dev, then open http://localhost:4321
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/content.mjs';

const dist = path.join(ROOT, 'dist');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.xml': 'application/xml', '.pdf': 'application/pdf', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT || 4321);
http.createServer((req, res) => {
  let p = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(dist)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404, { 'content-type': 'text/html' }).end(fs.readFileSync(path.join(dist, '404.html'))); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }).end(fs.readFileSync(p));
}).listen(port, () => console.log(`Serving dist/ at http://localhost:${port}`));
