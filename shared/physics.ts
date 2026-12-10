import { HITBOX, PHYSICS } from './constants.ts';
import { MAP_BOXES } from './mapData.ts';
import type { EntityState, HitZone, MapBox, PlayerInput, SurfaceMaterial, Vec3 } from './types.ts';

export interface PhysicsState {
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  crouching: boolean;
  sprinting: boolean;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function vec3DistSq(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export function vec3Dist(a: Vec3, b: Vec3): number {
  return Math.sqrt(vec3DistSq(a, b));
}

export function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-8) return { x: 0, y: 0, z: -1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function getLookDirection(yaw: number, pitch: number): Vec3 {
  const cosPitch = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosPitch,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosPitch
  };
}

export function getEyePosition(pos: Vec3, crouching: boolean): Vec3 {
  return {
    x: pos.x,
    y: pos.y + (crouching ? PHYSICS.CROUCH_EYE_HEIGHT : PHYSICS.STAND_EYE_HEIGHT),
    z: pos.z
  };
}

function cylinderOverlapsBoxXZ(px: number, pz: number, radius: number, box: MapBox): boolean {
  const closestX = clamp(px, box.minX, box.maxX);
  const closestZ = clamp(pz, box.minZ, box.maxZ);
  const dx = px - closestX;
  const dz = pz - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

function canOccupyHeight(px: number, py: number, pz: number, height: number, boxes: MapBox[]): boolean {
  const r = PHYSICS.PLAYER_RADIUS - 0.01;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (py + 0.02 < b.maxY && py + height - 0.02 > b.minY) {
      if (cylinderOverlapsBoxXZ(px, pz, r, b)) {
        return false;
      }
    }
  }
  return true;
}

function resolveHorizontalCollisions(
  state: PhysicsState,
  height: number,
  boxes: MapBox[]
): void {
  const r = PHYSICS.PLAYER_RADIUS;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (state.pos.y + 0.02 >= b.maxY || state.pos.y + height - 0.02 <= b.minY) {
        continue;
      }

      const closestX = clamp(state.pos.x, b.minX, b.maxX);
      const closestZ = clamp(state.pos.z, b.minZ, b.maxZ);
      const dx = state.pos.x - closestX;
      const dz = state.pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= r * r) continue;

      const stepDelta = b.maxY - state.pos.y;
      if (
        state.grounded &&
        stepDelta > 0.001 &&
        stepDelta <= PHYSICS.STEP_HEIGHT &&
        canOccupyHeight(state.pos.x, b.maxY, state.pos.z, height, boxes)
      ) {
        state.pos.y = b.maxY;
        continue;
      }

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = r - dist;
        state.pos.x += nx * pen;
        state.pos.z += nz * pen;

        const vn = state.vel.x * nx + state.vel.z * nz;
        if (vn < 0) {
          state.vel.x -= vn * nx;
          state.vel.z -= vn * nz;
        }
      } else {
        const left = Math.abs(state.pos.x - b.minX);
        const right = Math.abs(b.maxX - state.pos.x);
        const front = Math.abs(state.pos.z - b.minZ);
        const back = Math.abs(b.maxZ - state.pos.z);
        const m = Math.min(left, right, front, back);
        if (m === left) {
          state.pos.x = b.minX - r;
          if (state.vel.x > 0) state.vel.x = 0;
        } else if (m === right) {
          state.pos.x = b.maxX + r;
          if (state.vel.x < 0) state.vel.x = 0;
        } else if (m === front) {
          state.pos.z = b.minZ - r;
          if (state.vel.z > 0) state.vel.z = 0;
        } else {
          state.pos.z = b.maxZ + r;
          if (state.vel.z < 0) state.vel.z = 0;
        }
      }
    }
  }
}

export function stepPlayerPhysics(
  state: PhysicsState,
  input: PlayerInput,
  boxes: MapBox[] = MAP_BOXES
): void {
  const dt = clamp(input.dt, 0.001, 0.05);

  if (input.crouch) {
    state.crouching = true;
  } else if (state.crouching) {
    if (canOccupyHeight(state.pos.x, state.pos.y, state.pos.z, PHYSICS.STAND_HEIGHT, boxes)) {
      state.crouching = false;
    }
  }

  const height = state.crouching ? PHYSICS.CROUCH_HEIGHT : PHYSICS.STAND_HEIGHT;

  const forwardX = -Math.sin(input.yaw);
  const forwardZ = -Math.cos(input.yaw);
  const rightX = Math.cos(input.yaw);
  const rightZ = -Math.sin(input.yaw);

  let wishX = forwardX * clamp(input.forward, -1, 1) + rightX * clamp(input.strafe, -1, 1);
  let wishZ = forwardZ * clamp(input.forward, -1, 1) + rightZ * clamp(input.strafe, -1, 1);
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const wantsSprint =
    input.sprint &&
    !state.crouching &&
    !input.ads &&
    !input.fire &&
    input.forward > 0.25 &&
    wishLen > 0.1;
  state.sprinting = wantsSprint;

  const targetSpeed = state.crouching
    ? PHYSICS.CROUCH_SPEED
    : !state.grounded
      ? PHYSICS.AIR_MAX_SPEED
      : wantsSprint
        ? PHYSICS.SPRINT_SPEED
        : PHYSICS.WALK_SPEED;

  if (state.grounded) {
    const speed = Math.hypot(state.vel.x, state.vel.z);
    if (speed > 0.001) {
      const drop = speed * PHYSICS.GROUND_FRICTION * dt;
      const newSpeed = Math.max(0, speed - drop) / speed;
      state.vel.x *= newSpeed;
      state.vel.z *= newSpeed;
    }
  } else {
    const airSpeed = Math.hypot(state.vel.x, state.vel.z);
    if (airSpeed > PHYSICS.AIR_MAX_SPEED) {
      const damped = Math.max(PHYSICS.AIR_MAX_SPEED, airSpeed - 38 * dt);
      const scale = damped / airSpeed;
      state.vel.x *= scale;
      state.vel.z *= scale;
    }
  }

  const accel = state.grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
  const targetVx = wishX * targetSpeed;
  const targetVz = wishZ * targetSpeed;
  const dvx = targetVx - state.vel.x;
  const dvz = targetVz - state.vel.z;
  const dvLen = Math.hypot(dvx, dvz);
  const maxStep = accel * dt;
  if (dvLen > maxStep && dvLen > 1e-6) {
    state.vel.x += (dvx / dvLen) * maxStep;
    state.vel.z += (dvz / dvLen) * maxStep;
  } else {
    state.vel.x = targetVx;
    state.vel.z = targetVz;
  }

  if (input.jump && state.grounded) {
    const takeoffSpeed = Math.hypot(state.vel.x, state.vel.z);
    if (takeoffSpeed > PHYSICS.AIR_MAX_SPEED) {
      const scale = PHYSICS.AIR_MAX_SPEED / takeoffSpeed;
      state.vel.x *= scale;
      state.vel.z *= scale;
    }
    state.vel.y = PHYSICS.JUMP_SPEED;
    state.grounded = false;
  }

  state.vel.y -= PHYSICS.GRAVITY * dt;

  const horizDist = Math.hypot(state.vel.x * dt, state.vel.z * dt);
  const subSteps = Math.max(1, Math.ceil(horizDist / 0.18));
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    state.pos.x += state.vel.x * subDt;
    state.pos.z += state.vel.z * subDt;
    resolveHorizontalCollisions(state, height, boxes);
  }

  const prevY = state.pos.y;
  state.pos.y += state.vel.y * dt;
  state.grounded = false;

  const r = PHYSICS.PLAYER_RADIUS - 0.015;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!cylinderOverlapsBoxXZ(state.pos.x, state.pos.z, r, b)) continue;

    if (state.vel.y <= 0 && prevY >= b.maxY - 0.08 && state.pos.y <= b.maxY) {
      state.pos.y = b.maxY;
      state.vel.y = 0;
      state.grounded = true;
    } else if (
      state.vel.y > 0 &&
      prevY + height <= b.minY + 0.08 &&
      state.pos.y + height >= b.minY
    ) {
      state.pos.y = b.minY - height;
      state.vel.y = 0;
    }
  }
}

export interface MapRayHit {
  dist: number;
  point: Vec3;
  normal: Vec3;
  material: SurfaceMaterial;
  boxId: string;
}

export function raycastAABB(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): { t: number; normal: Vec3 } | null {
  let tmin = 0;
  let tmax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < minX || origin.x > maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (minX - origin.x) * inv;
    let t2 = (maxX - origin.x) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (minY - origin.y) * inv;
    let t2 = (maxY - origin.y) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < minZ || origin.z > maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (minZ - origin.z) * inv;
    let t2 = (maxZ - origin.z) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (tmin <= 0 || tmin > maxDist) return null;
  return { t: tmin, normal: { x: nx, y: ny, z: nz } };
}

export function raycastMap(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  boxes: MapBox[] = MAP_BOXES
): MapRayHit | null {
  let closest: MapRayHit | null = null;
  let bestT = maxDist;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const hit = raycastAABB(origin, dir, bestT, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
    if (hit && hit.t < bestT) {
      bestT = hit.t;
      closest = {
        dist: hit.t,
        point: {
          x: origin.x + dir.x * hit.t,
          y: origin.y + dir.y * hit.t,
          z: origin.z + dir.z * hit.t
        },
        normal: hit.normal,
        material: b.material,
        boxId: b.id
      };
    }
  }
  return closest;
}

function raycastSphere(origin: Vec3, dir: Vec3, maxDist: number, center: Vec3, radius: number): number | null {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t > 0 && t <= maxDist) return t;
  return null;
}

export interface EntityRayHit {
  entityId: string;
  dist: number;
  zone: HitZone;
  point: Vec3;
}

export function raycastEntities(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  entities: EntityState[],
  ignoreId: string
): EntityRayHit | null {
  let best: EntityRayHit | null = null;
  let bestT = maxDist;

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e.alive || e.id === ignoreId) continue;

    const headCenter: Vec3 = {
      x: e.pos.x,
      y: e.pos.y + (e.crouching ? 0.98 : 1.58),
      z: e.pos.z
    };
    const headT = raycastSphere(origin, dir, bestT, headCenter, HITBOX.HEAD_RADIUS);
    if (headT !== null && headT < bestT) {
      bestT = headT;
      best = {
        entityId: e.id,
        dist: headT,
        zone: 'head',
        point: {
          x: origin.x + dir.x * headT,
          y: origin.y + dir.y * headT,
          z: origin.z + dir.z * headT
        }
      };
      continue;
    }

    const torsoMinY = e.pos.y + (e.crouching ? 0.45 : 0.72);
    const torsoMaxY = e.pos.y + (e.crouching ? 0.86 : 1.4);
    const torsoHit = raycastAABB(
      origin,
      dir,
      bestT,
      e.pos.x - HITBOX.TORSO_HALF_W,
      torsoMinY,
      e.pos.z - HITBOX.TORSO_HALF_W,
      e.pos.x + HITBOX.TORSO_HALF_W,
      torsoMaxY,
      e.pos.z + HITBOX.TORSO_HALF_W
    );
    if (torsoHit && torsoHit.t < bestT) {
      bestT = torsoHit.t;
      best = {
        entityId: e.id,
        dist: torsoHit.t,
        zone: 'torso',
        point: {
          x: origin.x + dir.x * torsoHit.t,
          y: origin.y + dir.y * torsoHit.t,
          z: origin.z + dir.z * torsoHit.t
        }
      };
      continue;
    }

    const limbHit = raycastAABB(
      origin,
      dir,
      bestT,
      e.pos.x - HITBOX.LIMB_HALF_W,
      e.pos.y,
      e.pos.z - HITBOX.LIMB_HALF_W,
      e.pos.x + HITBOX.LIMB_HALF_W,
      torsoMinY,
      e.pos.z + HITBOX.LIMB_HALF_W
    );
    if (limbHit && limbHit.t < bestT) {
      bestT = limbHit.t;
      best = {
        entityId: e.id,
        dist: limbHit.t,
        zone: 'limb',
        point: {
          x: origin.x + dir.x * limbHit.t,
          y: origin.y + dir.y * limbHit.t,
          z: origin.z + dir.z * limbHit.t
        }
      };
    }
  }

  return best;
}

export function hasLineOfSight(from: Vec3, to: Vec3, boxes: MapBox[] = MAP_BOXES): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  const hit = raycastMap(from, dir, dist - 0.05, boxes);
  return hit === null;
}
