import {
  PHYSICS,
  SNAPSHOT_INTERVAL_TICKS,
  TICK_DT,
  TICK_RATE,
  WEAPONS
} from '../shared/constants.ts';
import { AMMO_PICKUP_LOCATIONS, SPAWN_POINTS } from '../shared/mapData.ts';
import {
  clamp,
  getEyePosition,
  normalizeVec3,
  raycastEntities,
  raycastMap,
  stepPlayerPhysics,
  vec3Dist
} from '../shared/physics.ts';
import type {
  AmmoPickupState,
  BotConfig,
  ClientToServerMessage,
  EntityState,
  HitZone,
  MatchPhase,
  PlayerInput,
  RoomListing,
  RoomSettings,
  RoomVisibility,
  ServerToClientMessage,
  Vec3,
  WeaponId
} from '../shared/types.ts';
import { BotBrain } from './BotAI.ts';

// Structural subset of ws.WebSocket so the room also runs in the browser.
export interface RoomSocket {
  readyState: number;
  send(data: string): void;
  on(ev: 'message', cb: (raw: { toString(): string }) => void): void;
  on(ev: 'close', cb: () => void): void;
}

interface ServerEntity {
  state: EntityState;
  ws: RoomSocket | null;
  brain: BotBrain | null;
  pendingInputs: PlayerInput[];
  fireCooldown: number;
  reloadTimer: number;
  spawnProtection: number;
  recoilAccum: number;
  timeSinceDamage: number;
  recentAttackers: Map<string, number>;
}

export class GameRoom {
  private entities = new Map<string, ServerEntity>();
  private phase: MatchPhase = 'lobby';
  private hostId: string | null = null;
  private botConfig: BotConfig = { count: 4, difficulty: 'normal' };
  private tickCount = 0;
  private nextClientId = 1;
  private nextBotId = 1;
  private serverLanUrls: string[] = [];
  private port: number;
  private ammoPickups: AmmoPickupState[] = [];

  private id: string;
  private name: string;
  private visibility: RoomVisibility;
  private maxPlayers: number;
  // Rooms created with an explicit botConfig keep it; a joiner must not override it.
  private configLocked: boolean;

  constructor(
    port: number,
    serverLanUrls: string[],
    opts: {
      id?: string;
      name?: string;
      visibility?: RoomVisibility;
      maxPlayers?: number;
      botConfig?: BotConfig;
    } = {}
  ) {
    this.id = opts.id ?? 'lan';
    this.name = opts.name ?? 'Sector 09 Arena';
    this.visibility = opts.visibility ?? 'public';
    this.maxPlayers = opts.maxPlayers ?? 12;
    if (opts.botConfig) this.applyBotConfig(opts.botConfig);
    this.configLocked = !!opts.botConfig;
    this.port = port;
    this.serverLanUrls = serverLanUrls;
    this.ammoPickups = AMMO_PICKUP_LOCATIONS.map((loc) => ({
      id: loc.id,
      pos: { ...loc.pos },
      available: true,
      respawnTimer: 0
    }));
    this.syncBotPopulation();
  }

  public getRoomSettings(): RoomSettings {
    return {
      roomId: this.id,
      roomName: this.name,
      visibility: this.visibility,
      maxPlayers: this.maxPlayers,
      phase: this.phase,
      hostId: this.hostId,
      botConfig: { ...this.botConfig },
      serverLanUrls: this.serverLanUrls,
      port: this.port
    };
  }

  public getHumanCount(): number {
    let n = 0;
    for (const e of this.entities.values()) if (!e.state.isBot) n += 1;
    return n;
  }

  public isFull(): boolean {
    return this.getHumanCount() >= this.maxPlayers;
  }

  public getListing(): RoomListing {
    const humans = this.getHumanCount();
    return {
      id: this.id,
      name: this.name,
      visibility: this.visibility,
      playerCount: humans,
      maxPlayers: this.maxPlayers,
      botCount: this.entities.size - humans,
      phase: this.phase
    };
  }

  private applyBotConfig(c: BotConfig): void {
    const fill = !!c.fill;
    const count = Math.round(Number(c.count)) || 0;
    this.botConfig = {
      count: fill ? clamp(count, 2, Math.max(2, this.maxPlayers)) : clamp(count, 0, 10),
      difficulty: c.difficulty === 'easy' || c.difficulty === 'hard' ? c.difficulty : 'normal',
      fill
    };
  }

  public getDiscoveryInfo(): {
    phase: MatchPhase;
    playerCount: number;
    botCount: number;
    hostName: string;
  } {
    let playerCount = 0;
    let botCount = 0;
    let hostName = 'Sector 09 Arena';
    for (const ent of this.entities.values()) {
      if (ent.state.isBot) {
        botCount += 1;
      } else {
        playerCount += 1;
        if (ent.state.id === this.hostId) {
          hostName = `Sala de ${ent.state.name}`;
        }
      }
    }
    return {
      phase: this.phase,
      playerCount,
      botCount,
      hostName
    };
  }

  public handleConnection(ws: RoomSocket): string {
    const id = `p_${this.nextClientId++}`;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as ClientToServerMessage;
        this.onClientMessage(id, ws, msg);
      } catch {
        this.send(ws, { type: 'error', message: 'Mensaje JSON inválido' });
      }
    });

    ws.on('close', () => {
      this.removePlayer(id);
    });

    return id;
  }

  private onClientMessage(id: string, ws: RoomSocket, msg: ClientToServerMessage): void {
    switch (msg.type) {
      case 'join': {
        if (this.entities.has(id)) return;
        if (this.isFull()) {
          this.send(ws, { type: 'error', message: 'Sala llena' });
          return;
        }
        const cleanName =
          (msg.name || `Operador_${id}`).trim().slice(0, 18) || `Operador_${id}`;
        if (!this.hostId) {
          this.hostId = id;
          if (msg.botConfig && !this.configLocked) {
            this.applyBotConfig(msg.botConfig);
          }
        }

        const spawn = this.chooseBestSpawn();
        const playerState = this.createEntityState(id, cleanName, false, spawn);
        this.entities.set(id, {
          state: playerState,
          ws,
          brain: null,
          pendingInputs: [],
          fireCooldown: 0,
          reloadTimer: 0,
          spawnProtection: PHYSICS.SPAWN_PROTECTION_TIME,
          recoilAccum: 0,
          timeSinceDamage: 0,
          recentAttackers: new Map()
        });
        this.syncBotPopulation();

        this.send(ws, {
          type: 'welcome',
          playerId: id,
          tickRate: TICK_RATE,
          room: this.getRoomSettings()
        });
        this.broadcastStateSync();
        break;
      }

      case 'bot_config': {
        const canEditBots = id === this.hostId || this.hostId === null;
        if (canEditBots) {
          this.applyBotConfig(msg.botConfig);
          this.syncBotPopulation();
        }
        if (msg.startMatch) {
          this.phase = 'playing';
        }
        this.broadcastStateSync();
        break;
      }

      case 'input': {
        const ent = this.entities.get(id);
        if (!ent || !ent.state.alive) return;
        if (ent.pendingInputs.length < 24) {
          ent.pendingInputs.push(msg.input);
        }
        break;
      }

      case 'shoot': {
        const ent = this.entities.get(id);
        if (!ent || !ent.state.alive) return;
        this.processShoot(ent, msg.weaponId, msg.origin, msg.dir, msg.ads);
        break;
      }

      case 'reload': {
        const ent = this.entities.get(id);
        if (!ent || !ent.state.alive) return;
        this.startReload(ent);
        break;
      }

      case 'weapon_switch': {
        const ent = this.entities.get(id);
        if (!ent || !ent.state.alive) return;
        this.switchWeapon(ent, msg.weaponId);
        break;
      }

      case 'respawn_request': {
        const ent = this.entities.get(id);
        if (!ent || ent.state.alive || ent.state.respawnTimer > 0) return;
        this.respawnEntity(ent);
        break;
      }

      case 'ping': {
        const ent = this.entities.get(id);
        this.send(ws, {
          type: 'pong',
          clientTime: msg.clientTime,
          serverTime: Date.now()
        });
        if (ent) {
          ent.state.ping = Math.max(1, ent.state.ping);
        }
        break;
      }
    }
  }

  private removePlayer(id: string): void {
    if (!this.entities.has(id)) return;
    this.entities.delete(id);
    this.syncBotPopulation();

    if (this.hostId === id) {
      const nextHuman = Array.from(this.entities.values()).find((e) => !e.state.isBot);
      this.hostId = nextHuman ? nextHuman.state.id : null;
      if (!this.hostId) {
        this.phase = 'lobby';
      }
    }
    this.broadcastStateSync();
  }

  private syncBotPopulation(): void {
    const currentBots = Array.from(this.entities.values()).filter((e) => e.state.isBot);
    const target = this.botConfig.fill
      ? Math.max(0, this.botConfig.count - this.getHumanCount())
      : this.botConfig.count;
    const diff = target - currentBots.length;

    if (diff > 0) {
      for (let i = 0; i < diff; i++) {
        const botId = `bot_${this.nextBotId++}`;
        const spawn = this.chooseBestSpawn();
        const state = this.createEntityState(botId, `BOT-${botId.slice(4)}`, true, spawn);
        const brain = new BotBrain();
        brain.reset(spawn);
        state.botState = brain.state;
        this.entities.set(botId, {
          state,
          ws: null,
          brain,
          pendingInputs: [],
          fireCooldown: 0,
          reloadTimer: 0,
          spawnProtection: PHYSICS.SPAWN_PROTECTION_TIME,
          recoilAccum: 0,
          timeSinceDamage: 0,
          recentAttackers: new Map()
        });
      }
    } else if (diff < 0) {
      for (let i = 0; i < Math.abs(diff); i++) {
        const bot = currentBots[i];
        if (bot) this.entities.delete(bot.state.id);
      }
    }
  }

  private createEntityState(id: string, name: string, isBot: boolean, spawn: Vec3): EntityState {
    return {
      id,
      name,
      isBot,
      pos: { ...spawn },
      vel: { x: 0, y: 0, z: 0 },
      yaw: Math.atan2(spawn.x, spawn.z),
      pitch: 0,
      hp: PHYSICS.MAX_HP,
      maxHp: PHYSICS.MAX_HP,
      alive: true,
      respawnTimer: 0,
      grounded: true,
      crouching: false,
      sprinting: false,
      ads: false,
      activeWeapon: 'rifle',
      weapons: {
        rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.reserveMax },
        pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserveMax }
      },
      reloading: false,
      reloadProgress: 0,
      equipTimer: 0,
      kills: 0,
      assists: 0,
      deaths: 0,
      score: 0,
      ping: isBot ? 0 : 12,
      lastProcessedInputSeq: 0
    };
  }

  private chooseBestSpawn(): Vec3 {
    let bestSpawn = SPAWN_POINTS[0];
    let bestMinDist = -1;

    for (const sp of SPAWN_POINTS) {
      let minDist = Infinity;
      for (const ent of this.entities.values()) {
        if (!ent.state.alive) continue;
        const d = vec3Dist(sp, ent.state.pos);
        if (d < minDist) minDist = d;
      }
      if (minDist === Infinity) return { ...sp };
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestSpawn = sp;
      }
    }
    return { ...bestSpawn };
  }

  private respawnEntity(ent: ServerEntity): void {
    const spawn = this.chooseBestSpawn();
    ent.state.pos = { ...spawn };
    ent.state.vel = { x: 0, y: 0, z: 0 };
    ent.state.hp = PHYSICS.MAX_HP;
    ent.state.alive = true;
    ent.state.respawnTimer = 0;
    ent.state.crouching = false;
    ent.state.sprinting = false;
    ent.state.ads = false;
    ent.state.reloading = false;
    ent.state.reloadProgress = 0;
    ent.state.equipTimer = 0;
    ent.state.activeWeapon = 'rifle';
    ent.state.weapons = {
      rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.reserveMax },
      pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserveMax }
    };
    ent.fireCooldown = 0;
    ent.reloadTimer = 0;
    ent.spawnProtection = PHYSICS.SPAWN_PROTECTION_TIME;
    ent.recoilAccum = 0;
    ent.timeSinceDamage = 0;
    ent.recentAttackers.clear();
    if (ent.brain) {
      ent.brain.reset(spawn);
      ent.state.botState = ent.brain.state;
    }
  }

  private switchWeapon(ent: ServerEntity, weaponId: WeaponId): void {
    if (ent.state.activeWeapon === weaponId) return;
    ent.state.activeWeapon = weaponId;
    ent.state.reloading = false;
    ent.state.reloadProgress = 0;
    ent.reloadTimer = 0;
    ent.state.equipTimer = WEAPONS[weaponId].equipTime;
  }

  private startReload(ent: ServerEntity): void {
    if (ent.state.reloading) return;
    const wid = ent.state.activeWeapon;
    const spec = WEAPONS[wid];
    const wState = ent.state.weapons[wid];
    if (wState.mag >= spec.magSize || wState.reserve <= 0) return;

    ent.state.reloading = true;
    ent.state.reloadProgress = 0;
    ent.reloadTimer = spec.reloadTime;
  }

  private processShoot(
    shooter: ServerEntity,
    weaponId: WeaponId,
    clientOrigin: Vec3,
    clientDir: Vec3,
    ads: boolean
  ): void {
    if (this.phase !== 'playing') return;
    if (shooter.state.activeWeapon !== weaponId) return;
    if (shooter.state.reloading || shooter.state.equipTimer > 0 || shooter.fireCooldown > 0) {
      return;
    }

    const spec = WEAPONS[weaponId];
    const wState = shooter.state.weapons[weaponId];
    if (wState.mag <= 0) {
      this.startReload(shooter);
      return;
    }

    wState.mag -= 1;
    shooter.fireCooldown = spec.fireInterval * 0.92;
    shooter.state.ads = ads;

    const serverEye = getEyePosition(shooter.state.pos, shooter.state.crouching);
    const originDist = vec3Dist(serverEye, clientOrigin);
    const rayOrigin = originDist < 1.25 ? clientOrigin : serverEye;
    const rayDir = normalizeVec3(clientDir);

    const mapHit = raycastMap(rayOrigin, rayDir, spec.range);
    const maxHitDist = mapHit ? mapHit.dist : spec.range;

    const allStates = Array.from(this.entities.values()).map((e) => e.state);
    const entityHit = raycastEntities(
      rayOrigin,
      rayDir,
      maxHitDist,
      allStates,
      shooter.state.id
    );

    const endPoint: Vec3 = entityHit
      ? entityHit.point
      : mapHit
        ? mapHit.point
        : {
            x: rayOrigin.x + rayDir.x * spec.range,
            y: rayOrigin.y + rayDir.y * spec.range,
            z: rayOrigin.z + rayDir.z * spec.range
          };

    this.broadcast({
      type: 'shoot',
      shooterId: shooter.state.id,
      weaponId,
      origin: rayOrigin,
      endPoint,
      hitSurface: entityHit ? null : (mapHit?.material ?? null),
      hitNormal: entityHit ? null : (mapHit?.normal ?? null)
    });

    for (const ent of this.entities.values()) {
      if (ent.brain && ent.state.alive && ent.state.id !== shooter.state.id) {
        if (vec3Dist(ent.state.pos, shooter.state.pos) < 26) {
          ent.brain.notifySoundOrHit(ent.state, shooter.state.pos);
        }
      }
    }

    if (entityHit) {
      const victim = this.entities.get(entityHit.entityId);
      if (victim && victim.state.alive && victim.spawnProtection <= 0) {
        const damage = this.computeZoneDamage(spec, entityHit.zone, shooter.state.isBot);
        victim.state.hp = Math.max(0, victim.state.hp - damage);
        victim.timeSinceDamage = 0;
        if (shooter.state.id !== victim.state.id) {
          victim.recentAttackers.set(shooter.state.id, Date.now());
        }

        if (victim.brain) {
          victim.brain.notifySoundOrHit(victim.state, shooter.state.pos);
        }

        this.broadcast({
          type: 'hit',
          attackerId: shooter.state.id,
          victimId: victim.state.id,
          damage,
          zone: entityHit.zone,
          hitPoint: entityHit.point,
          remainingHp: victim.state.hp
        });

        if (victim.state.hp <= 0) {
          this.handleKill(shooter, victim, weaponId, entityHit.zone === 'head');
        }
      }
    }

    if (wState.mag === 0 && wState.reserve > 0) {
      this.startReload(shooter);
    }
  }

  private computeZoneDamage(
    spec: (typeof WEAPONS)[WeaponId],
    zone: HitZone,
    fromBot: boolean
  ): number {
    let base: number;
    switch (zone) {
      case 'head':
        base = spec.damageHead;
        break;
      case 'torso':
        base = spec.damageTorso;
        break;
      case 'limb':
        base = spec.damageLimb;
        break;
    }
    if (!fromBot) return base;
    const scale =
      this.botConfig.difficulty === 'easy'
        ? 0.45
        : this.botConfig.difficulty === 'normal'
          ? 0.62
          : 0.85;
    return Math.max(1, Math.round(base * scale));
  }

  private handleKill(
    killer: ServerEntity,
    victim: ServerEntity,
    weaponId: WeaponId,
    headshot: boolean
  ): void {
    victim.state.alive = false;
    victim.state.respawnTimer = PHYSICS.RESPAWN_TIME;
    victim.state.deaths += 1;
    victim.state.reloading = false;

    if (killer.state.id !== victim.state.id) {
      killer.state.kills += 1;
      killer.state.score += headshot ? 125 : 100;
    }

    const now = Date.now();
    for (const [attackerId, hitTime] of victim.recentAttackers.entries()) {
      if (attackerId === killer.state.id) continue;
      if (now - hitTime <= 8500) {
        const assister = this.entities.get(attackerId);
        if (assister) {
          assister.state.assists += 1;
          assister.state.score += 50;
        }
      }
    }
    victim.recentAttackers.clear();

    this.broadcast({
      type: 'kill',
      killerId: killer.state.id,
      killerName: killer.state.name,
      victimId: victim.state.id,
      victimName: victim.state.name,
      weaponId,
      headshot,
      timestamp: now
    });
  }

  public step(): void {
    this.tickCount++;
    const allStates = Array.from(this.entities.values()).map((e) => e.state);

    for (const ent of this.entities.values()) {
      if (ent.fireCooldown > 0) ent.fireCooldown = Math.max(0, ent.fireCooldown - TICK_DT);
      if (ent.spawnProtection > 0) {
        ent.spawnProtection = Math.max(0, ent.spawnProtection - TICK_DT);
      }
      if (ent.state.equipTimer > 0) {
        ent.state.equipTimer = Math.max(0, ent.state.equipTimer - TICK_DT);
      }

      if (ent.state.reloading) {
        const spec = WEAPONS[ent.state.activeWeapon];
        ent.reloadTimer -= TICK_DT;
        ent.state.reloadProgress = clamp(1 - ent.reloadTimer / spec.reloadTime, 0, 1);
        if (ent.reloadTimer <= 0) {
          const wState = ent.state.weapons[ent.state.activeWeapon];
          const needed = spec.magSize - wState.mag;
          const transfer = Math.min(needed, wState.reserve);
          wState.mag += transfer;
          wState.reserve -= transfer;
          ent.state.reloading = false;
          ent.state.reloadProgress = 0;
        }
      }

      if (!ent.state.alive) {
        if (ent.state.respawnTimer > 0) {
          ent.state.respawnTimer = Math.max(0, ent.state.respawnTimer - TICK_DT);
        }
        if (ent.state.isBot && ent.state.respawnTimer <= 0) {
          this.respawnEntity(ent);
        }
        continue;
      }

      if (this.phase !== 'playing') {
        continue;
      }

      ent.timeSinceDamage += TICK_DT;
      if (ent.timeSinceDamage >= 4.0 && ent.state.hp < ent.state.maxHp) {
        ent.state.hp = Math.min(ent.state.maxHp, ent.state.hp + 10 * TICK_DT);
      }

      if (ent.brain) {
        const decision = ent.brain.update(
          ent.state,
          allStates,
          this.botConfig.difficulty,
          TICK_DT
        );
        ent.state.yaw = decision.input.yaw;
        ent.state.pitch = decision.input.pitch;
        ent.state.ads = decision.input.ads;
        stepPlayerPhysics(ent.state, decision.input);
        ent.state.botState = ent.brain.state;

        if (decision.wantsReload) {
          this.startReload(ent);
        }
        if (decision.wantsShoot) {
          const eye = getEyePosition(ent.state.pos, ent.state.crouching);
          this.processShoot(
            ent,
            ent.state.activeWeapon,
            eye,
            decision.shootDir,
            decision.input.ads
          );
        }
      } else {
        while (ent.pendingInputs.length > 0) {
          const inp = ent.pendingInputs.shift()!;
          ent.state.yaw = inp.yaw;
          ent.state.pitch = inp.pitch;
          ent.state.ads = inp.ads;
          stepPlayerPhysics(ent.state, inp);
          ent.state.lastProcessedInputSeq = inp.seq;
        }
      }
    }

    if (this.phase === 'playing') {
      this.stepAmmoPickups();
    }

    if (this.tickCount % SNAPSHOT_INTERVAL_TICKS === 0) {
      this.broadcastSnapshot();
    }
  }

  private stepAmmoPickups(): void {
    for (const pickup of this.ammoPickups) {
      if (!pickup.available) {
        pickup.respawnTimer = Math.max(0, pickup.respawnTimer - TICK_DT);
        if (pickup.respawnTimer <= 0) {
          pickup.available = true;
        }
        continue;
      }

      for (const ent of this.entities.values()) {
        if (!ent.state.alive) continue;
        const dx = ent.state.pos.x - pickup.pos.x;
        const dz = ent.state.pos.z - pickup.pos.z;
        const dy = Math.abs(ent.state.pos.y - pickup.pos.y);
        if (dx * dx + dz * dz > 1.45 * 1.45 || dy > 1.35) continue;

        const rifle = ent.state.weapons.rifle;
        const pistol = ent.state.weapons.pistol;
        const rifleNeed = WEAPONS.rifle.reserveMax - rifle.reserve;
        const pistolNeed = WEAPONS.pistol.reserveMax - pistol.reserve;
        if (rifleNeed <= 0 && pistolNeed <= 0) continue;

        const rifleAdded = Math.min(60, rifleNeed);
        const pistolAdded = Math.min(24, pistolNeed);
        rifle.reserve += rifleAdded;
        pistol.reserve += pistolAdded;

        pickup.available = false;
        pickup.respawnTimer = 12.0;

        this.broadcast({
          type: 'ammo_pickup',
          playerId: ent.state.id,
          pickupId: pickup.id,
          rifleAdded,
          pistolAdded
        });
        break;
      }
    }
  }

  private broadcastSnapshot(): void {
    const payload: ServerToClientMessage = {
      type: 'snapshot',
      serverTime: Date.now(),
      tick: this.tickCount,
      entities: Array.from(this.entities.values()).map((e) => e.state),
      ammoPickups: this.ammoPickups
    };
    this.broadcast(payload);
  }

  private broadcastStateSync(): void {
    const payload: ServerToClientMessage = {
      type: 'state_sync',
      room: this.getRoomSettings(),
      entities: Array.from(this.entities.values()).map((e) => e.state),
      ammoPickups: this.ammoPickups
    };
    this.broadcast(payload);
  }

  private send(ws: RoomSocket | null, msg: ServerToClientMessage): void {
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify(msg));
  }

  private broadcast(msg: ServerToClientMessage): void {
    const encoded = JSON.stringify(msg);
    for (const ent of this.entities.values()) {
      if (ent.ws && ent.ws.readyState === 1) {
        ent.ws.send(encoded);
      }
    }
  }
}
