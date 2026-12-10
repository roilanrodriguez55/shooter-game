import type { BotDifficulty, WeaponId, WeaponSpec } from './types.ts';

export const SERVER_PORT = 3000;
export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;
export const SNAPSHOT_INTERVAL_TICKS = 2;

export const PHYSICS = {
  GRAVITY: 26.0,
  WALK_SPEED: 9.5,
  SPRINT_SPEED: 24.0,
  CROUCH_SPEED: 5.2,
  AIR_MAX_SPEED: 9.8,
  JUMP_SPEED: 8.1,
  GROUND_ACCEL: 95.0,
  AIR_ACCEL: 24.0,
  GROUND_FRICTION: 14.0,
  PLAYER_RADIUS: 0.36,
  STAND_HEIGHT: 1.8,
  CROUCH_HEIGHT: 1.15,
  STAND_EYE_HEIGHT: 1.62,
  CROUCH_EYE_HEIGHT: 1.0,
  STEP_HEIGHT: 0.38,
  MAX_HP: 100,
  RESPAWN_TIME: 4.0,
  SPAWN_PROTECTION_TIME: 2.5
} as const;

export const HITBOX = {
  HEAD_RADIUS: 0.19,
  TORSO_HALF_W: 0.25,
  LIMB_HALF_W: 0.28
} as const;

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: 'rifle',
    name: 'M41 Tactical Rifle',
    shortName: 'M41',
    automatic: true,
    fireInterval: 0.11,
    magSize: 30,
    reserveMax: 150,
    reloadTime: 1.55,
    equipTime: 0.36,
    damageTorso: 20,
    damageHead: 48,
    damageLimb: 14,
    baseSpread: 0.008,
    moveSpreadMultiplier: 2.4,
    adsSpreadMultiplier: 0.28,
    recoilPitch: 0.021,
    recoilYaw: 0.009,
    adsFov: 54,
    range: 120
  },
  pistol: {
    id: 'pistol',
    name: 'P9 Tactical Sidearm',
    shortName: 'P9',
    automatic: false,
    fireInterval: 0.18,
    magSize: 12,
    reserveMax: 72,
    reloadTime: 1.05,
    equipTime: 0.2,
    damageTorso: 32,
    damageHead: 72,
    damageLimb: 22,
    baseSpread: 0.005,
    moveSpreadMultiplier: 1.8,
    adsSpreadMultiplier: 0.24,
    recoilPitch: 0.016,
    recoilYaw: 0.005,
    adsFov: 62,
    range: 90
  }
};

export interface BotDifficultyProfile {
  reactionTime: number;
  aimErrorRad: number;
  burstMin: number;
  burstMax: number;
  burstCooldown: number;
  engageRange: number;
  strafeChance: number;
}

export const BOT_PROFILES: Record<BotDifficulty, BotDifficultyProfile> = {
  easy: {
    reactionTime: 0.85,
    aimErrorRad: 0.14,
    burstMin: 0.2,
    burstMax: 0.45,
    burstCooldown: 1.05,
    engageRange: 22,
    strafeChance: 0.35
  },
  normal: {
    reactionTime: 0.55,
    aimErrorRad: 0.085,
    burstMin: 0.25,
    burstMax: 0.55,
    burstCooldown: 0.72,
    engageRange: 28,
    strafeChance: 0.65
  },
  hard: {
    reactionTime: 0.28,
    aimErrorRad: 0.042,
    burstMin: 0.35,
    burstMax: 0.75,
    burstCooldown: 0.42,
    engageRange: 36,
    strafeChance: 0.9
  }
};

export const BASE_FOV = 75;
