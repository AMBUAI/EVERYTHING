import express from 'express';
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import {fileURLToPath} from 'node:url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

async function validatePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Local or internal hostnames are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Private IP addresses are not permitted.');
    }
    return parsed;
  }
  const records = await dns.lookup(hostname, {all: true});
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Target resolves to a private or unreachable network address.');
  }
  return parsed;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '256kb'}));

  app.get('/api/net/ip', (req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.socket.remoteAddress || 'Unavailable';
    res.json({
      ip,
      userAgent: req.headers['user-agent'] || '',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/net/speedtest', (req, res) => {
    const rawBytes = Number(req.query.bytes);
    const defaultBytes = 1048576; // 1 MiB
    const size = Number.isFinite(rawBytes)
      ? Math.min(5242880, Math.max(16384, Math.floor(rawBytes)))
      : defaultBytes;
    const payload = Buffer.allocUnsafe(size);
    payload.fill(0x5a);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(size));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).send(payload);
  });

  app.post('/api/net/upload', express.raw({type: '*/*', limit: '5mb'}), (req, res) => {
    const body = req.body;
    const receivedBytes = Buffer.isBuffer(body) ? body.byteLength : 0;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      receivedBytes,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.post('/api/net/inspect', async (req, res) => {
    try {
      const {url, mode = 'headers'} = req.body ?? {};
      if (typeof url !== 'string' || url.length > 2048) {
        res.status(400).json({error: 'Please enter a valid URL.'});
        return;
      }
      const target = await validatePublicUrl(url.trim());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const hops: Array<{url: string; status: number; location?: string}> = [];
      let currentUrl = target.toString();
      let finalRes: Response | null = null;
      const started = performance.now();

      for (let i = 0; i < 6; i++) {
        await validatePublicUrl(currentUrl);
        const r = await fetch(currentUrl, {
          method: mode === 'body' ? 'GET' : 'HEAD',
          redirect: 'manual',
          signal: controller.signal,
          headers: {'User-Agent': 'EVERYTHING-Inspector/1.0'},
        });
        const loc = r.headers.get('location') || undefined;
        hops.push({url: currentUrl, status: r.status, location: loc});
        if (r.status >= 300 && r.status < 400 && loc) {
          currentUrl = new URL(loc, currentUrl).toString();
          continue;
        }
        finalRes = r;
        break;
      }

      if (!finalRes) {
        clearTimeout(timer);
        res.status(422).json({error: 'Too many redirects (exceeded 6 hops).', hops});
        return;
      }

      let bodyPreview = '';
      if (mode === 'body') {
        const text = await finalRes.text();
        bodyPreview = text.slice(0, 128000);
      }

      clearTimeout(timer);
      const elapsedMs = Math.round(performance.now() - started);
      const headers: Record<string, string> = {};
      finalRes.headers.forEach((v, k) => {
        headers[k] = v;
      });

      res.json({
        finalUrl: currentUrl,
        status: finalRes.status,
        statusText: finalRes.statusText,
        elapsedMs,
        hops,
        headers,
        bodyPreview,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed.';
      res.status(400).json({error: msg});
    }
  });

  app.post('/api/net/tls', async (req, res) => {
    try {
      const {host, port = 443} = req.body ?? {};
      if (typeof host !== 'string' || !host.trim()) {
        res.status(400).json({error: 'Please enter a valid hostname.'});
        return;
      }
      const cleanHost = host
        .trim()
        .replace(/^https?:\/\//i, '')
        .split('/')[0]
        .split(':')[0];
      await validatePublicUrl(`https://${cleanHost}`);
      const numericPort = Number(port) || 443;
      if (numericPort < 1 || numericPort > 65535) {
        res.status(400).json({error: 'Port must be between 1 and 65535.'});
        return;
      }

      const certInfo = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const socket = tls.connect(
          {host: cleanHost, port: numericPort, servername: cleanHost, rejectUnauthorized: false},
          () => {
            const cert = socket.getPeerCertificate(false);
            const authorized = socket.authorized;
            const authError = socket.authorizationError;
            const protocol = socket.getProtocol();
            const cipher = socket.getCipher();
            socket.end();
            resolve({
              host: cleanHost,
              port: numericPort,
              authorized,
              authorizationError: authError ? String(authError) : null,
              protocol,
              cipher: cipher?.name || null,
              subject: cert.subject || null,
              issuer: cert.issuer || null,
              validFrom: cert.valid_from || null,
              validTo: cert.valid_to || null,
              fingerprint256: cert.fingerprint256 || null,
              serialNumber: cert.serialNumber || null,
              subjectAltName: cert.subjectaltname || null,
            });
          }
        );
        socket.setTimeout(7000, () => {
          socket.destroy();
          reject(new Error('TLS handshake timed out.'));
        });
        socket.on('error', (e) => reject(e));
      });

      res.json(certInfo);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TLS inspection failed.';
      res.status(400).json({error: msg});
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? {hmr: false, ws: false} : {ws: {server: httpServer}}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled */'
          );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`EVERYTHING server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
