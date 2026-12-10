import * as THREE from 'three';
import type { EntityState, HitZone } from '../../shared/types.ts';
import { createMilitaryCamoTextures, type PBRTextureSet } from '../engine/Textures.ts';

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

  constructor(isBot: boolean) {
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
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.40, 0.19), bduMat);
      thigh.position.set(0, -0.20, 0);
      thigh.castShadow = true;

      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.06), leatherMat);
      kneePad.position.set(0, -0.38, -0.09);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.24, 0.165), bduMat);
      shin.position.set(0, -0.50, 0);
      shin.castShadow = true;

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.16, 0.25), leatherMat);
      boot.position.set(0, -0.68, -0.03);
      boot.castShadow = true;

      // Drop-leg tactical holster on right thigh
      if (side === 1) {
        const holster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.12), plateCarrierMat);
        holster.position.set(0.10, -0.22, 0.02);
        targetGroup.add(holster);
      }

      targetGroup.position.set(side * 0.125, 0.76, 0);
      targetGroup.add(thigh, kneePad, shin, boot);
    };

    buildLeg(-1, this.legL);
    buildLeg(1, this.legR);

    // 2. Tactical Belt + Pelvis
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.27), leatherMat);
    belt.position.set(0, 0.77, 0);
    belt.castShadow = true;

    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.03), gunMetalMat);
    beltBuckle.position.set(0, 0.77, -0.14);

    // 3. BDU Jacket Torso + MOLLE Plate Carrier + Ammo Pouches + Hydration Pack
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.56, 0.25), bduMat);
    torso.position.set(0, 1.09, 0);
    torso.castShadow = true;

    const plateCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.29), plateCarrierMat);
    plateCarrier.position.set(0, 1.12, 0);
    plateCarrier.castShadow = true;

    // 3 Front Magazine Pouches
    for (let i = -1; i <= 1; i++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.055), plateCarrierMat);
      pouch.position.set(i * 0.115, 1.03, -0.165);
      pouch.castShadow = true;
      this.upperBodyPivot.add(pouch);
    }

    // Tactical Backpack
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.14), plateCarrierMat);
    backpack.position.set(0, 1.13, 0.20);
    backpack.castShadow = true;

    // 4. Shoulder Pauldrons, Sleeved Arms & Gloved Hands
    const buildArm = (side: -1 | 1, armGrp: THREE.Group) => {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.21), bduMat);
      pauldron.position.set(0, -0.04, 0);
      pauldron.castShadow = true;

      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.09), this.patchMat);
      patch.position.set(side * 0.085, -0.04, 0);

      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.28, 0.13), bduMat);
      forearm.position.set(0, -0.22, -0.12);
      forearm.rotation.x = -0.95;
      forearm.castShadow = true;

      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.11), leatherMat);
      glove.position.set(0, -0.26, -0.27);

      armGrp.position.set(side * 0.29, 1.30, 0);
      armGrp.add(pauldron, patch, forearm, glove);
    };
    buildArm(-1, this.armL);
    buildArm(1, this.armR);

    // 5. Head: Balaclava, Skin Eye Slit, FAST Ballistic Helmet, NVG Mount & Goggles
    const balaclava = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), leatherMat);
    balaclava.castShadow = true;

    const faceSlit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.03), skinMat);
    faceSlit.position.set(0, 0.02, -0.115);

    const helmetShell = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.16, 0.31), helmetMat);
    helmetShell.position.set(0, 0.09, 0.01);
    helmetShell.castShadow = true;

    const helmetRim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.28), helmetMat);
    helmetRim.position.set(0, 0.03, 0.03);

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
    this.weaponGroup.add(gunBody, gunBarrel, gunMag, gunOptic);

    this.upperBodyPivot.add(
      belt,
      beltBuckle,
      torso,
      plateCarrier,
      backpack,
      this.armL,
      this.armR,
      this.headGroup,
      this.weaponGroup
    );
    this.group.add(this.legL, this.legR, this.upperBodyPivot);
  }

  public triggerHitFlinch(zone: HitZone): void {
    this.hitFlinchTimer = 0.22;
    this.hitFlinchZone = zone;
    this.hitFlinchSide = Math.random() < 0.5 ? -1 : 1;
  }

  public applyState(state: EntityState, dt: number): void {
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

    this.headGroup.rotation.x = state.pitch * 0.72 + flinch * headKick;
    this.headGroup.rotation.z =
      this.hitFlinchZone === 'head' ? this.hitFlinchSide * flinch * 0.28 : 0;
    this.weaponGroup.rotation.x = state.pitch * 0.72 + flinch * 0.14;
    this.patchMat.emissiveIntensity = 0.65 + flinch * 1.8;

    const speed = Math.hypot(state.vel.x, state.vel.z);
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
