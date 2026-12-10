import dgram from 'node:dgram';
import os from 'node:os';
import type { DiscoveredLanServer, MatchPhase } from '../shared/types.ts';
import type { GameRoom } from './GameRoom.ts';

const DISCOVERY_UDP_PORT = 41234;
const MAGIC_APP = 'sector09-fps';
const DISCOVER_MAGIC = 'SECTOR09_DISCOVER';
const BEACON_TTL_MS = 6500;

interface LanInterfaceInfo {
  address: string;
  netmask: string;
  broadcast: string;
  isPrivate: boolean;
}

interface UdpBeaconPayload {
  app: string;
  kind: 'beacon' | 'response';
  serverId: string;
  name: string;
  port: number;
  lanIps: string[];
  phase: MatchPhase;
  playerCount: number;
  botCount: number;
  timestamp: number;
}

interface CachedPeer {
  server: DiscoveredLanServer;
  lastSeenAt: number;
}

function ipToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0;
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255
  ].join('.');
}

function isPrivateIPv4(ip: string): boolean {
  if (ip.startsWith('192.168.') || ip.startsWith('10.')) return true;
  if (ip.startsWith('172.')) {
    const second = Number(ip.split('.')[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function getLanInterfaces(): LanInterfaceInfo[] {
  const nets = os.networkInterfaces();
  const result: LanInterfaceInfo[] = [];
  for (const name of Object.keys(nets)) {
    const list = nets[name];
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        const ipInt = ipToInt(net.address);
        const maskInt = ipToInt(net.netmask || '255.255.255.0');
        const broadcastInt = (ipInt | (~maskInt >>> 0)) >>> 0;
        result.push({
          address: net.address,
          netmask: net.netmask || '255.255.255.0',
          broadcast: intToIp(broadcastInt),
          isPrivate: isPrivateIPv4(net.address)
        });
      }
    }
  }
  return result;
}

export class LanDiscoveryService {
  private serverId: string;
  private port: number;
  private room: GameRoom;
  private lanIps: string[];
  private socket: dgram.Socket | null = null;
  private beaconTimer: NodeJS.Timeout | null = null;
  private peers = new Map<string, CachedPeer>();
  private httpDiscoveredPeers = new Map<string, CachedPeer>();
  private activeScanPromise: Promise<void> | null = null;

  constructor(port: number, lanIps: string[], room: GameRoom) {
    this.port = port;
    this.lanIps = lanIps;
    this.room = room;
    this.serverId = `${os.hostname()}-${port}-${Math.random().toString(36).slice(2, 7)}`;
  }

  public start(): void {
    try {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      this.socket = sock;

      sock.on('error', () => {
        // Non-fatal in restricted/container environments where UDP broadcast is disallowed
      });

      sock.on('message', (msg, rinfo) => {
        const text = msg.toString('utf8').trim();
        if (text === DISCOVER_MAGIC) {
          this.sendBeacon('response', rinfo.address, rinfo.port);
          return;
        }
        try {
          const payload = JSON.parse(text) as UdpBeaconPayload;
          if (payload.app !== MAGIC_APP || payload.serverId === this.serverId) return;

          const host = rinfo.address || payload.lanIps?.[0] || '127.0.0.1';
          const port = payload.port || this.port;
          const connectHost = `${host}:${port}`;
          const lanUrls =
            payload.lanIps?.length > 0
              ? payload.lanIps.map((ip) => `http://${ip}:${port}`)
              : [`http://${connectHost}`];

          this.peers.set(payload.serverId, {
            lastSeenAt: Date.now(),
            server: {
              id: payload.serverId,
              name: payload.name || `Sector 09 (${host})`,
              host,
              port,
              connectHost,
              lanUrls,
              phase: payload.phase,
              playerCount: payload.playerCount,
              botCount: payload.botCount,
              latencyMs: null,
              source: 'udp',
              isCurrentServer: false
            }
          });
        } catch {
          // Ignore unrelated UDP datagrams
        }
      });

      sock.bind(DISCOVERY_UDP_PORT, '0.0.0.0', () => {
        try {
          sock.setBroadcast(true);
        } catch {
          // Ignore if broadcast socket option fails
        }
        this.broadcastBeacon();
      });

      this.beaconTimer = setInterval(() => {
        this.broadcastBeacon();
        this.pruneExpired();
      }, 2000);
    } catch {
      // Gracefully continue with HTTP discovery if UDP socket creation fails
    }
  }

  public stop(): void {
    if (this.beaconTimer) {
      clearInterval(this.beaconTimer);
      this.beaconTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore close errors
      }
      this.socket = null;
    }
  }

  private getBroadcastTargets(): string[] {
    const targets = new Set<string>(['255.255.255.255']);
    for (const iface of getLanInterfaces()) {
      targets.add(iface.broadcast);
    }
    return Array.from(targets);
  }

  private buildBeaconPayload(kind: 'beacon' | 'response'): Buffer {
    const info = this.room.getDiscoveryInfo();
    const payload: UdpBeaconPayload = {
      app: MAGIC_APP,
      kind,
      serverId: this.serverId,
      name: info.hostName,
      port: this.port,
      lanIps: this.lanIps,
      phase: info.phase,
      playerCount: info.playerCount,
      botCount: info.botCount,
      timestamp: Date.now()
    };
    return Buffer.from(JSON.stringify(payload));
  }

  private sendBeacon(kind: 'beacon' | 'response', targetIp: string, targetPort: number): void {
    if (!this.socket) return;
    const buf = this.buildBeaconPayload(kind);
    try {
      this.socket.send(buf, 0, buf.length, targetPort, targetIp);
    } catch {
      // Ignore transient network errors
    }
  }

  private broadcastBeacon(): void {
    for (const target of this.getBroadcastTargets()) {
      this.sendBeacon('beacon', target, DISCOVERY_UDP_PORT);
    }
  }

  public sendDiscoveryProbe(): void {
    if (!this.socket) return;
    const buf = Buffer.from(DISCOVER_MAGIC);
    for (const target of this.getBroadcastTargets()) {
      try {
        this.socket.send(buf, 0, buf.length, DISCOVERY_UDP_PORT, target);
      } catch {
        // Ignore transient network errors
      }
    }
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, peer] of this.peers.entries()) {
      if (now - peer.lastSeenAt > BEACON_TTL_MS) {
        this.peers.delete(id);
      }
    }
    for (const [id, peer] of this.httpDiscoveredPeers.entries()) {
      if (now - peer.lastSeenAt > 15000) {
        this.httpDiscoveredPeers.delete(id);
      }
    }
  }

  public getLocalServerEntry(): DiscoveredLanServer {
    const info = this.room.getDiscoveryInfo();
    const primaryIp = this.lanIps[0] ?? '127.0.0.1';
    const settings = this.room.getRoomSettings();
    return {
      id: this.serverId,
      name: info.hostName,
      host: primaryIp,
      port: this.port,
      connectHost: `${primaryIp}:${this.port}`,
      lanUrls: settings.serverLanUrls,
      phase: info.phase,
      playerCount: info.playerCount,
      botCount: info.botCount,
      latencyMs: 1,
      source: 'local',
      isCurrentServer: true
    };
  }

  public async scanLan(activeHttpSweep: boolean): Promise<DiscoveredLanServer[]> {
    this.sendDiscoveryProbe();
    this.broadcastBeacon();

    if (activeHttpSweep) {
      await this.runSubnetHttpSweep();
    } else {
      await new Promise((r) => setTimeout(r, 120));
    }

    this.pruneExpired();

    const merged = new Map<string, DiscoveredLanServer>();
    const local = this.getLocalServerEntry();
    merged.set(local.connectHost, local);

    for (const peer of this.peers.values()) {
      if (!merged.has(peer.server.connectHost)) {
        merged.set(peer.server.connectHost, peer.server);
      }
    }
    for (const peer of this.httpDiscoveredPeers.values()) {
      if (!merged.has(peer.server.connectHost)) {
        merged.set(peer.server.connectHost, peer.server);
      }
    }

    return Array.from(merged.values());
  }

  private async runSubnetHttpSweep(): Promise<void> {
    if (this.activeScanPromise) {
      return this.activeScanPromise;
    }

    this.activeScanPromise = (async () => {
      const interfaces = getLanInterfaces().filter((i) => i.isPrivate);
      const localIpSet = new Set(this.lanIps);
      const candidateHosts: Array<{ ip: string; port: number }> = [];

      // Probe common adjacent ports on localhost/own IP (e.g., multiple instances)
      const probePorts = Array.from(new Set([this.port, 3000, 3001]));

      for (const iface of interfaces) {
        const parts = iface.address.split('.');
        if (parts.length !== 4) continue;
        const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
        for (let lastOctet = 1; lastOctet <= 254; lastOctet++) {
          const ip = `${prefix}.${lastOctet}`;
          if (localIpSet.has(ip)) continue;
          candidateHosts.push({ ip, port: this.port });
        }
      }

      for (const p of probePorts) {
        if (p !== this.port) {
          candidateHosts.push({ ip: '127.0.0.1', port: p });
        }
      }

      if (candidateHosts.length === 0) return;

      const BATCH_SIZE = 48;
      for (let i = 0; i < candidateHosts.length; i += BATCH_SIZE) {
        const batch = candidateHosts.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map((c) => this.probeSingleHttpHost(c.ip, c.port)));
      }
    })();

    try {
      await this.activeScanPromise;
    } finally {
      this.activeScanPromise = null;
    }
  }

  private async probeSingleHttpHost(ip: string, port: number): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 320);
    const start = performance.now();

    try {
      const res = await fetch(`http://${ip}:${port}/api/lan-identity`, {
        signal: controller.signal
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        app?: string;
        serverId?: string;
        name?: string;
        phase?: MatchPhase;
        playerCount?: number;
        botCount?: number;
        serverLanUrls?: string[];
        port?: number;
      };
      if (data.app !== MAGIC_APP || data.serverId === this.serverId) return;

      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const connectHost = `${ip}:${data.port || port}`;
      this.httpDiscoveredPeers.set(connectHost, {
        lastSeenAt: Date.now(),
        server: {
          id: data.serverId || connectHost,
          name: data.name || `Sector 09 (${ip})`,
          host: ip,
          port: data.port || port,
          connectHost,
          lanUrls: data.serverLanUrls?.length ? data.serverLanUrls : [`http://${connectHost}`],
          phase: data.phase || 'lobby',
          playerCount: data.playerCount ?? 0,
          botCount: data.botCount ?? 0,
          latencyMs,
          source: 'http',
          isCurrentServer: false
        }
      });
    } catch {
      // Host not listening or timed out
    } finally {
      clearTimeout(timer);
    }
  }
}
