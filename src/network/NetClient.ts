import { stepPlayerPhysics, type PhysicsState } from '../../shared/physics.ts';
import type {
  AmmoPickupEventMessage,
  AmmoPickupState,
  BotConfig,
  ClientToServerMessage,
  EntityState,
  HitEventMessage,
  KillEventMessage,
  PlayerInput,
  RoomSettings,
  ServerToClientMessage,
  ShootEventMessage,
  Vec3,
  WeaponId
} from '../../shared/types.ts';

interface PendingPrediction {
  seq: number;
  input: PlayerInput;
}

interface SnapshotFrame {
  time: number;
  entities: Map<string, EntityState>;
}

export interface NetCallbacks {
  onWelcome: (playerId: string, room: RoomSettings) => void;
  onStateSync: (room: RoomSettings) => void;
  onAmmoPickupEvent: (ev: AmmoPickupEventMessage) => void;
  onShootEvent: (ev: ShootEventMessage) => void;
  onHitEvent: (ev: HitEventMessage) => void;
  onKillEvent: (ev: KillEventMessage) => void;
  onDisconnect: () => void;
  onError: (message: string) => void;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private callbacks: NetCallbacks;
  public playerId: string | null = null;
  public pingMs = 0;

  private pendingInputs: PendingPrediction[] = [];
  private snapshots: SnapshotFrame[] = [];
  private latestEntities = new Map<string, EntityState>();
  private latestAmmoPickups: AmmoPickupState[] = [];
  private pingTimer: number | null = null;

  public localPhysics: PhysicsState = {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    grounded: true,
    crouching: false,
    sprinting: false
  };
  private wasAlive = true;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    hostOrUrl: string,
    playerName: string,
    botConfig: BotConfig,
    opts: { room?: string | null; socket?: WebSocket } = {}
  ): void {
    this.disconnect();

    let wsUrl: string;
    if (hostOrUrl.startsWith('ws://') || hostOrUrl.startsWith('wss://')) {
      wsUrl = hostOrUrl;
    } else if (hostOrUrl.startsWith('http://') || hostOrUrl.startsWith('https://')) {
      wsUrl = hostOrUrl.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws';
    } else {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const cleanHost = hostOrUrl.trim() || window.location.host;
      wsUrl = `${protocol}//${cleanHost}/ws`;
    }
    if (opts.room) wsUrl += `?room=${encodeURIComponent(opts.room)}`;

    const ws = opts.socket ?? new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.send({ type: 'join', name: playerName, botConfig });
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', clientTime: performance.now() });
      }, 2000);
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string) as ServerToClientMessage;
      this.handleMessage(msg);
    };

    ws.onclose = () => {
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.callbacks.onDisconnect();
    };
  }

  public disconnect(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.playerId = null;
    this.pendingInputs = [];
    this.snapshots = [];
    this.latestEntities.clear();
    this.latestAmmoPickups = [];
  }

  public send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public predictAndSendInput(input: PlayerInput): void {
    stepPlayerPhysics(this.localPhysics, input);
    this.pendingInputs.push({ seq: input.seq, input });
    if (this.pendingInputs.length > 90) {
      this.pendingInputs.shift();
    }
    this.send({ type: 'input', input });
  }

  public sendShoot(
    weaponId: WeaponId,
    origin: Vec3,
    dir: Vec3,
    ads: boolean,
    seq: number
  ): void {
    this.send({
      type: 'shoot',
      seq,
      weaponId,
      origin,
      dir,
      ads,
      clientTime: Date.now()
    });
  }

  private handleMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.playerId = msg.playerId;
        this.callbacks.onWelcome(msg.playerId, msg.room);
        break;

      case 'state_sync':
        for (const ent of msg.entities) {
          this.latestEntities.set(ent.id, ent);
          if (ent.id === this.playerId && this.snapshots.length === 0) {
            this.localPhysics.pos = { ...ent.pos };
            this.localPhysics.vel = { ...ent.vel };
            this.localPhysics.grounded = ent.grounded;
            this.localPhysics.crouching = ent.crouching;
            this.localPhysics.sprinting = ent.sprinting;
          }
        }
        if (msg.ammoPickups) {
          this.latestAmmoPickups = msg.ammoPickups;
        }
        this.callbacks.onStateSync(msg.room);
        break;

      case 'snapshot': {
        const map = new Map<string, EntityState>();
        for (const ent of msg.entities) {
          map.set(ent.id, ent);
          this.latestEntities.set(ent.id, ent);
        }
        if (msg.ammoPickups) {
          this.latestAmmoPickups = msg.ammoPickups;
        }
        this.snapshots.push({ time: performance.now(), entities: map });
        if (this.snapshots.length > 20) {
          this.snapshots.shift();
        }

        if (this.playerId) {
          const auth = map.get(this.playerId);
          if (auth) {
            if (auth.alive && !this.wasAlive) {
              this.pendingInputs = [];
            }
            this.wasAlive = auth.alive;

            this.pendingInputs = this.pendingInputs.filter(
              (p) => p.seq > auth.lastProcessedInputSeq
            );

            this.localPhysics.pos = { ...auth.pos };
            this.localPhysics.vel = { ...auth.vel };
            this.localPhysics.grounded = auth.grounded;
            this.localPhysics.crouching = auth.crouching;
            this.localPhysics.sprinting = auth.sprinting;

            for (const p of this.pendingInputs) {
              stepPlayerPhysics(this.localPhysics, p.input);
            }
          }
        }
        break;
      }

      case 'ammo_pickup':
        this.callbacks.onAmmoPickupEvent(msg);
        break;

      case 'shoot':
        this.callbacks.onShootEvent(msg);
        break;

      case 'hit':
        this.callbacks.onHitEvent(msg);
        break;

      case 'kill':
        this.callbacks.onKillEvent(msg);
        break;

      case 'pong':
        this.pingMs = Math.round(performance.now() - msg.clientTime);
        break;

      case 'error':
        this.callbacks.onError(msg.message);
        break;
    }
  }

  public getLocalEntity(): EntityState | undefined {
    return this.playerId ? this.latestEntities.get(this.playerId) : undefined;
  }

  public getAllEntities(): EntityState[] {
    return Array.from(this.latestEntities.values());
  }

  public getAmmoPickups(): AmmoPickupState[] {
    return this.latestAmmoPickups;
  }

  public getInterpolatedRemoteEntities(): EntityState[] {
    if (this.snapshots.length === 0) return [];
    const renderTime = performance.now() - 65;

    let frameA = this.snapshots[0];
    let frameB = this.snapshots[this.snapshots.length - 1];

    for (let i = 0; i < this.snapshots.length - 1; i++) {
      if (this.snapshots[i].time <= renderTime && this.snapshots[i + 1].time >= renderTime) {
        frameA = this.snapshots[i];
        frameB = this.snapshots[i + 1];
        break;
      }
    }

    const span = Math.max(1, frameB.time - frameA.time);
    const alpha = Math.max(0, Math.min(1, (renderTime - frameA.time) / span));

    const result: EntityState[] = [];
    for (const [id, stateB] of frameB.entities.entries()) {
      if (id === this.playerId) continue;
      const stateA = frameA.entities.get(id);
      if (!stateA || !stateA.alive || !stateB.alive) {
        result.push(stateB);
        continue;
      }

      let yawDiff = stateB.yaw - stateA.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      result.push({
        ...stateB,
        pos: {
          x: stateA.pos.x + (stateB.pos.x - stateA.pos.x) * alpha,
          y: stateA.pos.y + (stateB.pos.y - stateA.pos.y) * alpha,
          z: stateA.pos.z + (stateB.pos.z - stateA.pos.z) * alpha
        },
        yaw: stateA.yaw + yawDiff * alpha,
        pitch: stateA.pitch + (stateB.pitch - stateA.pitch) * alpha
      });
    }

    return result;
  }
}
