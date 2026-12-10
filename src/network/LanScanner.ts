import type { DiscoveredLanServer } from '../../shared/types.ts';

const CACHED_HOSTS_KEY = 'sector09_lan_hosts_v1';

export function getSavedLanHosts(): string[] {
  try {
    const raw = localStorage.getItem(CACHED_HOSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberLanHost(host: string): void {
  const clean = host.trim();
  if (!clean) return;
  try {
    const prev = getSavedLanHosts().filter((h) => h !== clean);
    localStorage.setItem(CACHED_HOSTS_KEY, JSON.stringify([clean, ...prev].slice(0, 8)));
  } catch {
    // Ignore storage errors
  }
}

async function probeClientHost(
  hostOrOrigin: string
): Promise<DiscoveredLanServer | null> {
  const trimmed = hostOrOrigin.trim();
  if (!trimmed) return null;

  const isCurrent = trimmed === window.location.host;
  const baseUrl =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed.replace(/\/+$/, '')
      : `${isCurrent ? window.location.protocol : 'http:'}//${trimmed}`;

  // Avoid mixed-content errors when the app is served over HTTPS
  if (window.location.protocol === 'https:' && baseUrl.startsWith('http://')) {
    return null;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 700);
  const t0 = performance.now();

  try {
    const res = await fetch(`${baseUrl}/api/lan-identity`, {
      signal: controller.signal
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      app?: string;
      serverId?: string;
      name?: string;
      phase?: 'lobby' | 'playing';
      playerCount?: number;
      botCount?: number;
      serverLanUrls?: string[];
      port?: number;
    };
    if (data.app !== 'sector09-fps') return null;

    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    const cleanHost = trimmed.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const [hostname, portStr] = cleanHost.split(':');

    return {
      id: data.serverId || cleanHost,
      name: data.name || 'Sector 09 Arena',
      host: hostname || cleanHost,
      port: data.port || Number(portStr) || 3000,
      connectHost: cleanHost,
      lanUrls: data.serverLanUrls?.length ? data.serverLanUrls : [baseUrl],
      phase: data.phase || 'lobby',
      playerCount: data.playerCount ?? 0,
      botCount: data.botCount ?? 0,
      latencyMs,
      source: isCurrent ? 'local' : 'http',
      isCurrentServer: isCurrent
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function discoverLanServers(
  activeScan = true
): Promise<DiscoveredLanServer[]> {
  const results = new Map<string, DiscoveredLanServer>();

  // 1. Ask local Node server to run UDP broadcast discovery + private subnet sweep
  try {
    const res = await fetch(`/api/lan-discover?active=${activeScan ? '1' : '0'}`);
    if (res.ok) {
      const payload = (await res.json()) as { servers?: DiscoveredLanServer[] };
      for (const srv of payload.servers ?? []) {
        // Ensure connectHost for the server serving this page matches browser-reachable host if over HTTPS proxy
        const isSelf = srv.isCurrentServer;
        const browserHost = window.location.host;
        const normalized: DiscoveredLanServer =
          isSelf && window.location.protocol === 'https:'
            ? {
                ...srv,
                connectHost: browserHost
              }
            : srv;
        results.set(normalized.connectHost, normalized);
      }
    }
  } catch {
    // Fallback to direct client-side probes below
  }

  // 2. Direct browser probes (current origin + remembered LAN hosts + localhost)
  const candidates = new Set<string>([
    window.location.host,
    ...getSavedLanHosts()
  ]);
  if (window.location.protocol === 'http:') {
    candidates.add('localhost:3000');
    candidates.add('127.0.0.1:3000');
  }

  const directResults = await Promise.all(
    Array.from(candidates).map((c) => probeClientHost(c))
  );

  for (const srv of directResults) {
    if (!srv) continue;
    const existing = Array.from(results.values()).find((r) => r.id === srv.id);
    if (existing) {
      // Update latency & prefer reachable connectHost
      if (srv.isCurrentServer) {
        results.delete(existing.connectHost);
        results.set(srv.connectHost, {
          ...existing,
          ...srv,
          lanUrls: existing.lanUrls.length ? existing.lanUrls : srv.lanUrls
        });
      }
    } else {
      results.set(srv.connectHost, srv);
    }
  }

  return Array.from(results.values()).sort((a, b) => {
    if (a.isCurrentServer && !b.isCurrentServer) return -1;
    if (!a.isCurrentServer && b.isCurrentServer) return 1;
    return (a.latencyMs ?? 999) - (b.latencyMs ?? 999);
  });
}
