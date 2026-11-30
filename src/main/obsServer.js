// Servidor local para la "Fuente de navegador" de OBS.
// Sirve la página del gato y le envía configuración y eventos por Server-Sent Events.
// Escucha SOLO en 127.0.0.1 (no es accesible desde otros equipos) y sin dependencias.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
};

class ObsServer extends EventEmitter {
  /**
   * @param {string} srcRoot carpeta src/ del proyecto
   * @param {() => object} getConfig devuelve la configuración actual
   */
  constructor(srcRoot, getConfig) {
    super();
    this.srcRoot = srcRoot;
    this.getConfig = getConfig;
    this.server = null;
    this.port = null;
    this.clients = new Set();
    this.error = null;
    this.heartbeat = null;
  }

  status() {
    return { running: !!this.server, port: this.port, clients: this.clients.size, error: this.error };
  }

  url() {
    return this.port ? `http://127.0.0.1:${this.port}/obs/` : null;
  }

  async start(port) {
    if (this.server && this.port === port) return this.status();
    await this.stop();
    this.error = null;
    const server = http.createServer((req, res) => this.handle(req, res));
    await new Promise((resolve) => {
      server.once('error', (err) => {
        this.error =
          err.code === 'EADDRINUSE'
            ? `El puerto ${port} ya está en uso. Elige otro en Configuración → OBS.`
            : `No se pudo iniciar el servidor OBS: ${err.message}`;
        console.error('[sunnycast]', this.error);
        resolve();
      });
      server.listen(port, '127.0.0.1', () => {
        this.server = server;
        this.port = port;
        resolve();
      });
    });
    if (this.server) {
      this.heartbeat = setInterval(() => this.write(': ping\n\n'), 15000);
    }
    this.emit('status', this.status());
    return this.status();
  }

  async stop() {
    clearInterval(this.heartbeat);
    for (const res of this.clients) res.end();
    this.clients.clear();
    if (this.server) {
      const s = this.server;
      this.server = null;
      this.port = null;
      // Las fuentes de OBS mantienen sus conexiones abiertas (y se reconectan): hay que
      // cerrarlas nosotros, o server.close() esperaría para siempre.
      await new Promise((r) => {
        const done = setTimeout(r, 1500); // red de seguridad
        s.close(() => {
          clearTimeout(done);
          r();
        });
        s.closeAllConnections?.();
      });
    }
    this.emit('status', this.status());
  }

  /** Envía un evento a todas las páginas de OBS conectadas. */
  send(type, data) {
    if (!this.clients.size) return;
    this.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  write(chunk) {
    for (const res of this.clients) {
      try {
        res.write(chunk);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  handle(req, res) {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405).end();
      return;
    }
    if (pathname === '/' || pathname === '/obs') {
      res.writeHead(302, { Location: '/obs/' }).end();
      return;
    }
    if (pathname === '/events') return this.openStream(req, res);
    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': MIME['.json'] }).end(JSON.stringify(this.status()));
      return;
    }
    if (pathname === '/obs/') pathname = '/obs/index.html';
    // Sólo se sirven estas dos carpetas; nada más del disco.
    if (!pathname.startsWith('/obs/') && !pathname.startsWith('/shared/')) {
      res.writeHead(404).end('No encontrado');
      return;
    }
    const file = path.resolve(this.srcRoot, `.${pathname}`);
    if (!file.startsWith(path.resolve(this.srcRoot) + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404).end('No encontrado');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(buf);
    });
  }

  openStream(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    });
    res.write('retry: 2000\n\n');
    res.write(`event: config\ndata: ${JSON.stringify(this.getConfig())}\n\n`);
    this.clients.add(res);
    this.emit('status', this.status());
    req.on('close', () => {
      this.clients.delete(res);
      this.emit('status', this.status());
    });
  }
}

module.exports = { ObsServer };
