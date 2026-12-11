import type * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

// Path is relative to public/ (e.g. 'models/soldier.glb'); one fetch per URL
export function loadModel(path: string): Promise<GLTF> {
  const url = `${import.meta.env.BASE_URL}${path}`;
  let pending = cache.get(url);
  if (!pending) {
    pending = loader.loadAsync(url);
    cache.set(url, pending);
  }
  return pending;
}

// Clones bones too, so each skinned instance animates independently
export function cloneSkinned(root: THREE.Object3D): THREE.Object3D {
  return SkeletonUtils.clone(root);
}
