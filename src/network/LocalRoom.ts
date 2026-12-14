import { GameRoom, type RoomSocket } from '../../server/GameRoom.ts';
import { createTickLoop } from '../../shared/tickLoop.ts';

// In-browser practice room: NetClient talks to a GameRoom through this fake socket.
export function createLocalSocket(): WebSocket {
  let inbox: ((raw: { toString(): string }) => void) | null = null;
  let onServerClose: (() => void) | null = null;

  const client = {
    readyState: 1,
    onopen: null as (() => void) | null,
    onmessage: null as ((ev: { data: string }) => void) | null,
    onclose: null as (() => void) | null,
    send(data: string) {
      if (client.readyState === 1) inbox?.({ toString: () => data });
    },
    close() {
      if (client.readyState === 3) return;
      client.readyState = 3;
      clearInterval(timer);
      onServerClose?.();
      client.onclose?.();
    }
  };

  const serverSide = {
    readyState: 1,
    send(data: string) {
      client.onmessage?.({ data });
    },
    on(ev: 'message' | 'close', cb: ((raw: { toString(): string }) => void) | (() => void)) {
      if (ev === 'message') inbox = cb as (raw: { toString(): string }) => void;
      else onServerClose = cb as () => void;
    }
  } as RoomSocket;

  const room = new GameRoom(0, [], {
    id: 'local',
    name: 'Practica local',
    visibility: 'private',
    maxPlayers: 1
  });
  room.handleConnection(serverSide);

  const tick = createTickLoop(() => room.step());
  const timer = setInterval(tick, 4);

  setTimeout(() => client.onopen?.(), 0);

  return client as unknown as WebSocket;
}
