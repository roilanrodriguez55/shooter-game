import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ARENA_HALF_X,
  ARENA_HALF_Z,
  MAP_BOXES,
  POINT_LIGHT_POSITIONS,
  WALL_HEIGHT
} from '../../shared/mapData.ts';
import type { MapBox } from '../../shared/types.ts';
import {
  createConcreteTextures,
  createCorrugatedContainerTextures,
  createCrateTextures,
  createMetalTextures
} from './Textures.ts';
import { loadModel } from './Models.ts';

// Uniformly scales a GLB into `size`, feet on base.y, centred on base.x/z
function fitProp(src: THREE.Object3D, size: THREE.Vector3, base: THREE.Vector3): THREE.Group {
  const model = src.clone(true);
  const ext = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (ext.x > ext.z !== size.x > size.z) model.rotation.y = Math.PI / 2; // align long axis

  const box = new THREE.Box3().setFromObject(model);
  const e = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const s = Math.min(size.x / e.x, size.y / e.y, size.z / e.z);
  model.scale.setScalar(s);
  model.position.set(-c.x * s, -box.min.y * s, -c.z * s);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.position.copy(base);
  wrap.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return wrap;
}

// Adds the prop once its GLB loads; the fallback meshes are removed at that point
function addProp(
  scene: THREE.Scene,
  path: string,
  size: THREE.Vector3,
  base: THREE.Vector3,
  fallback: THREE.Object3D[] = []
): void {
  loadModel(path)
    .then((gltf: GLTF) => {
      for (const f of fallback) scene.remove(f);
      scene.add(fitProp(gltf.scene, size, base));
    })
    .catch(() => {
      // Keep the fallback meshes when the model fails to load
    });
}

function createFloorMarkingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(230, 175, 45, 0.45)';
  ctx.lineWidth = 6;
  ctx.setLineDash([18, 14]);
  ctx.strokeRect(24, 24, size - 48, size - 48);

  // Center tactical command zone circle
  ctx.setLineDash([]);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 130, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Sector crosshairs
  ctx.fillStyle = 'rgba(230, 175, 45, 0.36)';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SECTOR 09 // LZ', size / 2, size / 2 + 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildIndustrialArena(
  scene: THREE.Scene,
  maxAnisotropy: number
): { pointLights: THREE.PointLight[] } {
  const concreteFloorTex = createConcreteTextures(12, 12, maxAnisotropy, false);
  const concreteWallTex = createConcreteTextures(4, 2, maxAnisotropy, true);
  const metalTex = createMetalTextures(2, 2, maxAnisotropy);
  const crateTex = createCrateTextures(maxAnisotropy);
  const oliveContainerTex = createCorrugatedContainerTextures('#374534', maxAnisotropy);
  const slateContainerTex = createCorrugatedContainerTextures('#2b3844', maxAnisotropy);

  const floorMat = new THREE.MeshStandardMaterial({
    map: concreteFloorTex.map,
    normalMap: concreteFloorTex.normalMap,
    roughnessMap: concreteFloorTex.roughnessMap,
    metalnessMap: concreteFloorTex.metalnessMap,
    roughness: 0.92,
    metalness: 0.08
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: concreteWallTex.map,
    normalMap: concreteWallTex.normalMap,
    roughnessMap: concreteWallTex.roughnessMap,
    metalnessMap: concreteWallTex.metalnessMap,
    roughness: 0.86,
    metalness: 0.12
  });

  const metalMat = new THREE.MeshStandardMaterial({
    map: metalTex.map,
    normalMap: metalTex.normalMap,
    roughnessMap: metalTex.roughnessMap,
    metalnessMap: metalTex.metalnessMap,
    roughness: 0.42,
    metalness: 0.84
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x222830,
    roughness: 0.36,
    metalness: 0.88
  });

  const crateMat = new THREE.MeshPhysicalMaterial({
    map: crateTex.map,
    normalMap: crateTex.normalMap,
    roughnessMap: crateTex.roughnessMap,
    metalnessMap: crateTex.metalnessMap,
    roughness: 0.72,
    metalness: 0.25,
    clearcoat: 0.14
  });

  const oliveContainerMat = new THREE.MeshStandardMaterial({
    map: oliveContainerTex.map,
    normalMap: oliveContainerTex.normalMap,
    roughnessMap: oliveContainerTex.roughnessMap,
    metalnessMap: oliveContainerTex.metalnessMap,
    roughness: 0.56,
    metalness: 0.62
  });

  const slateContainerMat = new THREE.MeshStandardMaterial({
    map: slateContainerTex.map,
    normalMap: slateContainerTex.normalMap,
    roughnessMap: slateContainerTex.roughnessMap,
    metalnessMap: slateContainerTex.metalnessMap,
    roughness: 0.56,
    metalness: 0.62
  });

  const drumMat = new THREE.MeshStandardMaterial({
    color: 0x8f3329,
    roughness: 0.42,
    metalness: 0.72
  });

  const instancedBuckets: Record<'metal' | 'crate' | 'concrete', MapBox[]> = {
    metal: [],
    crate: [],
    concrete: []
  };

  for (const box of MAP_BOXES) {
    const sx = box.maxX - box.minX;
    const sy = box.maxY - box.minY;
    const sz = box.maxZ - box.minZ;
    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;

    if (box.visualType === 'floor') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), floorMat);
      mesh.position.set(cx, cy, cz);
      mesh.receiveShadow = true;
      scene.add(mesh);
      continue;
    }

    if (box.visualType === 'wall') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
      mesh.position.set(cx, cy, cz);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      scene.add(mesh);
      continue;
    }

    // Shipping containers rendered with dedicated corrugated military textures & locking bars
    if (box.id.startsWith('container_')) {
      const mat = box.id.includes('_w') ? oliveContainerMat : slateContainerMat;
      const containerGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      body.castShadow = true;
      body.receiveShadow = true;
      containerGroup.add(body);

      // Steel corner framing & vertical locking bars
      const barGeo = new THREE.BoxGeometry(0.08, sy - 0.1, 0.08);
      for (const bx of [-sx * 0.49, sx * 0.49]) {
        for (const bz of [-sz * 0.49, sz * 0.49]) {
          const corner = new THREE.Mesh(barGeo, darkSteelMat);
          corner.position.set(bx, 0, bz);
          containerGroup.add(corner);
        }
      }
      containerGroup.position.set(cx, cy, cz);
      scene.add(containerGroup);
      continue;
    }

    // Fuel / Oil Drums inside drums_* footprints
    if (box.id.startsWith('drums_')) {
      const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.05, 14);
      const rimGeo = new THREE.TorusGeometry(0.28, 0.02, 6, 16);
      rimGeo.rotateX(Math.PI / 2);

      for (const [offsetZ, barrel] of [
        [-0.34, 'Barrel_01'],
        [0.34, 'Barrel_02']
      ] as const) {
        const drumGrp = new THREE.Group();
        const body = new THREE.Mesh(drumGeo, drumMat);
        body.castShadow = true;
        body.receiveShadow = true;
        const rimTop = new THREE.Mesh(rimGeo, darkSteelMat);
        rimTop.position.y = 0.52;
        const rimMid = new THREE.Mesh(rimGeo, darkSteelMat);
        rimMid.position.y = 0;
        const rimBot = new THREE.Mesh(rimGeo, darkSteelMat);
        rimBot.position.y = -0.52;
        drumGrp.add(body, rimTop, rimMid, rimBot);
        drumGrp.position.set(cx, 0.525, cz + offsetZ);
        scene.add(drumGrp);
        addProp(
          scene,
          `models/props/${barrel}/${barrel}.gltf`,
          new THREE.Vector3(0.56, 1.05, 0.56),
          new THREE.Vector3(cx, 0, cz + offsetZ),
          [drumGrp]
        );
      }
      continue;
    }

    // Jersey barriers: the box is only the fallback until the road barrier GLB loads
    if (box.id.startsWith('barrier_') || box.id.startsWith('cover_')) {
      const fallback = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
      fallback.position.set(cx, cy, cz);
      fallback.castShadow = true;
      fallback.receiveShadow = true;
      scene.add(fallback);
      addProp(
        scene,
        'models/props/concrete_road_barrier/concrete_road_barrier.gltf',
        new THREE.Vector3(sx, sy, sz),
        new THREE.Vector3(cx, box.minY, cz),
        [fallback]
      );
      continue;
    }

    // Decorative ammo boxes beside and on top of the stack (the box stays as the collision visual)
    if (box.id.startsWith('ammo_stack_')) {
      const ammoSize = new THREE.Vector3(0.6, 0.4, 0.4);
      const ammoPath = 'models/props/ammo_box/ammo_box.gltf';
      addProp(scene, ammoPath, ammoSize, new THREE.Vector3(box.minX - 0.8, 0, cz));
      addProp(scene, ammoPath, ammoSize, new THREE.Vector3(box.maxX + 0.8, 0, cz));
      addProp(scene, ammoPath, ammoSize, new THREE.Vector3(cx, box.maxY, cz));
    }

    // Decorative cardboard box on top of the corner crates
    if (/^crate_[nsew]{2}_1$/.test(box.id)) {
      addProp(
        scene,
        'models/props/cardboard_box_01/cardboard_box_01.gltf',
        new THREE.Vector3(1.0, 0.6, 1.0),
        new THREE.Vector3(cx, box.maxY, cz)
      );
    }

    instancedBuckets[box.material].push(box);
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  const buildInstancedGroup = (
    boxes: MapBox[],
    material: THREE.Material,
    varyTint: boolean
  ) => {
    if (boxes.length === 0) return;
    const imesh = new THREE.InstancedMesh(unitBoxGeo, material, boxes.length);
    imesh.castShadow = true;
    imesh.receiveShadow = true;
    imesh.frustumCulled = false;

    boxes.forEach((b, idx) => {
      dummy.position.set(
        (b.minX + b.maxX) * 0.5,
        (b.minY + b.maxY) * 0.5,
        (b.minZ + b.maxZ) * 0.5
      );
      dummy.scale.set(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
      dummy.updateMatrix();
      imesh.setMatrixAt(idx, dummy.matrix);

      if (varyTint) {
        const shade = 0.88 + ((idx * 17) % 10) * 0.025;
        tintColor.setRGB(shade, shade * 0.98, shade * 0.95);
        imesh.setColorAt(idx, tintColor);
      }
    });

    imesh.instanceMatrix.needsUpdate = true;
    if (imesh.instanceColor) imesh.instanceColor.needsUpdate = true;
    imesh.computeBoundingSphere();
    scene.add(imesh);
  };

  buildInstancedGroup(instancedBuckets.metal, metalMat, true);
  buildInstancedGroup(instancedBuckets.crate, crateMat, true);
  buildInstancedGroup(instancedBuckets.concrete, wallMat, false);

  // Tactical floor markings (zero Z-fighting via polygonOffset)
  const markingMat = new THREE.MeshBasicMaterial({
    map: createFloorMarkingTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const markingPlane = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), markingMat);
  markingPlane.rotation.x = -Math.PI / 2;
  markingPlane.position.y = 0.01;
  scene.add(markingPlane);

  // Perimeter structural steel buttresses & baseboard trim (InstancedMesh)
  const buttressPositions: Array<[number, number, number, number]> = [];
  for (let i = -18; i <= 18; i += 6) {
    buttressPositions.push([i, -ARENA_HALF_Z + 0.18, 0.45, 0.36]);
    buttressPositions.push([i, ARENA_HALF_Z - 0.18, 0.45, 0.36]);
    buttressPositions.push([-ARENA_HALF_X + 0.18, i, 0.36, 0.45]);
    buttressPositions.push([ARENA_HALF_X - 0.18, i, 0.36, 0.45]);
  }
  const buttressInst = new THREE.InstancedMesh(
    unitBoxGeo,
    darkSteelMat,
    buttressPositions.length
  );
  buttressInst.castShadow = true;
  buttressPositions.forEach(([x, z, sx, sz], idx) => {
    dummy.position.set(x, WALL_HEIGHT * 0.5, z);
    dummy.scale.set(sx, WALL_HEIGHT, sz);
    dummy.updateMatrix();
    buttressInst.setMatrixAt(idx, dummy.matrix);
  });
  buttressInst.instanceMatrix.needsUpdate = true;
  buttressInst.computeBoundingSphere();
  scene.add(buttressInst);

  // Structural support columns beneath elevated decks & catwalks
  const supportCols: Array<[number, number, number]> = [
    [-4.2, 1.05, -4.2],
    [4.2, 1.05, -4.2],
    [-4.2, 1.05, 4.2],
    [4.2, 1.05, 4.2],
    [-11.6, 1.2, -17.7],
    [11.6, 1.2, -17.7],
    [-11.6, 1.2, 17.7],
    [11.6, 1.2, 17.7],
    [0, 1.2, -17.7],
    [0, 1.2, 17.7]
  ];
  const colInst = new THREE.InstancedMesh(unitBoxGeo, darkSteelMat, supportCols.length);
  colInst.castShadow = true;
  colInst.receiveShadow = true;
  supportCols.forEach(([x, y, z], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(0.32, y * 2, 0.32);
    dummy.updateMatrix();
    colInst.setMatrixAt(idx, dummy.matrix);
  });
  colInst.instanceMatrix.needsUpdate = true;
  colInst.computeBoundingSphere();
  scene.add(colInst);

  // Catwalk safety guardrails + vertical stanchions (InstancedMesh)
  const railConfigs: Array<[number, number, number, number, number, number]> = [
    // Top rails
    [0, 3.55, -17.95, 24, 0.06, 0.06],
    [0, 3.15, -17.95, 24, 0.04, 0.04],
    [0, 3.55, 17.95, 24, 0.06, 0.06],
    [0, 3.15, 17.95, 24, 0.04, 0.04],
    [-4.45, 3.25, -3.1, 0.06, 0.06, 2.8],
    [-4.45, 3.25, 3.1, 0.06, 0.06, 2.8],
    [4.45, 3.25, -3.1, 0.06, 0.06, 2.8],
    [4.45, 3.25, 3.1, 0.06, 0.06, 2.8],
    // Vertical posts
    [-11.8, 3.15, -17.95, 0.07, 0.9, 0.07],
    [-6, 3.15, -17.95, 0.07, 0.9, 0.07],
    [0, 3.15, -17.95, 0.07, 0.9, 0.07],
    [6, 3.15, -17.95, 0.07, 0.9, 0.07],
    [11.8, 3.15, -17.95, 0.07, 0.9, 0.07],
    [-11.8, 3.15, 17.95, 0.07, 0.9, 0.07],
    [-6, 3.15, 17.95, 0.07, 0.9, 0.07],
    [0, 3.15, 17.95, 0.07, 0.9, 0.07],
    [6, 3.15, 17.95, 0.07, 0.9, 0.07],
    [11.8, 3.15, 17.95, 0.07, 0.9, 0.07]
  ];
  const railInst = new THREE.InstancedMesh(unitBoxGeo, darkSteelMat, railConfigs.length);
  railConfigs.forEach(([x, y, z, sx, sy, sz], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    railInst.setMatrixAt(idx, dummy.matrix);
  });
  railInst.instanceMatrix.needsUpdate = true;
  railInst.computeBoundingSphere();
  scene.add(railInst);

  // Roof + steel beams + overhead HVAC ventilation ducts
  const roofMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF_X * 2 + 2, ARENA_HALF_Z * 2 + 2),
    new THREE.MeshStandardMaterial({ color: 0x151a21, roughness: 0.9, metalness: 0.3 })
  );
  roofMesh.rotation.x = Math.PI / 2;
  roofMesh.position.y = WALL_HEIGHT;
  scene.add(roofMesh);

  const beamCount = 7;
  const beamInstanced = new THREE.InstancedMesh(unitBoxGeo, metalMat, beamCount);
  for (let i = 0; i < beamCount; i++) {
    const z = -18 + i * 6;
    dummy.position.set(0, WALL_HEIGHT - 0.35, z);
    dummy.scale.set(ARENA_HALF_X * 2, 0.5, 0.45);
    dummy.updateMatrix();
    beamInstanced.setMatrixAt(i, dummy.matrix);
  }
  beamInstanced.instanceMatrix.needsUpdate = true;
  beamInstanced.computeBoundingSphere();
  scene.add(beamInstanced);

  const ductGeo = new THREE.CylinderGeometry(0.42, 0.42, ARENA_HALF_Z * 2, 10);
  ductGeo.rotateX(Math.PI / 2);
  const ductInst = new THREE.InstancedMesh(ductGeo, metalMat, 2);
  [-12, 12].forEach((x, idx) => {
    dummy.position.set(x, WALL_HEIGHT - 0.95, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ductInst.setMatrixAt(idx, dummy.matrix);
  });
  ductInst.instanceMatrix.needsUpdate = true;
  ductInst.computeBoundingSphere();
  scene.add(ductInst);

  // Glowing tactical wall terminal monitors on the 4 pillars
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 1.6,
    roughness: 0.2
  });
  const screenInst = new THREE.InstancedMesh(unitBoxGeo, screenMat, 4);
  const screenPositions: Array<[number, number]> = [
    [-10.2, -9.38],
    [10.2, -9.38],
    [-10.2, 9.38],
    [10.2, 9.38]
  ];
  screenPositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 1.75, z);
    dummy.scale.set(0.85, 0.55, 0.05);
    dummy.updateMatrix();
    screenInst.setMatrixAt(idx, dummy.matrix);
  });
  screenInst.instanceMatrix.needsUpdate = true;
  screenInst.computeBoundingSphere();
  scene.add(screenInst);

  // High-bay industrial light fixtures
  const fixtureGeo = new THREE.BoxGeometry(2.2, 0.14, 0.45);
  const fixtureMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x99d8ff,
    emissiveIntensity: 2.2
  });
  const fixtureInst = new THREE.InstancedMesh(
    fixtureGeo,
    fixtureMat,
    POINT_LIGHT_POSITIONS.length
  );
  POINT_LIGHT_POSITIONS.forEach((p, idx) => {
    dummy.position.set(p.x, WALL_HEIGHT - 0.68, p.z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fixtureInst.setMatrixAt(idx, dummy.matrix);
  });
  fixtureInst.instanceMatrix.needsUpdate = true;
  fixtureInst.computeBoundingSphere();
  scene.add(fixtureInst);

  // Warm / cool lighting rig (2 shadow casters max)
  const hemi = new THREE.HemisphereLight(0x8bb6e6, 0x25282e, 0.7);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xffe9d2, 1.35);
  dirLight.position.set(14, 20, 12);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 55;
  const d = 26;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.02;
  scene.add(dirLight);

  const pointLights: THREE.PointLight[] = [];
  POINT_LIGHT_POSITIONS.forEach((p, idx) => {
    const pl = new THREE.PointLight(idx === 0 ? 0xffdfb0 : 0x9ecaff, 24, 28, 1.7);
    pl.position.set(p.x, p.y, p.z);
    if (idx === 0) {
      pl.castShadow = true;
      pl.shadow.mapSize.set(512, 512);
      pl.shadow.bias = -0.001;
    }
    scene.add(pl);
    pointLights.push(pl);
  });

  return { pointLights };
}
