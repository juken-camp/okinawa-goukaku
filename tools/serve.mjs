// ローカル確認用。ソース管理情報・テストや親フォルダへのアクセスを公開しない。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const { values } = parseArgs({ options: { port: { type: 'string' }, host: { type: 'string' } } });
const port = Number(values.port || process.env.PORT || 3000);
const host = values.host || process.env.HOST || '127.0.0.1';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.woff2': 'font/woff2',
};
const publicPath = /^\/(?:(?:scripts|styles|fonts|assets|data|school-images)\/)?[a-zA-Z0-9._-]+$/;
createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    let path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/') path = '/index.html';
    const type = mime[extname(path)];
    if (!publicPath.test(path) || !type) return res.writeHead(404).end();
    const bytes = await readFile(new URL(path.slice(1), root));
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': bytes.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, host, () => console.log(`http://${host}:${port}/`));
