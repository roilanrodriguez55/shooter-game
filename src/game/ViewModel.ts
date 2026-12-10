import * as THREE from 'three';
import { BASE_FOV, WEAPONS } from '../../shared/constants.ts';
import type { Vec3, WeaponId } from '../../shared/types.ts';

const _muzzleWorld = new THREE.Vector3();
const _shoulderLocal = new THREE.Vector3(-0.24, -0.23, 0.34);
const _armDir = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _leftHandTarget = new THREE.Vector3();
const _rightShoulderLocal = new THREE.Vector3(0.2, -0.24, 0.35);
const _rightHandPos = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export class ViewModel {
  private readonly root = new THREE.Group();
  private readonly rifleGroup = new THREE.Group();
  private readonly pistolGroup = new THREE.Group();
  private readonly rifleMuzzle = new THREE.Object3D();
  private readonly pistolMuzzle = new THREE.Object3D();
  private readonly flashGroup = new THREE.Group();
  private readonly flashMat: THREE.MeshBasicMaterial;
  private readonly flashCoreMat: THREE.MeshBasicMaterial;
  private readonly rifleMag: THREE.Mesh;
  private readonly rifleBolt: THREE.Mesh;
  private readonly pistolMag: THREE.Mesh;
  private readonly pistolSlide: THREE.Mesh;
  private readonly leftHandGroup = new THREE.Group();
  private readonly leftForearmPivot = new THREE.Group();
  private readonly rightHandGroup = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();

  private bobPhase = 0;
  private adsAlpha = 0;
  private sprintAlpha = 0;
  private recoilZ = 0;
  private recoilPitch = 0;
  private recoilRoll = 0;
  private flashTimer = 0;
  private fireStanceTimer = 0;
  private swayYaw = 0;
  private swayPitch = 0;
  private prevCamYaw = 0;
  private prevCamPitch = 0;
  private hasPrevCamAngles = false;
  private strafeTilt = 0;
  private landDip = 0;
  private damageFlinch = 0;
  private activeWeapon: WeaponId = 'rifle';

  constructor(camera: THREE.PerspectiveCamera) {
    camera.add(this.root);

    const gunMetal = new THREE.MeshStandardMaterial({
      color: 0x222830,
      roughness: 0.28,
      metalness: 0.9
    });
    const brushedSteel = new THREE.MeshStandardMaterial({
      color: 0x525c66,
      roughness: 0.22,
      metalness: 0.95
    });
    const polymer = new THREE.MeshStandardMaterial({
      color: 0x131619,
      roughness: 0.82,
      metalness: 0.1
    });
    const anodizedAccent = new THREE.MeshStandardMaterial({
      color: 0x3b4958,
      roughness: 0.42,
      metalness: 0.72
    });

    // Multi-part M41 Tactical Rifle (9 parts across silhouette + details)
    const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.056, 0.36), gunMetal);
    rUpper.position.set(0, 0.012, -0.02);

    const rLower = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.28), polymer);
    rLower.position.set(0, -0.028, 0.01);

    const rHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.062, 0.25), anodizedAccent);
    rHandguard.position.set(0, 0.008, -0.25);

    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 10), brushedSteel);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.014, -0.38);

    const rSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10), gunMetal);
    rSuppressor.rotation.x = Math.PI / 2;
    rSuppressor.position.set(0, 0.014, -0.53);

    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.15, 0.068), polymer);
    rMag.position.set(0, -0.095, -0.05);
    rMag.rotation.x = 0.22;
    const brassCartridgeMat = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.25,
      metalness: 0.9
    });
    const rMagTopRound = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.044, 8),
      brassCartridgeMat
    );
    rMagTopRound.rotation.x = Math.PI / 2;
    rMagTopRound.position.set(0, 0.077, -0.004);
    rMag.add(rMagTopRound);
    this.rifleMag = rMag;

    const rBolt = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.075), brushedSteel);
    rBolt.position.set(0.032, 0.02, 0.02);
    this.rifleBolt = rBolt;

    const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.048), polymer);
    rGrip.position.set(0, -0.078, 0.09);
    rGrip.rotation.x = -0.3;

    // Open Holographic / Reflex Sight (clear window so ADS never blocks target view)
    const rOpticBase = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.075), gunMetal);
    rOpticBase.position.set(0, 0.044, 0.01);

    const rOpticLeft = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.038, 0.056), gunMetal);
    rOpticLeft.position.set(-0.021, 0.068, 0.01);

    const rOpticRight = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.038, 0.056), gunMetal);
    rOpticRight.position.set(0.021, 0.068, 0.01);

    const rOpticTop = new THREE.Mesh(new THREE.BoxGeometry(0.0475, 0.0055, 0.056), gunMetal);
    rOpticTop.position.set(0, 0.088, 0.01);

    const rOpticGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.036, 0.036),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    rOpticGlass.position.set(0, 0.068, 0.01);

    const rDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.002, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    rDot.position.set(0, 0.068, 0.01);

    this.rifleMuzzle.position.set(0, 0.014, -0.58);
    this.rifleGroup.add(
      rUpper,
      rLower,
      rHandguard,
      rBarrel,
      rSuppressor,
      rMag,
      rBolt,
      rGrip,
      rOpticBase,
      rOpticLeft,
      rOpticRight,
      rOpticTop,
      rOpticGlass,
      rDot,
      this.rifleMuzzle
    );
    this.root.add(this.rifleGroup);

    // Multi-part P9 Tactical Sidearm (9 parts with open 3-dot iron sights)
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.046, 0.24), brushedSteel);
    pSlide.position.set(0, 0.022, -0.06);
    this.pistolSlide = pSlide;

    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.21), polymer);
    pFrame.position.set(0, -0.012, -0.05);

    const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 8), gunMetal);
    pBarrel.rotation.x = Math.PI / 2;
    pBarrel.position.set(0, 0.02, -0.19);

    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.055), polymer);
    pGrip.position.set(0, -0.075, 0.025);
    pGrip.rotation.x = -0.24;

    const pMagBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.054), anodizedAccent);
    pMagBase.position.set(0, -0.115, 0.034);
    pMagBase.rotation.x = -0.24;
    this.pistolMag = pMagBase;

    const pSightFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.008, 0.006),
      new THREE.MeshBasicMaterial({ color: 0x4dff88 })
    );
    pSightFront.position.set(0, 0.049, -0.165);

    const pSightRearL = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.008, 0.008),
      new THREE.MeshBasicMaterial({ color: 0xcbe4d5 })
    );
    pSightRearL.position.set(-0.011, 0.049, 0.045);

    const pSightRearR = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.008, 0.008),
      new THREE.MeshBasicMaterial({ color: 0xcbe4d5 })
    );
    pSightRearR.position.set(0.011, 0.049, 0.045);

    const pLightModule = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.065), gunMetal);
    pLightModule.position.set(0, -0.028, -0.12);

    this.pistolMuzzle.position.set(0, 0.02, -0.22);
    this.pistolGroup.add(
      pSlide,
      pFrame,
      pBarrel,
      pGrip,
      pMagBase,
      pSightFront,
      pSightRearL,
      pSightRearR,
      pLightModule,
      this.pistolMuzzle
    );
    this.pistolGroup.visible = false;
    this.root.add(this.pistolGroup);

    // Tactical first-person hands & sleeves (match military uniform palette)
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x3b4736,
      roughness: 0.86,
      metalness: 0.04
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x1c2127,
      roughness: 0.72,
      metalness: 0.12
    });
    const knuckleMat = new THREE.MeshStandardMaterial({
      color: 0x2d353e,
      roughness: 0.52,
      metalness: 0.28
    });

    const buildGlovedHand = (mirrorSign: number): THREE.Group => {
      const hand = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.056), gloveMat);
      const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.022), knuckleMat);
      knuckles.position.set(0, 0.016, -0.012);
      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.028), gloveMat);
      fingers.position.set(mirrorSign * 0.012, -0.014, -0.014);
      fingers.rotation.z = mirrorSign * 0.45;
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.036), knuckleMat);
      thumb.position.set(-mirrorSign * 0.024, 0.014, 0.006);
      thumb.rotation.y = mirrorSign * 0.35;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.032, 10), knuckleMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0, 0.038);
      hand.add(palm, knuckles, fingers, thumb, cuff);
      return hand;
    };

    const buildForearm = (): THREE.Group => {
      const pivot = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.44, 10), sleeveMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, 0, 0.24);
      pivot.add(arm);
      return pivot;
    };

    this.leftHandGroup.add(buildGlovedHand(-1));
    this.leftForearmPivot.add(buildForearm());
    this.rightHandGroup.add(buildGlovedHand(1));
    this.rightForearmPivot.add(buildForearm());
    this.root.add(
      this.leftHandGroup,
      this.leftForearmPivot,
      this.rightHandGroup,
      this.rightForearmPivot
    );

    // Compact radial muzzle flash (additive & transparent so ADS sight stays crystal clear)
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xff9b38,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.flashCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffe09a,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const finGeo = new THREE.PlaneGeometry(0.09, 0.042);
    const fin1 = new THREE.Mesh(finGeo, this.flashMat);
    const fin2 = new THREE.Mesh(finGeo, this.flashMat);
    fin2.rotation.z = Math.PI / 3;
    const fin3 = new THREE.Mesh(finGeo, this.flashMat);
    fin3.rotation.z = -Math.PI / 3;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.085, 8), this.flashCoreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.z = -0.045;
    this.flashGroup.add(fin1, fin2, fin3, core);
    this.flashGroup.visible = false;
    this.root.add(this.flashGroup);
  }

  public triggerFire(): void {
    const spec = WEAPONS[this.activeWeapon];
    this.recoilZ = Math.min(0.09, this.recoilZ + (this.activeWeapon === 'rifle' ? 0.038 : 0.052));
    this.recoilPitch = Math.min(0.18, this.recoilPitch + spec.recoilPitch * 2.2);
    this.recoilRoll =
      (Math.random() * 2 - 1) * (this.activeWeapon === 'rifle' ? 0.042 : 0.062);
    this.flashTimer = 0.042;
    this.fireStanceTimer = 0.42;
  }

  public triggerLand(strength: number): void {
    this.landDip = Math.min(0.068, Math.max(this.landDip, strength * 0.058));
  }

  public triggerDamageFlinch(): void {
    this.damageFlinch = 1;
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public getWorldMuzzlePosition(): Vec3 {
    const target = this.activeWeapon === 'rifle' ? this.rifleMuzzle : this.pistolMuzzle;
    target.getWorldPosition(_muzzleWorld);
    return { x: _muzzleWorld.x, y: _muzzleWorld.y, z: _muzzleWorld.z };
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    weaponId: WeaponId,
    ads: boolean,
    sprinting: boolean,
    horizSpeed: number,
    grounded: boolean,
    reloading: boolean,
    reloadProgress: number,
    equipTimer: number,
    firing = false,
    strafeInput = 0
  ): void {
    if (this.activeWeapon !== weaponId) {
      this.activeWeapon = weaponId;
      this.rifleGroup.visible = weaponId === 'rifle';
      this.pistolGroup.visible = weaponId === 'pistol';
    }

    const spec = WEAPONS[weaponId];

    this.fireStanceTimer = Math.max(0, this.fireStanceTimer - dt);
    const firingActive = firing || this.fireStanceTimer > 0;

    const adsTarget = ads && !reloading && equipTimer <= 0 ? 1 : 0;
    this.adsAlpha = THREE.MathUtils.damp(this.adsAlpha, adsTarget, 14, dt);

    const sprintTarget =
      sprinting && !firingActive && horizSpeed > 1.2 && !reloading && this.adsAlpha < 0.2 ? 1 : 0;
    this.sprintAlpha = THREE.MathUtils.damp(
      this.sprintAlpha,
      sprintTarget,
      sprintTarget === 0 && firingActive ? 26 : 10,
      dt
    );

    const sprintFovBoost = 4.2 * this.sprintAlpha * (1 - this.adsAlpha);
    const targetFov = BASE_FOV + sprintFovBoost + (spec.adsFov - BASE_FOV) * this.adsAlpha;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 13, dt);
      camera.updateProjectionMatrix();
    }

    // Look-turn inertia sway (lags slightly behind camera rotation, suppressed in ADS)
    _camEuler.setFromQuaternion(camera.quaternion);
    if (!this.hasPrevCamAngles) {
      this.prevCamYaw = _camEuler.y;
      this.prevCamPitch = _camEuler.x;
      this.hasPrevCamAngles = true;
    }
    let dYaw = _camEuler.y - this.prevCamYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = _camEuler.x - this.prevCamPitch;
    this.prevCamYaw = _camEuler.y;
    this.prevCamPitch = _camEuler.x;

    const swayScale = 1 - this.adsAlpha * 0.78;
    const targetSwayYaw = THREE.MathUtils.clamp(-dYaw * 1.15, -0.05, 0.05) * swayScale;
    const targetSwayPitch = THREE.MathUtils.clamp(-dPitch * 1.15, -0.04, 0.04) * swayScale;
    this.swayYaw = THREE.MathUtils.damp(this.swayYaw, targetSwayYaw, 11, dt);
    this.swayPitch = THREE.MathUtils.damp(this.swayPitch, targetSwayPitch, 11, dt);
    this.strafeTilt = THREE.MathUtils.damp(
      this.strafeTilt,
      strafeInput * (1 - this.adsAlpha * 0.72),
      10,
      dt
    );
    this.landDip = THREE.MathUtils.damp(this.landDip, 0, 12, dt);
    this.damageFlinch = THREE.MathUtils.damp(this.damageFlinch, 0, 14, dt);

    if (grounded && horizSpeed > 0.5) {
      // Stride cadence synchronized to 0.31s sprint footsteps (2 steps = full L-R cycle)
      this.bobPhase += dt * (sprinting ? 20.2 : 10.4);
    } else {
      this.bobPhase += dt * 1.6;
    }

    const moveFactor = Math.min(1, horizSpeed / 9.5) * (1 - this.adsAlpha * 0.8);
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.015 * moveFactor;
    const bobY = Math.abs(Math.sin(this.bobPhase * 0.5)) * -0.016 * moveFactor;

    this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 16, dt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    this.recoilRoll = THREE.MathUtils.damp(this.recoilRoll, 0, 15, dt);

    const hipX = weaponId === 'rifle' ? 0.22 : 0.19;
    const hipY = weaponId === 'rifle' ? -0.21 : -0.18;
    const hipZ = weaponId === 'rifle' ? -0.4 : -0.36;

    const adsX = 0;
    const adsY = weaponId === 'rifle' ? -0.068 : -0.05;
    const adsZ = weaponId === 'rifle' ? -0.26 : -0.28;

    let posX = hipX + (adsX - hipX) * this.adsAlpha + bobX + this.swayYaw * 0.32 - this.strafeTilt * 0.01;
    let posY =
      hipY +
      (adsY - hipY) * this.adsAlpha +
      bobY +
      this.swayPitch * 0.28 -
      this.landDip -
      this.damageFlinch * 0.022;
    let posZ = hipZ + (adsZ - hipZ) * this.adsAlpha + this.recoilZ;

    let rotX = this.recoilPitch + this.swayPitch * 0.55 - this.landDip * 1.35;
    let rotY = this.swayYaw * 0.72;
    let rotZ = this.recoilRoll - this.strafeTilt * 0.055 + this.damageFlinch * 0.12;

    // Pronounced tactical cross-chest sprint carry swing (feels clearly carried at speed)
    if (this.sprintAlpha > 0.01) {
      const carrySwing = Math.sin(this.bobPhase * 0.5);
      const carryCounter = Math.cos(this.bobPhase * 0.5);
      const carryPump = Math.sin(this.bobPhase);
      posX += this.sprintAlpha * (-0.072 + carrySwing * 0.118);
      posY += this.sprintAlpha * (-0.048 - Math.abs(carrySwing) * 0.036 + carryPump * 0.014);
      posZ += this.sprintAlpha * (0.022 + carryCounter * 0.024);
      rotY += this.sprintAlpha * (0.58 + carrySwing * 0.15);
      rotX += this.sprintAlpha * (-0.15 + Math.abs(carrySwing) * 0.085);
      rotZ += this.sprintAlpha * (0.22 + carrySwing * 0.21);
    }

    // Default hand anchors (under handguard / pistol support grip)
    if (weaponId === 'rifle') {
      _leftHandTarget.set(-0.012, -0.028, -0.235);
      _rightHandPos.set(0.002, -0.072, 0.086);
    } else {
      _leftHandTarget.set(-0.01, -0.074, 0.014);
      _rightHandPos.set(0.002, -0.072, 0.024);
    }

    let leftHandRotZ = weaponId === 'rifle' ? -0.25 : 0.12;
    let leftHandRotX = 0;

    // Complete 5-phase 3D reload choreography: tilt into frame, pull mag, insert fresh mag, rack bolt/slide
    if (reloading) {
      const p = Math.max(0, Math.min(1, reloadProgress));
      const smooth = (t: number) => t * t * (3 - 2 * t);
      const tiltEnvelope =
        p < 0.14
          ? smooth(p / 0.14)
          : p > 0.86
            ? smooth((1 - p) / 0.14)
            : 1;

      // Bring weapon closer to center-left & higher so magwell & bolt are fully visible inside viewport
      const targetReloadX = weaponId === 'rifle' ? 0.095 : 0.075;
      const targetReloadY = weaponId === 'rifle' ? -0.115 : -0.095;
      const targetReloadZ = weaponId === 'rifle' ? -0.35 : -0.31;
      posX += (targetReloadX - posX) * tiltEnvelope;
      posY += (targetReloadY - posY) * tiltEnvelope;
      posZ += (targetReloadZ - posZ) * tiltEnvelope;

      // Magazine vertical travel & side extraction offset
      let magDrop = 0;
      if (p >= 0.18 && p < 0.38) {
        magDrop = smooth((p - 0.18) / 0.2);
      } else if (p >= 0.38 && p < 0.46) {
        magDrop = 1;
      } else if (p >= 0.46 && p < 0.65) {
        magDrop = 1 - Math.pow((p - 0.46) / 0.19, 1.45);
      }

      const seatJolt =
        p >= 0.63 && p < 0.71 ? Math.sin(((p - 0.63) / 0.08) * Math.PI) : 0;

      let rackPull = 0;
      if (p >= 0.72 && p < 0.87) {
        rackPull = Math.sin(((p - 0.72) / 0.15) * Math.PI);
      }

      // Brief swap window at bottom of travel
      const magHidden = p >= 0.39 && p <= 0.45;

      rotX += tiltEnvelope * 0.22 - seatJolt * 0.07 - rackPull * 0.09;
      rotY += tiltEnvelope * 0.42 - rackPull * 0.1;
      rotZ += tiltEnvelope * 0.46 - seatJolt * 0.09;
      posY += seatJolt * 0.022;
      posZ += rackPull * 0.032;

      if (weaponId === 'rifle') {
        const magX = -magDrop * 0.045;
        const magY = -0.095 - magDrop * 0.17;
        const magZ = -0.05 - magDrop * 0.04;
        this.rifleMag.visible = !magHidden;
        this.rifleMag.position.set(magX, magY, magZ);
        this.rifleMag.rotation.set(0.22 + magDrop * 0.25, 0, magDrop * 0.18);
        this.rifleBolt.position.z = 0.02 + rackPull * 0.068;

        // Choreograph left hand across handguard -> magwell -> swap -> mag seat -> charging handle -> handguard
        if (p < 0.18) {
          const t = smooth(p / 0.18);
          _leftHandTarget.lerp(new THREE.Vector3(-0.01, -0.105, -0.055), t);
          leftHandRotZ = -0.25 + t * 0.35;
        } else if (p < 0.66) {
          _leftHandTarget.set(magX - 0.015, magY - 0.015, magZ - 0.005);
          leftHandRotZ = 0.15;
          leftHandRotX = 0.18;
        } else if (p < 0.74) {
          const t = smooth((p - 0.66) / 0.08);
          _leftHandTarget.set(
            THREE.MathUtils.lerp(-0.015, 0.038, t),
            THREE.MathUtils.lerp(-0.11, 0.022, t),
            THREE.MathUtils.lerp(-0.055, 0.02, t)
          );
          leftHandRotZ = THREE.MathUtils.lerp(0.15, -0.35, t);
        } else if (p < 0.87) {
          _leftHandTarget.set(0.038, 0.022, 0.02 + rackPull * 0.068);
          leftHandRotZ = -0.35;
          leftHandRotX = -0.15;
        } else {
          const t = smooth((p - 0.87) / 0.13);
          _leftHandTarget.set(
            THREE.MathUtils.lerp(0.038, -0.012, t),
            THREE.MathUtils.lerp(0.022, -0.028, t),
            THREE.MathUtils.lerp(0.02, -0.235, t)
          );
          leftHandRotZ = THREE.MathUtils.lerp(-0.35, -0.25, t);
        }
      } else {
        const magX = -magDrop * 0.04;
        const magY = -0.115 - magDrop * 0.16;
        const magZ = 0.034 + magDrop * 0.04;
        this.pistolMag.visible = !magHidden;
        this.pistolMag.position.set(magX, magY, magZ);
        this.pistolMag.rotation.set(-0.24 - magDrop * 0.22, 0, magDrop * 0.14);
        this.pistolSlide.position.z = -0.06 + rackPull * 0.052;

        if (p < 0.18) {
          const t = smooth(p / 0.18);
          _leftHandTarget.lerp(new THREE.Vector3(-0.01, -0.11, 0.03), t);
        } else if (p < 0.66) {
          _leftHandTarget.set(magX - 0.014, magY - 0.01, magZ);
          leftHandRotX = 0.2;
        } else if (p < 0.74) {
          const t = smooth((p - 0.66) / 0.08);
          _leftHandTarget.set(
            THREE.MathUtils.lerp(-0.014, -0.02, t),
            THREE.MathUtils.lerp(-0.12, 0.026, t),
            THREE.MathUtils.lerp(0.03, -0.06, t)
          );
        } else if (p < 0.87) {
          _leftHandTarget.set(-0.02, 0.026, -0.06 + rackPull * 0.052);
          leftHandRotX = -0.12;
        } else {
          const t = smooth((p - 0.87) / 0.13);
          _leftHandTarget.set(
            THREE.MathUtils.lerp(-0.02, -0.01, t),
            THREE.MathUtils.lerp(0.026, -0.074, t),
            THREE.MathUtils.lerp(-0.06, 0.014, t)
          );
        }
      }
    } else {
      this.rifleMag.visible = true;
      this.rifleMag.position.set(0, -0.095, -0.05);
      this.rifleMag.rotation.set(0.22, 0, 0);
      this.rifleBolt.position.z = 0.02;

      this.pistolMag.visible = true;
      this.pistolMag.position.set(0, -0.115, 0.034);
      this.pistolMag.rotation.set(-0.24, 0, 0);
      this.pistolSlide.position.z = -0.06;
    }

    if (equipTimer > 0) {
      const t = Math.min(1, equipTimer / spec.equipTime);
      posY -= t * 0.22;
      rotX -= t * 0.45;
    }

    this.root.position.set(posX, posY, posZ);
    this.root.rotation.set(rotX, rotY, rotZ);

    // Position tactical gloves & aim forearms back toward operator shoulders
    this.leftHandGroup.position.copy(_leftHandTarget);
    this.leftHandGroup.rotation.set(leftHandRotX, 0, leftHandRotZ);
    _armDir.copy(_shoulderLocal).sub(_leftHandTarget).normalize();
    this.leftForearmPivot.position.copy(_leftHandTarget);
    this.leftForearmPivot.quaternion.setFromUnitVectors(_zAxis, _armDir);

    this.rightHandGroup.position.copy(_rightHandPos);
    this.rightHandGroup.rotation.set(-0.28, 0, 0.15);
    _armDir.copy(_rightShoulderLocal).sub(_rightHandPos).normalize();
    this.rightForearmPivot.position.copy(_rightHandPos);
    this.rightForearmPivot.quaternion.setFromUnitVectors(_zAxis, _armDir);

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flashGroup.visible = true;
      const mPos = weaponId === 'rifle' ? this.rifleMuzzle.position : this.pistolMuzzle.position;
      // Push flash slightly ahead of muzzle and shrink/dim significantly in ADS so sights remain crystal clear
      const adsShrink = 1 - this.adsAlpha * 0.68;
      const baseScale = weaponId === 'rifle' ? 0.72 : 0.65;
      const s = baseScale * adsShrink;
      this.flashGroup.position.set(mPos.x, mPos.y - this.adsAlpha * 0.008, mPos.z - 0.045);
      this.flashGroup.scale.set(s, s, s * 1.15);
      this.flashGroup.rotation.z += dt * 42;
      this.flashMat.opacity = 0.52 * (1 - this.adsAlpha * 0.62);
      this.flashCoreMat.opacity = 0.62 * (1 - this.adsAlpha * 0.62);
    } else {
      this.flashGroup.visible = false;
    }
  }
}
