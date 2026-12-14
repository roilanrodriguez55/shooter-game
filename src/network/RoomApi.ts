import type { CreateRoomOptions, RoomListing } from '../../shared/types.ts';

export function httpBase(host: string): string {
  if (host.startsWith('http://') || host.startsWith('https://')) {
    return host.replace(/\/+$/, '');
  }
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  return `${protocol}//${host.trim() || window.location.host}`;
}

export async function listRooms(host: string): Promise<RoomListing[]> {
  const res = await fetch(`${httpBase(host)}/api/rooms`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { rooms: RoomListing[] };
  return body.rooms;
}

export async function createRoom(host: string, opts: CreateRoomOptions): Promise<string> {
  const res = await fetch(`${httpBase(host)}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts)
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !body.id) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body.id;
}
