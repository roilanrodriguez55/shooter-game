import { BOT_PROFILES, WEAPONS } from '../shared/constants.ts';
import { WAYPOINTS } from '../shared/mapData.ts';
import {
  clamp,
  getEyePosition,
  getLookDirection,
  hasLineOfSight,
  raycastMap,
  vec3Dist
} from '../shared/physics.ts';
import type {
  BotAIState,
  BotDifficulty,
  EntityState,
  PlayerInput,
  Vec3,
  WaypointNode
} from '../shared/types.ts';

const waypointMap = new Map<string, WaypointNode>(WAYPOINTS.map((w) => [w.id, w]));

function findNearestWaypoint(pos: Vec3): WaypointNode {
  let best = WAYPOINTS[0];
  let bestDist = Infinity;
  for (let i = 0; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const d = vec3Dist(pos, wp.pos);
    if (d < bestDist) {
      bestDist = d;
      best = wp;
    }
  }
  return best;
}

function findPathAStar(startId: string, goalId: string): string[] {
  if (startId === goalId) return [goalId];

  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>();

  const startNode = waypointMap.get(startId);
  const goalNode = waypointMap.get(goalId);
  if (!startNode || !goalNode) return [goalId];

  fScore.set(startId, vec3Dist(startNode.pos, goalNode.pos));

  while (open.size > 0) {
    let current = '';
    let lowestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = id;
      }
    }

    if (current === goalId) {
      const path: string[] = [current];
      while (cameFrom.has(current)) {
        current = cameFrom.get(current)!;
        path.unshift(current);
      }
      return path;
    }

    open.delete(current);
    const currentNode = waypointMap.get(current);
    if (!currentNode) continue;

    for (const neighborId of currentNode.neighbors) {
      const neighbor = waypointMap.get(neighborId);
      if (!neighbor) continue;

      const tentativeG =
        (gScore.get(current) ?? Infinity) + vec3Dist(currentNode.pos, neighbor.pos);
      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, current);
        gScore.set(neighborId, tentativeG);
        fScore.set(neighborId, tentativeG + vec3Dist(neighbor.pos, goalNode.pos));
        open.add(neighborId);
      }
    }
  }

  return [goalId];
}

export interface BotDecision {
  input: PlayerInput;
  wantsReload: boolean;
  wantsShoot: boolean;
  shootDir: Vec3;
}

export class BotBrain {
  public state: BotAIState = 'PATROL';
  private path: string[] = [];
  private pathIndex = 0;
  private targetEnemyId: string | null = null;
  private lastKnownPos: Vec3 | null = null;
  private investigateTimer = 0;
  private reactionTimer = 0;
  private burstTimer = 0;
  private burstCooldown = 0;
  private strafeDir = 1;
  private strafeSwitchTimer = 0;
  private coverTimer = 0;
  private stuckTimer = 0;
  private lastPos: Vec3 = { x: 0, y: 0, z: 0 };
  private seq = 0;

  public reset(pos: Vec3): void {
    this.state = 'PATROL';
    this.path = [];
    this.pathIndex = 0;
    this.targetEnemyId = null;
    this.lastKnownPos = null;
    this.investigateTimer = 0;
    this.reactionTimer = 0;
    this.burstTimer = 0;
    this.burstCooldown = 0;
    this.coverTimer = 0;
    this.stuckTimer = 0;
    this.lastPos = { ...pos };
    this.pickRandomPatrolPath(pos);
  }

  private pickRandomPatrolPath(pos: Vec3): void {
    const startWp = findNearestWaypoint(pos);
    const goalWp = WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)];
    this.path = findPathAStar(startWp.id, goalWp.id);
    this.pathIndex = 0;
  }

  private pickCoverPath(pos: Vec3, threatPos: Vec3): void {
    const startWp = findNearestWaypoint(pos);
    const coverNodes = WAYPOINTS.filter((w) => w.isCover);
    let bestWp = coverNodes[0] ?? WAYPOINTS[0];
    let bestScore = -Infinity;

    for (const wp of coverNodes) {
      const distToThreat = vec3Dist(wp.pos, threatPos);
      const distToSelf = vec3Dist(wp.pos, pos);
      const hidden = !hasLineOfSight(
        { x: wp.pos.x, y: wp.pos.y + 1.4, z: wp.pos.z },
        { x: threatPos.x, y: threatPos.y + 1.4, z: threatPos.z }
      );
      const score = (hidden ? 25 : 0) + clamp(distToThreat, 0, 22) - distToSelf * 0.4;
      if (score > bestScore) {
        bestScore = score;
        bestWp = wp;
      }
    }

    this.path = findPathAStar(startWp.id, bestWp.id);
    this.pathIndex = 0;
  }

  public notifySoundOrHit(bot: EntityState, threatPos: Vec3): void {
    if (!bot.alive) return;
    this.lastKnownPos = { ...threatPos };
    if (this.state === 'PATROL') {
      this.state = 'INVESTIGATE';
      this.investigateTimer = 5.0;
      const startWp = findNearestWaypoint(bot.pos);
      const goalWp = findNearestWaypoint(threatPos);
      this.path = findPathAStar(startWp.id, goalWp.id);
      this.pathIndex = 0;
    }
  }

  public update(
    bot: EntityState,
    allEntities: EntityState[],
    difficulty: BotDifficulty,
    dt: number
  ): BotDecision {
    const profile = BOT_PROFILES[difficulty];
    const botEye = getEyePosition(bot.pos, bot.crouching);

    let visibleEnemy: EntityState | null = null;
    let visibleEnemyDist = Infinity;

    for (const other of allEntities) {
      if (!other.alive || other.id === bot.id) continue;
      const d = vec3Dist(bot.pos, other.pos);
      if (d > profile.engageRange) continue;
      const otherHead = {
        x: other.pos.x,
        y: other.pos.y + (other.crouching ? 0.98 : 1.54),
        z: other.pos.z
      };
      if (hasLineOfSight(botEye, otherHead)) {
        if (d < visibleEnemyDist) {
          visibleEnemyDist = d;
          visibleEnemy = other;
        }
      }
    }

    const activeSpec = WEAPONS[bot.activeWeapon];
    const ammo = bot.weapons[bot.activeWeapon];
    let wantsReload = false;

    if (ammo.mag === 0 && ammo.reserve > 0 && !bot.reloading) {
      this.state = 'RELOAD';
      wantsReload = true;
      if (visibleEnemy) {
        this.pickCoverPath(bot.pos, visibleEnemy.pos);
      }
    } else if (bot.reloading) {
      this.state = 'RELOAD';
    } else if (visibleEnemy) {
      const acquiredNew = this.targetEnemyId !== visibleEnemy.id;
      this.targetEnemyId = visibleEnemy.id;
      this.lastKnownPos = { ...visibleEnemy.pos };

      if (acquiredNew) {
        this.reactionTimer = profile.reactionTime;
        this.burstTimer = 0;
        this.burstCooldown = 0;
      }

      if (bot.hp < 32 && this.coverTimer <= 0 && this.state !== 'TAKE_COVER') {
        this.state = 'TAKE_COVER';
        this.coverTimer = 3.2;
        this.pickCoverPath(bot.pos, visibleEnemy.pos);
      } else if (this.state !== 'TAKE_COVER') {
        this.state = 'STRAFE_ENGAGE';
      }
    } else {
      if (this.state === 'STRAFE_ENGAGE' && this.lastKnownPos) {
        this.state = 'INVESTIGATE';
        this.investigateTimer = 4.5;
        const startWp = findNearestWaypoint(bot.pos);
        const goalWp = findNearestWaypoint(this.lastKnownPos);
        this.path = findPathAStar(startWp.id, goalWp.id);
        this.pathIndex = 0;
      } else if (this.state === 'RELOAD' && !bot.reloading) {
        this.state = this.lastKnownPos ? 'INVESTIGATE' : 'PATROL';
      }
    }

    if (this.coverTimer > 0) {
      this.coverTimer -= dt;
      if (this.coverTimer <= 0 && this.state === 'TAKE_COVER') {
        this.state = visibleEnemy ? 'STRAFE_ENGAGE' : 'PATROL';
      }
    }

    if (this.state === 'INVESTIGATE') {
      this.investigateTimer -= dt;
      if (this.investigateTimer <= 0) {
        this.state = 'PATROL';
        this.lastKnownPos = null;
        this.pickRandomPatrolPath(bot.pos);
      }
    }

    if (this.path.length === 0 && (this.state === 'PATROL' || this.state === 'INVESTIGATE')) {
      this.pickRandomPatrolPath(bot.pos);
    }

    let moveTarget: Vec3 | null = null;
    if (this.state !== 'STRAFE_ENGAGE' && this.path.length > 0) {
      const wpId = this.path[this.pathIndex];
      const wp = waypointMap.get(wpId);
      if (wp) {
        const horizDist = Math.hypot(wp.pos.x - bot.pos.x, wp.pos.z - bot.pos.z);
        if (horizDist < 1.15) {
          this.pathIndex++;
          if (this.pathIndex >= this.path.length) {
            if (this.state === 'PATROL') {
              this.pickRandomPatrolPath(bot.pos);
            } else {
              this.path = [];
            }
          }
        } else {
          moveTarget = wp.pos;
        }
      }
    }

    let wantsJump = false;
    const movedSinceLast = vec3Dist(bot.pos, this.lastPos);
    if (moveTarget && movedSinceLast < 0.015) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 0.65) {
        wantsJump = true;
        if (this.stuckTimer > 1.35) {
          this.pickRandomPatrolPath(bot.pos);
          this.stuckTimer = 0;
        }
      }
    } else {
      this.stuckTimer = 0;
    }
    this.lastPos = { ...bot.pos };

    const lookDirFlat = getLookDirection(bot.yaw, 0);
    const obstacleAhead = raycastMap(
      { x: bot.pos.x, y: bot.pos.y + 0.55, z: bot.pos.z },
      lookDirFlat,
      1.15
    );
    if (obstacleAhead && moveTarget) {
      wantsJump = obstacleAhead.point.y < bot.pos.y + 0.9;
    }

    let targetYaw = bot.yaw;
    let targetPitch = 0;
    let forward = 0;
    let strafe = 0;
    let sprint = false;
    let crouch = false;
    let ads = false;
    let wantsShoot = false;
    let shootDir = getLookDirection(bot.yaw, bot.pitch);

    if (this.state === 'STRAFE_ENGAGE' && visibleEnemy) {
      const aimTarget: Vec3 = {
        x: visibleEnemy.pos.x,
        y: visibleEnemy.pos.y + (visibleEnemy.crouching ? 0.72 : 1.08),
        z: visibleEnemy.pos.z
      };
      const dx = aimTarget.x - botEye.x;
      const dy = aimTarget.y - botEye.y;
      const dz = aimTarget.z - botEye.z;
      const horiz = Math.max(0.001, Math.hypot(dx, dz));

      targetYaw = Math.atan2(-dx, -dz);
      targetPitch = clamp(Math.atan2(dy, horiz), -1.2, 1.2);
      ads = visibleEnemyDist > 12;

      this.strafeSwitchTimer -= dt;
      if (this.strafeSwitchTimer <= 0) {
        this.strafeSwitchTimer = 0.7 + Math.random() * 1.1;
        this.strafeDir =
          Math.random() < profile.strafeChance ? (Math.random() < 0.5 ? -1 : 1) : 0;
      }
      strafe = this.strafeDir;
      if (visibleEnemyDist > 16) forward = 0.65;
      else if (visibleEnemyDist < 6.5) forward = -0.65;
      if (difficulty === 'hard' && visibleEnemyDist > 8 && Math.random() < 0.02) {
        crouch = true;
      }

      if (this.reactionTimer > 0) {
        this.reactionTimer -= dt;
      } else if (this.burstCooldown > 0) {
        this.burstCooldown -= dt;
      } else {
        if (this.burstTimer <= 0) {
          this.burstTimer =
            profile.burstMin + Math.random() * (profile.burstMax - profile.burstMin);
        }
        this.burstTimer -= dt;
        if (ammo.mag > 0 && bot.equipTimer <= 0 && !bot.reloading) {
          wantsShoot = true;
          const distError = Math.min(0.04, visibleEnemyDist * 0.0012);
          const totalErr = profile.aimErrorRad + distError;
          const errYaw = (Math.random() * 2 - 1) * totalErr;
          const errPitch = (Math.random() * 2 - 1) * totalErr;
          shootDir = getLookDirection(targetYaw + errYaw, targetPitch + errPitch);
        }
        if (this.burstTimer <= 0) {
          this.burstCooldown = profile.burstCooldown;
        }
      }
    } else if (moveTarget) {
      const dx = moveTarget.x - bot.pos.x;
      const dz = moveTarget.z - bot.pos.z;
      targetYaw = Math.atan2(-dx, -dz);
      targetPitch = 0;
      forward = 1;
      sprint =
        this.state === 'PATROL' ||
        this.state === 'TAKE_COVER' ||
        this.state === 'INVESTIGATE';

      if (obstacleAhead) {
        strafe = this.strafeDir || 1;
      }
    }

    let yawDiff = targetYaw - bot.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const maxTurn = (difficulty === 'hard' ? 11.0 : difficulty === 'normal' ? 7.5 : 5.0) * dt;
    const nextYaw = bot.yaw + clamp(yawDiff, -maxTurn, maxTurn);
    const nextPitch = bot.pitch + clamp(targetPitch - bot.pitch, -maxTurn, maxTurn);

    if (
      this.state !== 'STRAFE_ENGAGE' &&
      !bot.reloading &&
      ammo.mag < Math.floor(activeSpec.magSize * 0.35) &&
      ammo.reserve > 0
    ) {
      wantsReload = true;
    }

    this.seq++;
    return {
      input: {
        seq: this.seq,
        dt,
        forward,
        strafe,
        yaw: nextYaw,
        pitch: nextPitch,
        jump: wantsJump,
        sprint,
        crouch,
        ads,
        fire: wantsShoot
      },
      wantsReload,
      wantsShoot,
      shootDir
    };
  }
}
