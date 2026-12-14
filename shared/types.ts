export type WeaponId = 'rifle' | 'pistol';
export type BotDifficulty = 'easy' | 'normal' | 'hard';
export type BotAIState = 'PATROL' | 'INVESTIGATE' | 'TAKE_COVER' | 'STRAFE_ENGAGE' | 'RELOAD';
export type HitZone = 'head' | 'torso' | 'limb';
export type SurfaceMaterial = 'concrete' | 'metal' | 'crate';
export type MatchPhase = 'lobby' | 'playing';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  automatic: boolean;
  fireInterval: number;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  equipTime: number;
  damageTorso: number;
  damageHead: number;
  damageLimb: number;
  baseSpread: number;
  moveSpreadMultiplier: number;
  adsSpreadMultiplier: number;
  recoilPitch: number;
  recoilYaw: number;
  adsFov: number;
  range: number;
}

export interface WeaponRuntimeState {
  mag: number;
  reserve: number;
}

export interface PlayerInput {
  seq: number;
  dt: number;
  forward: number;
  strafe: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  ads: boolean;
  fire: boolean;
}

export interface EntityState {
  id: string;
  name: string;
  isBot: boolean;
  botState?: BotAIState;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  grounded: boolean;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  activeWeapon: WeaponId;
  weapons: Record<WeaponId, WeaponRuntimeState>;
  reloading: boolean;
  reloadProgress: number;
  equipTimer: number;
  kills: number;
  assists: number;
  deaths: number;
  score: number;
  ping: number;
  lastProcessedInputSeq: number;
}

export interface AmmoPickupState {
  id: string;
  pos: Vec3;
  available: boolean;
  respawnTimer: number;
}

export interface MapBox {
  id: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  material: SurfaceMaterial;
  castShadow?: boolean;
  visualType?: 'floor' | 'wall' | 'pillar' | 'crate' | 'catwalk' | 'ramp_step';
}

export interface WaypointNode {
  id: string;
  pos: Vec3;
  neighbors: string[];
  isCover?: boolean;
}

export type RoomVisibility = 'public' | 'private';

export interface BotConfig {
  // fill: count is the match size N and bots = max(0, N - humans); otherwise fixed bots
  count: number;
  difficulty: BotDifficulty;
  fill?: boolean;
}

export interface RoomListing {
  id: string;
  name: string;
  visibility: RoomVisibility;
  playerCount: number;
  maxPlayers: number;
  botCount: number;
  phase: MatchPhase;
}

export interface CreateRoomOptions {
  name: string;
  visibility: RoomVisibility;
  maxPlayers: number;
  botConfig: BotConfig;
}

// host null = local in-browser simulation (client only)
export interface ConnectRequest {
  host: string | null;
  room: string | null;
  create?: CreateRoomOptions;
  botConfig: BotConfig;
  startNow: boolean;
}

export interface RoomSettings {
  roomId: string;
  roomName: string;
  visibility: RoomVisibility;
  maxPlayers: number;
  phase: MatchPhase;
  hostId: string | null;
  botConfig: BotConfig;
  serverLanUrls: string[];
  port: number;
}

export interface DiscoveredLanServer {
  id: string;
  name: string;
  host: string;
  port: number;
  connectHost: string;
  lanUrls: string[];
  phase: MatchPhase;
  playerCount: number;
  botCount: number;
  latencyMs: number | null;
  source: 'local' | 'udp' | 'http';
  isCurrentServer?: boolean;
}

export interface JoinMessage {
  type: 'join';
  name: string;
  botConfig?: BotConfig;
}

export interface InputMessage {
  type: 'input';
  input: PlayerInput;
}

export interface ShootMessage {
  type: 'shoot';
  seq: number;
  weaponId: WeaponId;
  origin: Vec3;
  dir: Vec3;
  ads: boolean;
  clientTime: number;
}

export interface ReloadMessage {
  type: 'reload';
}

export interface WeaponSwitchMessage {
  type: 'weapon_switch';
  weaponId: WeaponId;
}

export interface BotConfigMessage {
  type: 'bot_config';
  botConfig: BotConfig;
  startMatch?: boolean;
}

export interface RespawnRequestMessage {
  type: 'respawn_request';
}

export interface PingMessage {
  type: 'ping';
  clientTime: number;
}

export type ClientToServerMessage =
  | JoinMessage
  | InputMessage
  | ShootMessage
  | ReloadMessage
  | WeaponSwitchMessage
  | BotConfigMessage
  | RespawnRequestMessage
  | PingMessage;

export interface WelcomeMessage {
  type: 'welcome';
  playerId: string;
  tickRate: number;
  room: RoomSettings;
}

export interface StateSyncMessage {
  type: 'state_sync';
  room: RoomSettings;
  entities: EntityState[];
  ammoPickups?: AmmoPickupState[];
}

export interface SnapshotMessage {
  type: 'snapshot';
  serverTime: number;
  tick: number;
  entities: EntityState[];
  ammoPickups?: AmmoPickupState[];
}

export interface AmmoPickupEventMessage {
  type: 'ammo_pickup';
  playerId: string;
  pickupId: string;
  rifleAdded: number;
  pistolAdded: number;
}

export interface ShootEventMessage {
  type: 'shoot';
  shooterId: string;
  weaponId: WeaponId;
  origin: Vec3;
  endPoint: Vec3;
  hitSurface: SurfaceMaterial | null;
  hitNormal: Vec3 | null;
}

export interface HitEventMessage {
  type: 'hit';
  attackerId: string;
  victimId: string;
  damage: number;
  zone: HitZone;
  hitPoint: Vec3;
  remainingHp: number;
}

export interface KillEventMessage {
  type: 'kill';
  killerId: string;
  killerName: string;
  victimId: string;
  victimName: string;
  weaponId: WeaponId;
  headshot: boolean;
  timestamp: number;
}

export interface PongMessage {
  type: 'pong';
  clientTime: number;
  serverTime: number;
}

export interface ErrorMessage {
  type: 'error';
  message: string;
}

export type ServerToClientMessage =
  | WelcomeMessage
  | StateSyncMessage
  | SnapshotMessage
  | AmmoPickupEventMessage
  | ShootEventMessage
  | HitEventMessage
  | KillEventMessage
  | PongMessage
  | ErrorMessage;
