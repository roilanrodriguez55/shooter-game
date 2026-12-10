import * as THREE from 'three';
import { AMMO_PICKUP_LOCATIONS } from '../../shared/mapData.ts';
import type { AmmoPickupState } from '../../shared/types.ts';

interface PickupVisual {
  id: string;
  root: THREE.Group;
  crateMesh: THREE.Group;
  padRing: THREE.Mesh;
  beacon: THREE.Mesh;
}

export class AmmoPickupManager {
  private visuals = new Map<string, PickupVisual>();
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    const oliveMat = new THREE.MeshStandardMaterial({
      color: 0x3f4e37,
      roughness: 0.62,
      metalness: 0.35
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      emissive: 0x704b06,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.85
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f26,
      roughness: 0.5,
      metalness: 0.7
    });
    const padActiveMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85
    });

    const boxGeo = new THREE.BoxGeometry(0.56, 0.28, 0.36);
    const lidGeo = new THREE.BoxGeometry(0.59, 0.06, 0.39);
    const latchGeo = new THREE.BoxGeometry(0.08, 0.09, 0.04);
    const bulletGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8);
    const ringGeo = new THREE.RingGeometry(0.46, 0.56, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const diamondGeo = new THREE.OctahedronGeometry(0.11, 0);

    for (const loc of AMMO_PICKUP_LOCATIONS) {
      const root = new THREE.Group();
      root.position.set(loc.pos.x, loc.pos.y, loc.pos.z);

      const padRing = new THREE.Mesh(ringGeo, padActiveMat.clone());
      padRing.position.y = 0.02;
      root.add(padRing);

      const crateMesh = new THREE.Group();
      const body = new THREE.Mesh(boxGeo, oliveMat);
      body.position.y = 0.24;
      body.castShadow = true;

      const lid = new THREE.Mesh(lidGeo, darkTrimMat);
      lid.position.y = 0.39;
      lid.castShadow = true;

      const latchL = new THREE.Mesh(latchGeo, brassMat);
      latchL.position.set(-0.16, 0.34, 0.19);
      const latchR = new THREE.Mesh(latchGeo, brassMat);
      latchR.position.set(0.16, 0.34, 0.19);

      // 3 visible brass cartridges mounted on top
      for (let i = -1; i <= 1; i++) {
        const shell = new THREE.Mesh(bulletGeo, brassMat);
        shell.rotation.z = Math.PI / 2;
        shell.position.set(0, 0.44, i * 0.075);
        crateMesh.add(shell);
      }

      crateMesh.add(body, lid, latchL, latchR);
      root.add(crateMesh);

      const beacon = new THREE.Mesh(diamondGeo, beaconMat);
      beacon.position.y = 0.72;
      root.add(beacon);

      scene.add(root);
      this.visuals.set(loc.id, { id: loc.id, root, crateMesh, padRing, beacon });
    }
  }

  public update(dt: number, serverPickups: AmmoPickupState[]): void {
    this.elapsed += dt;
    const stateMap = new Map(serverPickups.map((p) => [p.id, p]));

    for (const [id, vis] of this.visuals.entries()) {
      const state = stateMap.get(id);
      const available = state ? state.available : true;

      vis.crateMesh.visible = available;
      vis.beacon.visible = available;

      const ringMat = vis.padRing.material as THREE.MeshBasicMaterial;
      if (available) {
        ringMat.color.setHex(0xf59e0b);
        ringMat.opacity = 0.65 + Math.sin(this.elapsed * 4.0) * 0.18;
        vis.crateMesh.rotation.y += dt * 1.1;
        vis.crateMesh.position.y = Math.sin(this.elapsed * 2.8) * 0.05;
        vis.beacon.rotation.y -= dt * 2.2;
        vis.beacon.position.y = 0.72 + Math.sin(this.elapsed * 3.4) * 0.07;
      } else {
        ringMat.color.setHex(0x475569);
        ringMat.opacity = 0.35;
      }
    }
  }
}
