import { GameRoom } from './GameRoom.ts';
import { clamp } from '../shared/physics.ts';
import type { CreateRoomOptions, RoomListing } from '../shared/types.ts';

const MAX_ROOMS = 20;
const EMPTY_TTL_MS = 30_000;
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  public readonly defaultRoom: GameRoom;
  private rooms = new Map<string, GameRoom>();
  private emptySince = new Map<string, number>();

  constructor(private port: number, private lanUrls: string[]) {
    this.defaultRoom = new GameRoom(port, lanUrls);
    this.rooms.set('lan', this.defaultRoom);
  }

  public create(opts: CreateRoomOptions): GameRoom {
    if (this.rooms.size - 1 >= MAX_ROOMS) throw new Error('Limite de salas');
    let id = '';
    do {
      id = Array.from({ length: 5 }, () => ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]).join('');
    } while (this.rooms.has(id));
    const room = new GameRoom(this.port, this.lanUrls, {
      id,
      name: String(opts.name ?? '').trim().slice(0, 24) || 'Sala',
      visibility: opts.visibility === 'private' ? 'private' : 'public',
      maxPlayers: clamp(Math.round(Number(opts.maxPlayers) || 12), 1, 12),
      botConfig: opts.botConfig
    });
    this.rooms.set(id, room);
    this.emptySince.set(id, Date.now());
    return room;
  }

  public get(id: string): GameRoom | undefined {
    return this.rooms.get(id);
  }

  public listPublic(): RoomListing[] {
    return Array.from(this.rooms.values())
      .map((r) => r.getListing())
      .filter((l) => l.visibility === 'public');
  }

  public stepAll(): void {
    const now = Date.now();
    for (const [id, room] of this.rooms) {
      room.step();
      if (room === this.defaultRoom) continue;
      if (room.getHumanCount() > 0) {
        this.emptySince.set(id, now);
      } else if (now - (this.emptySince.get(id) ?? now) > EMPTY_TTL_MS) {
        this.rooms.delete(id);
        this.emptySince.delete(id);
      }
    }
  }
}
