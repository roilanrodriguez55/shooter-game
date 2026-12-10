import * as THREE from 'three';
import type { SurfaceMaterial, Vec3 } from '../../shared/types.ts';

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecTarget = new THREE.Vector3();

export class EffectsManager {
  private readonly scene: THREE.Scene;
  private tracers: Tracer[] = [];
  private particles: Particle[] = [];
  private decals: THREE.Mesh[] = [];
  private readonly maxDecals = 64;

  private readonly muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;

  private readonly tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
  private readonly tracerMat = new THREE.MeshBasicMaterial({
    color: 0xffd57a,
    transparent: true,
    opacity: 0.9
  });

  private readonly particleGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
  private readonly decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
  private readonly decalMat = new THREE.MeshBasicMaterial({
    color: 0x101214,
    transparent: true,
    opacity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    depthWrite: false
  });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.tracerGeo.rotateX(Math.PI / 2);

    this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 8, 2);
    scene.add(this.muzzleLight);
  }

  public spawnMuzzleFlash(pos: Vec3, isAds = false): void {
    this.muzzleLight.position.set(pos.x, pos.y, pos.z);
    this.muzzleLight.intensity = isAds ? 2.4 : 11;
    this.muzzleTimer = 0.045;
  }

  public spawnTracer(start: Vec3, end: Vec3, isLocalAds = false): void {
    _vecA.set(start.x, start.y, start.z);
    _vecB.set(end.x, end.y, end.z);
    const dist = _vecA.distanceTo(_vecB);
    if (dist < 0.2) return;

    const mat = this.tracerMat.clone();
    if (isLocalAds) {
      mat.opacity = 0.42;
    }
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.copy(_vecA).lerp(_vecB, 0.5);
    const thickness = isLocalAds ? 0.55 : 1;
    mesh.scale.set(thickness, thickness, dist);
    mesh.lookAt(_vecB);
    this.scene.add(mesh);

    this.tracers.push({ mesh, life: 0.075, maxLife: 0.075 });
  }

  public spawnImpact(point: Vec3, normal: Vec3, material: SurfaceMaterial | 'flesh'): void {
    if (material !== 'flesh') {
      const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
      decal.position.set(
        point.x + normal.x * 0.008,
        point.y + normal.y * 0.008,
        point.z + normal.z * 0.008
      );
      _vecTarget.set(point.x + normal.x, point.y + normal.y, point.z + normal.z);
      decal.lookAt(_vecTarget);
      decal.rotateZ(Math.random() * Math.PI * 2);
      this.scene.add(decal);
      this.decals.push(decal);
      if (this.decals.length > this.maxDecals) {
        const old = this.decals.shift()!;
        this.scene.remove(old);
      }
    }

    const count = material === 'flesh' ? 11 : material === 'metal' ? 10 : 7;
    const color =
      material === 'metal'
        ? 0xffcb66
        : material === 'flesh'
          ? 0xe11d48
          : material === 'crate'
            ? 0xa88454
            : 0x9aa0a6;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(point.x, point.y, point.z);
      const scale = material === 'flesh' ? 0.9 + Math.random() * 0.65 : 1;
      mesh.scale.setScalar(scale);

      const speed =
        material === 'metal'
          ? 5.6 + Math.random() * 1.4
          : material === 'flesh'
            ? 3.4 + Math.random() * 1.8
            : 2.6;
      const vx = (normal.x + (Math.random() - 0.5) * 1.55) * speed;
      const vy = (normal.y + Math.random() * 1.25) * speed;
      const vz = (normal.z + (Math.random() - 0.5) * 1.55) * speed;

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(vx, vy, vz),
        life: 0.24 + Math.random() * 0.22,
        maxLife: 0.46,
        gravity: material === 'metal' ? 12 : material === 'flesh' ? 9.5 : 7
      });
    }
  }

  public update(dt: number): void {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, p.life / p.maxLife);
      }
    }
  }

  public dispose(): void {
    this.tracerGeo.dispose();
    this.tracerMat.dispose();
    this.particleGeo.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
  }
}
