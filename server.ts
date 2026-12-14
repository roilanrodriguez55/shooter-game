import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { SERVER_PORT } from './shared/constants.ts';
import { createTickLoop } from './shared/tickLoop.ts';
import { RoomManager } from './server/RoomManager.ts';
import { LanDiscoveryService } from './server/LanDiscovery.ts';

function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    const list = nets[name];
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  ips.sort((a, b) => {
    const rank = (ip: string) => {
      if (ip.startsWith('192.168.')) return 0;
      if (ip.startsWith('10.')) return 1;
      if (ip.startsWith('172.')) return 2;
      if (ip.startsWith('169.254.')) return 4;
      return 3;
    };
    return rank(a) - rank(b);
  });
  return ips.length > 0 ? ips : ['127.0.0.1'];
}

async function startServer() {
  const PORT = Number(process.env.PORT || SERVER_PORT);
  const lanIps = getLanIPv4Addresses();
  const lanUrls = lanIps.map((ip) => `http://${ip}:${PORT}`);

  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const manager = new RoomManager(PORT, lanUrls);
  const room = manager.defaultRoom;
  const lanDiscovery = new LanDiscoveryService(PORT, lanIps, room);

  app.use('/api/rooms', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: manager.listPublic() });
  });

  app.post('/api/rooms', express.json(), (req, res) => {
    try {
      res.json({ id: manager.create(req.body ?? {}).getListing().id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Solicitud invalida' });
    }
  });

  app.get('/api/room-info', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(room.getRoomSettings());
  });

  app.get('/api/lan-identity', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const info = room.getDiscoveryInfo();
    const localEntry = lanDiscovery.getLocalServerEntry();
    res.json({
      app: 'sector09-fps',
      serverId: localEntry.id,
      name: info.hostName,
      phase: info.phase,
      playerCount: info.playerCount,
      botCount: info.botCount,
      serverLanUrls: lanUrls,
      port: PORT
    });
  });

  app.get('/api/lan-discover', async (req, res) => {
    const activeSweep = req.query.active === '1';
    const servers = await lanDiscovery.scanLan(activeSweep);
    res.json({ servers });
  });

  wss.on('connection', (ws, req) => {
    const roomId = new URL(req.url ?? '', 'http://x').searchParams.get('room');
    const target = roomId ? manager.get(roomId) : room;
    if (!target || target.isFull()) {
      ws.send(JSON.stringify({ type: 'error', message: target ? 'Sala llena' : 'Sala no encontrada' }));
      ws.close();
      return;
    }
    target.handleConnection(ws);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  setInterval(createTickLoop(() => manager.stepAll()), 4);

  server.listen(PORT, '0.0.0.0', () => {
    lanDiscovery.start();
    console.log('======================================================');
    console.log('  SECTOR 09 LAN TACTICAL FPS - AUTHORITATIVE SERVER');
    console.log('======================================================');
    console.log(`  Localhost:   http://localhost:${PORT}`);
    for (const url of lanUrls) {
      console.log(`  Red LAN:     ${url}`);
    }
    console.log('  Discovery:   UDP :41234 + /api/lan-discover');
    console.log('  WebSocket:   /ws (60 Hz tick / 30 Hz snapshots)');
    console.log('======================================================');
  });
}

startServer().catch((err) => {
  console.error('Failed to start LAN FPS server:', err);
  process.exit(1);
});
