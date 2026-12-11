import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { EntityState, HitZone } from '../../shared/types.ts';
import { cloneSkinned, loadModel } from '../engine/Models.ts';
import { createMilitaryCamoTextures, type PBRTextureSet } from '../engine/Textures.ts';

const SOLDIER_HEIGHT = 1.8;

let alliedCamoCache: PBRTextureSet | null = null;
let hostileCamoCache: PBRTextureSet | null = null;

function getCamoTextures(isBot: boolean): PBRTextureSet {
  if (isBot) {
    if (!hostileCamoCache) hostileCamoCache = createMilitaryCamoTextures('hostile', 4);
    return hostileCamoCache;
  }
  if (!alliedCamoCache) alliedCamoCache = createMilitaryCamoTextures('allied', 4);
  return alliedCamoCache;
}

const SEG = 12;
const UNIT_SPHERE = new THREE.SphereGeometry(1, SEG, 8);
// The Soldier.glb front already points to -Z (checked by render), so no extra yaw
const SOLDIER_YAW = 0;
// Rifle grips in weaponGroup space (pistol grip, foregrip) and where the weapon rests on the soldier
const GRIP_R = new THREE.Vector3(0, -0.07, 0.08);
const GRIP_L = new THREE.Vector3(0, -0.03, -0.2);
const WEAPON_POS = new THREE.Vector3(0.1, 1.32, -0.18);

// Extra rifles (Quaternius, CC0); the procedural rifle stays as one more variant. Length axis is X in the files.
interface WeaponDef {
  path: string;
  length: number; // meters after scaling
  rotY: number; // makes the muzzle point to -Z
  gripL: number; // foregrip position along the weapon, as a fraction of its length
}
const WEAPON_DEFS: WeaponDef[] = [
  { path: 'models/weapons/assault.glb', length: 0.8, rotY: Math.PI / 2, gripL: 0.2 },
  { path: 'models/weapons/bullpup.glb', length: 0.7, rotY: Math.PI / 2, gripL: 0.2 },
  { path: 'models/weapons/smg.glb', length: 0.5, rotY: Math.PI / 2, gripL: 0.15 },
  { path: 'models/weapons/shotgun.glb', length: 1.0, rotY: Math.PI / 2, gripL: 0.25 },
  { path: 'models/weapons/sniper.glb', length: 1.1, rotY: Math.PI / 2, gripL: 0.22 }
];
const _p = new THREE.Vector3();
const _c = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();

// Rotates `bone` so the segment bone->child points at `target`
function aimBone(bone: THREE.Bone, child: THREE.Bone, target: THREE.Vector3): void {
  bone.getWorldPosition(_p);
  child.getWorldPosition(_c);
  _a.subVectors(_c, _p).normalize();
  _b.subVectors(target, _p).normalize();
  _q.setFromUnitVectors(_a, _b);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  bone.parent!.getWorldQuaternion(_q).invert();
  bone.quaternion.copy(_q.multiply(_wq));
  bone.updateMatrixWorld(true);
}
interface CharacterDef {
  path: string;
  clipPrefix: string;
  arm: (side: 'R' | 'L') => [string, string, string];
  yaw: number;
  tintAmount: number;
}
const mixamoArm = (s: 'R' | 'L'): [string, string, string] => {
  const n = s === 'R' ? 'Right' : 'Left';
  return [`mixamorig${n}Arm`, `mixamorig${n}ForeArm`, `mixamorig${n}Hand`];
};
const quaterniusArm = (s: 'R' | 'L'): [string, string, string] => [`UpperArm${s}`, `LowerArm${s}`, `Wrist${s}`];
// Quaternius models are already colorful, so they only get a light team tint
const CHARACTERS: CharacterDef[] = [
  { path: 'models/soldier.glb', clipPrefix: '', arm: mixamoArm, yaw: SOLDIER_YAW, tintAmount: 0.85 },
  { path: 'models/swat.glb', clipPrefix: 'CharacterArmature|', arm: quaterniusArm, yaw: Math.PI, tintAmount: 0.2 },
  { path: 'models/soldier_q.glb', clipPrefix: 'CharacterArmature|', arm: quaterniusArm, yaw: Math.PI, tintAmount: 0.2 },
  { path: 'models/punk.glb', clipPrefix: 'CharacterArmature|', arm: quaterniusArm, yaw: Math.PI, tintAmount: 0.2 }
];
// One suit color per character; team is still told apart by the visor color
const SOLDIER_COLORS = [0xc02a2a, 0x2f6fc0, 0x2fa04a, 0xd9a21c, 0x8a3fc0, 0xd96a1c, 0x1fb5b5, 0xc03f8a];
const UNIT_HALF_SPHERE = new THREE.SphereGeometry(1, SEG, 8, 0, Math.PI * 2, 0, Math.PI / 2);
// Torso silhouette as (radius, y) around its centre; scaled in x/z for oval section
const TORSO_PROFILE = [
  new THREE.Vector2(0, -0.28),
  new THREE.Vector2(0.15, -0.28),
  new THREE.Vector2(0.19, -0.22),
  new THREE.Vector2(0.18, -0.1),
  new THREE.Vector2(0.165, 0),
  new THREE.Vector2(0.19, 0.12),
  new THREE.Vector2(0.215, 0.22),
  new THREE.Vector2(0.2, 0.28),
  new THREE.Vector2(0, 0.28)
];

function ellipsoid(
  mat: THREE.Material,
  r: [number, number, number],
  p: [number, number, number],
  shadow = false,
  geo: THREE.BufferGeometry = UNIT_SPHERE
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(r[0], r[1], r[2]);
  m.position.set(p[0], p[1], p[2]);
  m.castShadow = shadow;
  return m;
}

export class RemoteAvatar {
  public readonly group = new THREE.Group();
  private readonly upperBodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly weaponGroup = new THREE.Group();
  private readonly goggleMat: THREE.MeshPhysicalMaterial;
  private readonly patchMat: THREE.MeshStandardMaterial;
  private walkCycle = 0;
  private crouchAlpha = 0;
  private wasAlive = true;
  private deathAnimTime = 0;
  private deathFallSign = 1;
  private deathRollSign = 1;
  private hitFlinchTimer = 0;
  private hitFlinchZone: HitZone = 'torso';
  private hitFlinchSide = 1;
  private soldierRoot: THREE.Group | null = null;
  private yaw = SOLDIER_YAW;
  private gunParts: THREE.Object3D[] = [];
  private gripR = GRIP_R;
  private gripL = GRIP_L;
  private weaponZ = WEAPON_POS.z;
  private arms: Array<{ upper: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone; side: 1 | -1 }> = [];
  private mixer: THREE.AnimationMixer | null = null;
  private clips = new Map<string, THREE.AnimationAction>();
  private currentClip: THREE.AnimationAction | null = null;

  constructor(isBot: boolean, colorIndex = 0) {
    const camoTex = getCamoTextures(isBot);

    const bduMat = new THREE.MeshStandardMaterial({
      map: camoTex.map,
      normalMap: camoTex.normalMap,
      roughnessMap: camoTex.roughnessMap,
      metalnessMap: camoTex.metalnessMap,
      roughness: 0.85,
      metalness: 0.06
    });

    const rigColor = isBot ? 0x2a2523 : 0x3b4232;
    const plateCarrierMat = new THREE.MeshStandardMaterial({
      color: rigColor,
      roughness: 0.68,
      metalness: 0.14
    });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c1e,
      roughness: 0.55,
      metalness: 0.18
    });

    const helmetMat = new THREE.MeshStandardMaterial({
      color: isBot ? 0x33363a : 0x45503b,
      roughness: 0.42,
      metalness: 0.35
    });

    const gunMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f24,
      roughness: 0.28,
      metalness: 0.88
    });

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xb98c6e,
      roughness: 0.72,
      metalness: 0.02
    });

    const patchColor = isBot ? 0xd93838 : 0x38bdf8;
    this.patchMat = new THREE.MeshStandardMaterial({
      color: patchColor,
      emissive: patchColor,
      emissiveIntensity: 0.65,
      roughness: 0.4
    });

    this.goggleMat = new THREE.MeshPhysicalMaterial({
      color: isBot ? 0xef4444 : 0x38bdf8,
      emissive: isBot ? 0x991b1b : 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 1.0
    });

    // 1. Articulated Combat Legs + Knee Pads + Boots (pivoted at hip y=0.76, boots sit at y=0)
    const buildLeg = (side: -1 | 1, targetGroup: THREE.Group) => {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.40, SEG), bduMat);
      thigh.position.set(0, -0.20, 0);
      thigh.scale.z = 1.1;
      thigh.castShadow = true;

      const kneePad = ellipsoid(leatherMat, [0.075, 0.06, 0.035], [0, -0.38, -0.09]);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.24, SEG), bduMat);
      shin.position.set(0, -0.50, 0);
      shin.scale.z = 1.07;
      shin.castShadow = true;

      const boot = ellipsoid(leatherMat, [0.085, 0.08, 0.125], [0, -0.68, -0.03], true);
      const toe = ellipsoid(leatherMat, [0.072, 0.05, 0.06], [0, -0.71, -0.12]);

      // Drop-leg tactical holster on right thigh
      if (side === 1) {
        const holster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.12), plateCarrierMat);
        holster.position.set(0.10, -0.22, 0.02);
        targetGroup.add(holster);
      }

      targetGroup.position.set(side * 0.125, 0.76, 0);
      targetGroup.add(thigh, kneePad, shin, boot, toe);
    };

    buildLeg(-1, this.legL);
    buildLeg(1, this.legR);

    // 2. Tactical Belt + Pelvis
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.21, 0.11, SEG), leatherMat);
    belt.position.set(0, 0.77, 0);
    belt.scale.z = 0.6;
    belt.castShadow = true;

    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.03), gunMetalMat);
    beltBuckle.position.set(0, 0.77, -0.14);

    // 3. BDU Jacket Torso + MOLLE Plate Carrier + Ammo Pouches + Hydration Pack
    const torso = new THREE.Mesh(new THREE.LatheGeometry(TORSO_PROFILE, SEG), bduMat);
    torso.position.set(0, 1.09, 0);
    torso.scale.z = 0.58;
    torso.castShadow = true;

    const plateCarrier = new THREE.Mesh(new THREE.LatheGeometry(TORSO_PROFILE, SEG), plateCarrierMat);
    plateCarrier.position.set(0, 1.12, 0);
    plateCarrier.scale.set(1.047, 0.75, 0.674);
    plateCarrier.castShadow = true;

    // 3 Front Magazine Pouches
    for (let i = -1; i <= 1; i++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.055), plateCarrierMat);
      pouch.position.set(i * 0.115, 1.03, -0.165);
      pouch.castShadow = true;
      this.upperBodyPivot.add(pouch);
    }

    // Tactical Backpack
    const backpack = ellipsoid(plateCarrierMat, [0.16, 0.18, 0.07], [0, 1.13, 0.20], true);

    // 4. Shoulder Pauldrons, Sleeved Arms & Gloved Hands
    const buildArm = (side: -1 | 1, armGrp: THREE.Group) => {
      const pauldron = ellipsoid(bduMat, [0.085, 0.09, 0.105], [0, -0.04, 0], true);

      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.09), this.patchMat);
      patch.position.set(side * 0.085, -0.04, 0);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, SEG), bduMat);
      forearm.position.set(0, -0.22, -0.12);
      forearm.rotation.x = -0.95;
      forearm.scale.z = 1.08;
      forearm.castShadow = true;

      const glove = ellipsoid(leatherMat, [0.052, 0.05, 0.056], [0, -0.26, -0.27]);

      armGrp.position.set(side * 0.29, 1.30, 0);
      armGrp.add(pauldron, patch, forearm, glove);
    };
    buildArm(-1, this.armL);
    buildArm(1, this.armR);

    // 5. Head: Balaclava, Skin Eye Slit, FAST Ballistic Helmet, NVG Mount & Goggles
    const balaclava = ellipsoid(leatherMat, [0.12, 0.13, 0.12], [0, 0, 0], true);

    // Skin band as a rounded patch: a flat box would float off the balaclava's curved face
    const faceSlit = ellipsoid(skinMat, [0.1, 0.04, 0.12], [0, 0.02, -0.02]);

    const helmetShell = ellipsoid(helmetMat, [0.15, 0.13, 0.165], [0, 0.04, 0.01], true, UNIT_HALF_SPHERE);

    const helmetRim = ellipsoid(helmetMat, [0.155, 0.025, 0.15], [0, 0.035, 0.03]);

    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), gunMetalMat);
    nvgMount.position.set(0, 0.09, -0.155);

    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.075, 0.06), this.goggleMat);
    goggles.position.set(0, 0.025, -0.13);

    this.headGroup.position.set(0, 1.56, 0);
    this.headGroup.add(balaclava, faceSlit, helmetShell, helmetRim, nvgMount, goggles);

    // 6. Multi-Part Military Assault Rifle
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.44), gunMetalMat);
    const gunBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.30, 8),
      gunMetalMat
    );
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, 0.01, -0.34);

    const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.14, 0.065), leatherMat);
    gunMag.position.set(0, -0.09, -0.06);
    gunMag.rotation.x = 0.2;

    const gunOptic = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.10), gunMetalMat);
    gunOptic.position.set(0, 0.065, 0.02);

    this.weaponGroup.position.set(0.14, 1.07, -0.34);
    this.gunParts = [gunBody, gunBarrel, gunMag, gunOptic];
    this.weaponGroup.add(...this.gunParts);

    this.upperBodyPivot.add(
      belt,
      beltBuckle,
      torso,
      plateCarrier,
      backpack,
      this.armL,
      this.armR,
      this.headGroup
    );
    // Kept outside the procedural body so the weapon stays visible when the soldier model replaces it
    this.group.add(this.legL, this.legR, this.upperBodyPivot, this.weaponGroup);

    // Index past the list keeps the original procedural rifle
    const weaponDef = WEAPON_DEFS[colorIndex % (WEAPON_DEFS.length + 1)];
    if (weaponDef) {
      loadModel(weaponDef.path)
        .then((gltf) => this.attachWeapon(gltf, weaponDef))
        .catch(() => {
          // Keep the procedural rifle when the model fails to load
        });
    }
    const def = CHARACTERS[colorIndex % CHARACTERS.length];
    loadModel(def.path)
      .then((gltf) => this.attachSoldier(gltf, isBot, colorIndex, def))
      .catch(() => {
        // Keep the procedural avatar when the model fails to load
      });
  }

  private attachWeapon(gltf: GLTF, def: WeaponDef): void {
    const model = cloneSkinned(gltf.scene);
    model.rotation.y = def.rotY;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const k = def.length / Math.max(size.x, size.y, size.z);
    const holder = new THREE.Group();
    holder.add(model);
    model.scale.setScalar(k);
    // Centered on the weapon group origin
    model.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-k));
    model.traverse((o) => {
      o.castShadow = true;
    });
    this.weaponGroup.add(holder);
    for (const part of this.gunParts) part.visible = false;
    const L = def.length;
    this.gripR = new THREE.Vector3(0, -0.09 * L, 0.12 * L);
    this.gripL = new THREE.Vector3(0, -0.03 * L, -def.gripL * L);
    this.weaponZ = 0.15 - L / 2; // stock near the shoulder
  }

  private attachSoldier(gltf: GLTF, isBot: boolean, colorIndex: number, def: CharacterDef): void {
    const model = cloneSkinned(gltf.scene);
    // precise=true: skinned bind-pose bounds are ~0.004 m tall, which blows the scale up 400x
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model, true);
    const scale = SOLDIER_HEIGHT / (bounds.max.y - bounds.min.y);
    model.scale.setScalar(scale);
    model.position.y = -bounds.min.y * scale;

    const teamTint = new THREE.Color(
      def.tintAmount > 0.5
        ? SOLDIER_COLORS[Math.floor(colorIndex / CHARACTERS.length) % SOLDIER_COLORS.length]
        : isBot
          ? 0xc02a2a
          : 0x2f6fc0
    );
    const visorColor = isBot ? 0xef4444 : 0x38bdf8;
    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.frustumCulled = false; // bind-pose bounds are unreliable for skinned meshes
      // Own material per avatar so the team tint does not leak into other clones
      const mat = (obj.material as THREE.MeshStandardMaterial).clone();
      obj.material = mat;
      if (obj.name.includes('visor')) {
        mat.emissive.set(visorColor);
      } else {
        mat.color.lerp(teamTint, def.tintAmount); // partial tint keeps the model readable
      }
    });

    this.soldierRoot = new THREE.Group();
    this.soldierRoot.rotation.y = def.yaw;
    this.yaw = def.yaw;
    this.soldierRoot.add(model);
    this.group.add(this.soldierRoot);

    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) {
      this.clips.set(clip.name.replace(def.clipPrefix, ''), this.mixer.clipAction(clip));
    }
    this.playClip('Idle');

    for (const side of [1, -1] as const) {
      const [upperName, foreName, handName] = def.arm(side === 1 ? 'R' : 'L');
      const upper = model.getObjectByName(upperName);
      const fore = model.getObjectByName(foreName);
      const hand = model.getObjectByName(handName);
      if (upper && fore && hand) {
        this.arms.push({ upper: upper as THREE.Bone, fore: fore as THREE.Bone, hand: hand as THREE.Bone, side });
      }
    }

    this.legL.visible = false;
    this.legR.visible = false;
    this.upperBodyPivot.visible = false;
  }

  // Two-bone IK: both hands reach the rifle grips so the weapon is held, not floating
  private holdWeapon(): void {
    this.group.updateMatrixWorld(true);
    for (const { upper, fore, hand, side } of this.arms) {
      const grip = this.weaponGroup.localToWorld((side === 1 ? this.gripR : this.gripL).clone());
      const s = upper.getWorldPosition(new THREE.Vector3());
      const l1 = s.distanceTo(fore.getWorldPosition(_c));
      const l2 = _c.distanceTo(hand.getWorldPosition(_p));
      const toGrip = grip.clone().sub(s);
      const d = THREE.MathUtils.clamp(toGrip.length(), 0.05, (l1 + l2) * 0.999);
      toGrip.normalize();
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(l1 * l1 - along * along, 0));
      // Elbow bends down and outwards
      const pole = new THREE.Vector3(side * 0.6, -1, 0.2).applyQuaternion(this.group.quaternion);
      pole.addScaledVector(toGrip, -pole.dot(toGrip)).normalize();
      const elbow = s.clone().addScaledVector(toGrip, along).addScaledVector(pole, h);
      aimBone(upper, fore, elbow);
      aimBone(fore, hand, grip);
    }
  }

  private playClip(name: string): void {
    const next = this.clips.get(name);
    if (!next || next === this.currentClip) return;
    next.reset().play();
    this.currentClip?.crossFadeTo(next, 0.2, false);
    this.currentClip = next;
  }

  public triggerHitFlinch(zone: HitZone): void {
    this.hitFlinchTimer = 0.22;
    this.hitFlinchZone = zone;
    this.hitFlinchSide = Math.random() < 0.5 ? -1 : 1;
  }

  public applyState(state: EntityState, dt: number): void {
    if (state.alive) this.mixer?.update(dt); // dead soldiers keep their last pose
    if (!state.alive) {
      if (this.wasAlive) {
        this.wasAlive = false;
        this.deathAnimTime = 0;
        this.deathFallSign = Math.random() < 0.72 ? 1 : -1;
        this.deathRollSign = Math.random() < 0.5 ? -1 : 1;
        this.goggleMat.emissiveIntensity = 0.05;
        this.patchMat.emissiveIntensity = 0.05;
      }

      this.deathAnimTime += dt;
      if (this.deathAnimTime > 3.2) {
        this.group.visible = false;
        return;
      }

      this.group.visible = true;
      const rawT = Math.min(1, this.deathAnimTime / 0.46);
      // Gravity-accelerated collapse with subtle floor settle bounce
      const fallT =
        rawT < 0.82
          ? Math.pow(rawT / 0.82, 2.1)
          : 1 - Math.sin(((rawT - 0.82) / 0.18) * Math.PI) * 0.05;

      this.group.position.set(state.pos.x, state.pos.y + fallT * 0.16, state.pos.z);
      this.group.rotation.y = state.yaw;
      this.group.rotation.x = this.deathFallSign * fallT * (Math.PI * 0.47);
      this.group.rotation.z = this.deathRollSign * fallT * 0.24;

      this.upperBodyPivot.position.y = -this.crouchAlpha * 0.44 * (1 - fallT);
      this.legL.position.y = 0.76 - this.crouchAlpha * 0.24 * (1 - fallT);
      this.legR.position.y = 0.76 - this.crouchAlpha * 0.24 * (1 - fallT);
      this.legL.rotation.x = fallT * 0.22;
      this.legR.rotation.x = -fallT * 0.14;
      this.legL.rotation.z = -fallT * 0.14;
      this.legR.rotation.z = fallT * 0.16;

      this.armL.rotation.x = fallT * 0.55;
      this.armR.rotation.x = fallT * 0.45;
      this.armL.rotation.z = -fallT * 0.65;
      this.armR.rotation.z = fallT * 0.7;

      this.headGroup.rotation.x = -this.deathFallSign * fallT * 0.32;
      this.weaponGroup.position.set(
        0.14 + fallT * 0.22,
        1.07 - fallT * 0.15,
        -0.34 - fallT * 0.08
      );
      this.weaponGroup.rotation.z = fallT * 0.85;
      return;
    }

    if (!this.wasAlive) {
      this.wasAlive = true;
      this.deathAnimTime = 0;
      this.hitFlinchTimer = 0;
      this.group.rotation.x = 0;
      this.group.rotation.z = 0;
      this.upperBodyPivot.rotation.set(0, 0, 0);
      this.headGroup.rotation.set(0, 0, 0);
      this.legL.rotation.set(0, 0, 0);
      this.legR.rotation.set(0, 0, 0);
      this.armL.rotation.set(0, 0, 0);
      this.armR.rotation.set(0, 0, 0);
      this.weaponGroup.position.set(0.14, 1.07, -0.34);
      this.weaponGroup.rotation.set(0, 0, 0);
      this.goggleMat.emissiveIntensity = 0.85;
      this.patchMat.emissiveIntensity = 0.65;
    }

    this.group.visible = true;
    this.group.position.set(state.pos.x, state.pos.y, state.pos.z);
    this.group.rotation.y = state.yaw;
    this.group.rotation.x = 0;
    this.group.rotation.z = 0;

    // Realistic crouch posture: bend legs and lower torso instead of squashing geometry
    const targetCrouch = state.crouching ? 1 : 0;
    this.crouchAlpha = THREE.MathUtils.damp(this.crouchAlpha, targetCrouch, 14, dt);

    let flinch = 0;
    if (this.hitFlinchTimer > 0) {
      flinch = Math.sin((this.hitFlinchTimer / 0.22) * Math.PI);
      this.hitFlinchTimer = Math.max(0, this.hitFlinchTimer - dt);
    }

    const headKick = this.hitFlinchZone === 'head' ? 0.52 : 0.16;
    const torsoKick = this.hitFlinchZone === 'head' ? 0.18 : 0.26;
    this.upperBodyPivot.position.y = -this.crouchAlpha * 0.44;
    this.upperBodyPivot.rotation.x = flinch * torsoKick;
    this.upperBodyPivot.rotation.z = this.hitFlinchSide * flinch * 0.16;
    this.legL.position.y = 0.76 - this.crouchAlpha * 0.24;
    this.legR.position.y = 0.76 - this.crouchAlpha * 0.24;
    if (this.soldierRoot) {
      this.weaponGroup.position.set(WEAPON_POS.x, WEAPON_POS.y * (1 - this.crouchAlpha * 0.15), this.weaponZ);
    } else {
      this.weaponGroup.position.y = 1.07 - this.crouchAlpha * 0.44;
    }

    if (this.soldierRoot) {
      this.soldierRoot.rotation.set(flinch * torsoKick, this.yaw, this.hitFlinchSide * flinch * 0.16);
      this.soldierRoot.scale.y = 1 - this.crouchAlpha * 0.15;
    }

    this.headGroup.rotation.x = state.pitch * 0.72 + flinch * headKick;
    this.headGroup.rotation.z =
      this.hitFlinchZone === 'head' ? this.hitFlinchSide * flinch * 0.28 : 0;
    this.weaponGroup.rotation.x = state.pitch * 0.72 + flinch * 0.14;
    this.patchMat.emissiveIntensity = 0.65 + flinch * 1.8;
    this.holdWeapon();

    const speed = Math.hypot(state.vel.x, state.vel.z);
    this.playClip(speed < 0.3 ? 'Idle' : speed < 3.5 ? 'Walk' : 'Run');
    if (speed > 0.3 && state.grounded) {
      this.walkCycle += dt * speed * 1.9;
      const swing = Math.sin(this.walkCycle) * 0.48;
      this.legL.rotation.x = swing - this.crouchAlpha * 0.35;
      this.legR.rotation.x = -swing - this.crouchAlpha * 0.35;
      this.armL.rotation.x = -swing * 0.15 + flinch * 0.22;
      this.armR.rotation.x = swing * 0.15 + flinch * 0.22;
    } else {
      this.legL.rotation.x = THREE.MathUtils.damp(
        this.legL.rotation.x,
        -this.crouchAlpha * 0.4,
        12,
        dt
      );
      this.legR.rotation.x = THREE.MathUtils.damp(
        this.legR.rotation.x,
        -this.crouchAlpha * 0.4,
        12,
        dt
      );
      this.armL.rotation.x = THREE.MathUtils.damp(this.armL.rotation.x, flinch * 0.22, 12, dt);
      this.armR.rotation.x = THREE.MathUtils.damp(this.armR.rotation.x, flinch * 0.22, 12, dt);
    }
  }
}
