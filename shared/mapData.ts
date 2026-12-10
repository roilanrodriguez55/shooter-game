import type { MapBox, Vec3, WaypointNode } from './types.ts';

export const ARENA_HALF_X = 24;
export const ARENA_HALF_Z = 24;
export const WALL_HEIGHT = 8;

function makeStairBoxes(
  idPrefix: string,
  startX: number,
  endX: number,
  minZ: number,
  maxZ: number,
  startY: number,
  endY: number,
  steps: number
): MapBox[] {
  const boxes: MapBox[] = [];
  const dx = (endX - startX) / steps;
  const dy = (endY - startY) / steps;
  for (let i = 0; i < steps; i++) {
    const x0 = dx >= 0 ? startX + i * dx : startX + (i + 1) * dx;
    const x1 = dx >= 0 ? startX + (i + 1) * dx : startX + i * dx;
    boxes.push({
      id: `${idPrefix}_${i}`,
      minX: x0,
      maxX: x1,
      minY: startY,
      maxY: startY + (i + 1) * dy,
      minZ,
      maxZ,
      material: 'metal',
      castShadow: true,
      visualType: 'ramp_step'
    });
  }
  return boxes;
}

export const MAP_BOXES: MapBox[] = [
  // Suelo principal del complejo militar
  {
    id: 'floor_main',
    minX: -ARENA_HALF_X,
    maxX: ARENA_HALF_X,
    minY: -0.5,
    maxY: 0,
    minZ: -ARENA_HALF_Z,
    maxZ: ARENA_HALF_Z,
    material: 'concrete',
    castShadow: false,
    visualType: 'floor'
  },

  // Muros perimetrales reforzados
  {
    id: 'wall_north',
    minX: -ARENA_HALF_X - 1,
    maxX: ARENA_HALF_X + 1,
    minY: 0,
    maxY: WALL_HEIGHT,
    minZ: -ARENA_HALF_Z - 1,
    maxZ: -ARENA_HALF_Z,
    material: 'concrete',
    castShadow: true,
    visualType: 'wall'
  },
  {
    id: 'wall_south',
    minX: -ARENA_HALF_X - 1,
    maxX: ARENA_HALF_X + 1,
    minY: 0,
    maxY: WALL_HEIGHT,
    minZ: ARENA_HALF_Z,
    maxZ: ARENA_HALF_Z + 1,
    material: 'concrete',
    castShadow: true,
    visualType: 'wall'
  },
  {
    id: 'wall_west',
    minX: -ARENA_HALF_X - 1,
    maxX: -ARENA_HALF_X,
    minY: 0,
    maxY: WALL_HEIGHT,
    minZ: -ARENA_HALF_Z,
    maxZ: ARENA_HALF_Z,
    material: 'concrete',
    castShadow: true,
    visualType: 'wall'
  },
  {
    id: 'wall_east',
    minX: ARENA_HALF_X,
    maxX: ARENA_HALF_X + 1,
    minY: 0,
    maxY: WALL_HEIGHT,
    minZ: -ARENA_HALF_Z,
    maxZ: ARENA_HALF_Z,
    material: 'concrete',
    castShadow: true,
    visualType: 'wall'
  },

  // Plataforma central de mando (2.4 m) y escaleras
  {
    id: 'center_deck',
    minX: -4.5,
    maxX: 4.5,
    minY: 2.1,
    maxY: 2.4,
    minZ: -4.5,
    maxZ: 4.5,
    material: 'metal',
    castShadow: true,
    visualType: 'catwalk'
  },
  ...makeStairBoxes('center_stairs_w', -8.5, -4.5, -1.6, 1.6, 0, 2.4, 8),
  ...makeStairBoxes('center_stairs_e', 8.5, 4.5, -1.6, 1.6, 0, 2.4, 8),

  // Pilares estructurales de hormigón armado
  { id: 'pillar_nw', minX: -11, maxX: -9.4, minY: 0, maxY: WALL_HEIGHT, minZ: -11, maxZ: -9.4, material: 'concrete', castShadow: true, visualType: 'pillar' },
  { id: 'pillar_ne', minX: 9.4, maxX: 11, minY: 0, maxY: WALL_HEIGHT, minZ: -11, maxZ: -9.4, material: 'concrete', castShadow: true, visualType: 'pillar' },
  { id: 'pillar_sw', minX: -11, maxX: -9.4, minY: 0, maxY: WALL_HEIGHT, minZ: 9.4, maxZ: 11, material: 'concrete', castShadow: true, visualType: 'pillar' },
  { id: 'pillar_se', minX: 9.4, maxX: 11, minY: 0, maxY: WALL_HEIGHT, minZ: 9.4, maxZ: 11, material: 'concrete', castShadow: true, visualType: 'pillar' },

  // Pasarelas elevadas Norte y Sur
  {
    id: 'catwalk_north',
    minX: -12,
    maxX: 12,
    minY: 2.4,
    maxY: 2.7,
    minZ: -18,
    maxZ: -14.8,
    material: 'metal',
    castShadow: true,
    visualType: 'catwalk'
  },
  ...makeStairBoxes('north_stairs_w', -16.8, -12, -17.6, -15.2, 0, 2.7, 9),
  ...makeStairBoxes('north_stairs_e', 16.8, 12, -17.6, -15.2, 0, 2.7, 9),
  {
    id: 'catwalk_south',
    minX: -12,
    maxX: 12,
    minY: 2.4,
    maxY: 2.7,
    minZ: 14.8,
    maxZ: 18,
    material: 'metal',
    castShadow: true,
    visualType: 'catwalk'
  },
  ...makeStairBoxes('south_stairs_w', -16.8, -12, 15.2, 17.6, 0, 2.7, 9),
  ...makeStairBoxes('south_stairs_e', 16.8, 12, 15.2, 17.6, 0, 2.7, 9),

  // Contenedores militares laterales
  { id: 'container_w1', minX: -16.5, maxX: -13.5, minY: 0, maxY: 2.6, minZ: -6, maxZ: -1.5, material: 'metal', castShadow: true, visualType: 'crate' },
  { id: 'container_w2', minX: -16.5, maxX: -13.5, minY: 0, maxY: 2.6, minZ: 1.5, maxZ: 6, material: 'metal', castShadow: true, visualType: 'crate' },
  { id: 'container_e1', minX: 13.5, maxX: 16.5, minY: 0, maxY: 2.6, minZ: -6, maxZ: -1.5, material: 'metal', castShadow: true, visualType: 'crate' },
  { id: 'container_e2', minX: 13.5, maxX: 16.5, minY: 0, maxY: 2.6, minZ: 1.5, maxZ: 6, material: 'metal', castShadow: true, visualType: 'crate' },

  // Cajas de munición y suministros en plataforma central y pasarelas
  { id: 'crate_c1', minX: -1.8, maxX: -0.4, minY: 2.4, maxY: 3.6, minZ: -3.8, maxZ: -2.4, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_c2', minX: 0.4, maxX: 1.8, minY: 2.4, maxY: 3.6, minZ: 2.4, maxZ: 3.8, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_cn', minX: -1.5, maxX: 1.5, minY: 2.7, maxY: 3.9, minZ: -17.2, maxZ: -15.8, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_cs', minX: -1.5, maxX: 1.5, minY: 2.7, maxY: 3.9, minZ: 15.8, maxZ: 17.2, material: 'crate', castShadow: true, visualType: 'crate' },

  // Parapetos tácticos de hormigón (Jersey barriers)
  { id: 'cover_n1', minX: -5, maxX: -2.5, minY: 0, maxY: 1.35, minZ: -10.5, maxZ: -9.5, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'cover_n2', minX: 2.5, maxX: 5, minY: 0, maxY: 1.35, minZ: -10.5, maxZ: -9.5, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'cover_s1', minX: -5, maxX: -2.5, minY: 0, maxY: 1.35, minZ: 9.5, maxZ: 10.5, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'cover_s2', minX: 2.5, maxX: 5, minY: 0, maxY: 1.35, minZ: 9.5, maxZ: 10.5, material: 'concrete', castShadow: true, visualType: 'crate' },

  // Cajas tácticas apiladas en esquinas
  { id: 'crate_nw_1', minX: -21, maxX: -19, minY: 0, maxY: 1.4, minZ: -21, maxZ: -19, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_ne_1', minX: 19, maxX: 21, minY: 0, maxY: 1.4, minZ: -21, maxZ: -19, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_sw_1', minX: -21, maxX: -19, minY: 0, maxY: 1.4, minZ: 19, maxZ: 21, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'crate_se_1', minX: 19, maxX: 21, minY: 0, maxY: 1.4, minZ: 19, maxZ: 21, material: 'crate', castShadow: true, visualType: 'crate' },

  // Barreras Jersey / Bunkers de sacos en pasillos centrales
  { id: 'barrier_w_n', minX: -17.6, maxX: -16.8, minY: 0, maxY: 1.15, minZ: -10.5, maxZ: -8.0, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'barrier_w_s', minX: -17.6, maxX: -16.8, minY: 0, maxY: 1.15, minZ: 8.0, maxZ: 10.5, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'barrier_e_n', minX: 16.8, maxX: 17.6, minY: 0, maxY: 1.15, minZ: -10.5, maxZ: -8.0, material: 'concrete', castShadow: true, visualType: 'crate' },
  { id: 'barrier_e_s', minX: 16.8, maxX: 17.6, minY: 0, maxY: 1.15, minZ: 8.0, maxZ: 10.5, material: 'concrete', castShadow: true, visualType: 'crate' },

  // Bidones metálicos y cajas de munición junto a contenedores
  { id: 'drums_w1', minX: -13.2, maxX: -12.0, minY: 0, maxY: 1.15, minZ: -5.6, maxZ: -4.2, material: 'metal', castShadow: true, visualType: 'crate' },
  { id: 'drums_e1', minX: 12.0, maxX: 13.2, minY: 0, maxY: 1.15, minZ: 4.2, maxZ: 5.6, material: 'metal', castShadow: true, visualType: 'crate' },
  { id: 'ammo_stack_n', minX: -7.8, maxX: -6.4, minY: 0, maxY: 1.25, minZ: -17.2, maxZ: -15.8, material: 'crate', castShadow: true, visualType: 'crate' },
  { id: 'ammo_stack_s', minX: 6.4, maxX: 7.8, minY: 0, maxY: 1.25, minZ: 15.8, maxZ: 17.2, material: 'crate', castShadow: true, visualType: 'crate' }
];

export const SPAWN_POINTS: Vec3[] = [
  { x: -20, y: 0, z: -15 },
  { x: 20, y: 0, z: 15 },
  { x: -20, y: 0, z: 15 },
  { x: 20, y: 0, z: -15 },
  { x: 0, y: 0, z: -21 },
  { x: 0, y: 0, z: 21 },
  { x: -20, y: 0, z: 0 },
  { x: 20, y: 0, z: 0 }
];

export const WAYPOINTS: WaypointNode[] = [
  { id: 'wp_nw_spawn', pos: { x: -19.5, y: 0, z: -14.5 }, neighbors: ['wp_n_stair_w', 'wp_w_alley_n', 'wp_nw_cover'] },
  { id: 'wp_ne_spawn', pos: { x: 19.5, y: 0, z: -14.5 }, neighbors: ['wp_n_stair_e', 'wp_e_alley_n', 'wp_ne_cover'] },
  { id: 'wp_sw_spawn', pos: { x: -19.5, y: 0, z: 14.5 }, neighbors: ['wp_s_stair_w', 'wp_w_alley_s', 'wp_sw_cover'] },
  { id: 'wp_se_spawn', pos: { x: 19.5, y: 0, z: 14.5 }, neighbors: ['wp_s_stair_e', 'wp_e_alley_s', 'wp_se_cover'] },
  { id: 'wp_nw_cover', pos: { x: -12.5, y: 0, z: -11.5 }, neighbors: ['wp_nw_spawn', 'wp_n_mid_w', 'wp_w_mid_n'], isCover: true },
  { id: 'wp_ne_cover', pos: { x: 12.5, y: 0, z: -11.5 }, neighbors: ['wp_ne_spawn', 'wp_n_mid_e', 'wp_e_mid_n'], isCover: true },
  { id: 'wp_sw_cover', pos: { x: -12.5, y: 0, z: 11.5 }, neighbors: ['wp_sw_spawn', 'wp_s_mid_w', 'wp_w_mid_s'], isCover: true },
  { id: 'wp_se_cover', pos: { x: 12.5, y: 0, z: 11.5 }, neighbors: ['wp_se_spawn', 'wp_s_mid_e', 'wp_e_mid_s'], isCover: true },
  { id: 'wp_n_mid_w', pos: { x: -4.2, y: 0, z: -11.8 }, neighbors: ['wp_nw_cover', 'wp_n_mid_e', 'wp_c_stair_w'], isCover: true },
  { id: 'wp_n_mid_e', pos: { x: 4.2, y: 0, z: -11.8 }, neighbors: ['wp_ne_cover', 'wp_n_mid_w', 'wp_c_stair_e'], isCover: true },
  { id: 'wp_s_mid_w', pos: { x: -4.2, y: 0, z: 11.8 }, neighbors: ['wp_sw_cover', 'wp_s_mid_e', 'wp_c_stair_w'], isCover: true },
  { id: 'wp_s_mid_e', pos: { x: 4.2, y: 0, z: 11.8 }, neighbors: ['wp_se_cover', 'wp_s_mid_w', 'wp_c_stair_e'], isCover: true },
  { id: 'wp_w_alley_n', pos: { x: -19.5, y: 0, z: -4 }, neighbors: ['wp_nw_spawn', 'wp_w_alley_s', 'wp_w_mid_n'] },
  { id: 'wp_w_alley_s', pos: { x: -19.5, y: 0, z: 4 }, neighbors: ['wp_sw_spawn', 'wp_w_alley_n', 'wp_w_mid_s'] },
  { id: 'wp_e_alley_n', pos: { x: 19.5, y: 0, z: -4 }, neighbors: ['wp_ne_spawn', 'wp_e_alley_s', 'wp_e_mid_n'] },
  { id: 'wp_e_alley_s', pos: { x: 19.5, y: 0, z: 4 }, neighbors: ['wp_se_spawn', 'wp_e_alley_n', 'wp_e_mid_s'] },
  { id: 'wp_w_mid_n', pos: { x: -10.5, y: 0, z: -4 }, neighbors: ['wp_nw_cover', 'wp_w_alley_n', 'wp_c_stair_w'], isCover: true },
  { id: 'wp_w_mid_s', pos: { x: -10.5, y: 0, z: 4 }, neighbors: ['wp_sw_cover', 'wp_w_alley_s', 'wp_c_stair_w'], isCover: true },
  { id: 'wp_e_mid_n', pos: { x: 10.5, y: 0, z: -4 }, neighbors: ['wp_ne_cover', 'wp_e_alley_n', 'wp_c_stair_e'], isCover: true },
  { id: 'wp_e_mid_s', pos: { x: 10.5, y: 0, z: 4 }, neighbors: ['wp_se_cover', 'wp_e_alley_s', 'wp_c_stair_e'], isCover: true },
  { id: 'wp_c_stair_w', pos: { x: -9.5, y: 0, z: 0 }, neighbors: ['wp_w_mid_n', 'wp_w_mid_s', 'wp_n_mid_w', 'wp_s_mid_w', 'wp_center_w'] },
  { id: 'wp_c_stair_e', pos: { x: 9.5, y: 0, z: 0 }, neighbors: ['wp_e_mid_n', 'wp_e_mid_s', 'wp_n_mid_e', 'wp_s_mid_e', 'wp_center_e'] },
  { id: 'wp_center_w', pos: { x: -3.2, y: 2.4, z: 0 }, neighbors: ['wp_c_stair_w', 'wp_center_e'], isCover: true },
  { id: 'wp_center_e', pos: { x: 3.2, y: 2.4, z: 0 }, neighbors: ['wp_c_stair_e', 'wp_center_w'], isCover: true },
  { id: 'wp_n_stair_w', pos: { x: -17.8, y: 0, z: -16.4 }, neighbors: ['wp_nw_spawn', 'wp_cat_n_w'] },
  { id: 'wp_n_stair_e', pos: { x: 17.8, y: 0, z: -16.4 }, neighbors: ['wp_ne_spawn', 'wp_cat_n_e'] },
  { id: 'wp_cat_n_w', pos: { x: -8, y: 2.7, z: -16.4 }, neighbors: ['wp_n_stair_w', 'wp_cat_n_e'], isCover: true },
  { id: 'wp_cat_n_e', pos: { x: 8, y: 2.7, z: -16.4 }, neighbors: ['wp_n_stair_e', 'wp_cat_n_w'], isCover: true },
  { id: 'wp_s_stair_w', pos: { x: -17.8, y: 0, z: 16.4 }, neighbors: ['wp_sw_spawn', 'wp_cat_s_w'] },
  { id: 'wp_s_stair_e', pos: { x: 17.8, y: 0, z: 16.4 }, neighbors: ['wp_se_spawn', 'wp_cat_s_e'] },
  { id: 'wp_cat_s_w', pos: { x: -8, y: 2.7, z: 16.4 }, neighbors: ['wp_s_stair_w', 'wp_cat_s_e'], isCover: true },
  { id: 'wp_cat_s_e', pos: { x: 8, y: 2.7, z: 16.4 }, neighbors: ['wp_s_stair_e', 'wp_cat_s_w'], isCover: true }
];

export const POINT_LIGHT_POSITIONS: Vec3[] = [
  { x: 0, y: 6.5, z: 0 },
  { x: -14, y: 6.2, z: -14 },
  { x: 14, y: 6.2, z: -14 },
  { x: -14, y: 6.2, z: 14 },
  { x: 14, y: 6.2, z: 14 }
];

export const AMMO_PICKUP_LOCATIONS: Array<{ id: string; pos: Vec3 }> = [
  { id: 'ammo_center', pos: { x: 0, y: 2.4, z: 0 } },
  { id: 'ammo_north_cat', pos: { x: 0, y: 2.7, z: -15.3 } },
  { id: 'ammo_south_cat', pos: { x: 0, y: 2.7, z: 15.3 } },
  { id: 'ammo_west_lane', pos: { x: -19.2, y: 0, z: 0 } },
  { id: 'ammo_east_lane', pos: { x: 19.2, y: 0, z: 0 } },
  { id: 'ammo_north_mid', pos: { x: 0, y: 0, z: -11.5 } },
  { id: 'ammo_south_mid', pos: { x: 0, y: 0, z: 11.5 } }
];
