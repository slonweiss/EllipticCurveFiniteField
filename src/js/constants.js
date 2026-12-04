export const primes = [
  5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43,
  47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97
];

export const DEFAULT_ZOOM = 0.78;
export const MIN_ZOOM = 0.42;
export const MAX_ZOOM = 2.4;
export const ZOOM_STEP = 0.08;
export const DEFAULT_VIEWPORT_Y_OFFSET = -0.15;
export const POINT_HIT_RADIUS = 13;
export const DEFAULT_YAW = -0.48;
export const DEFAULT_PITCH = -0.95;
export const MIN_PITCH = -2.55;
export const MAX_PITCH = 2.55;
export const TORUS_MAJOR_SEGMENTS = 36;
export const TORUS_MINOR_SEGMENTS = 18;
export const TORUS_SILHOUETTE_MAJOR_SEGMENTS = 72;
export const TORUS_SILHOUETTE_MINOR_SEGMENTS = 36;
export const TORUS_LIGHT = { x: -0.36, y: -0.46, z: 0.82 };
export const OPERATION_POINT_HIT_RADIUS = 13;
export const OPERATION_GUIDE_MIN_SAMPLES = 12;
export const OPERATION_GUIDE_MAX_SAMPLES = 96;
export const OPERATION_GUIDE_SAMPLES_PER_AFFINE_UNIT = 8;
export const MIN_CONTROLS_WIDTH = 280;
export const MIN_STAGE_WIDTH = 460;
export const MAX_CONTROLS_WIDTH = 760;
export const DIVIDER_KEYBOARD_STEP = 24;

export const OPERATION_MODES = {
  add: "P + Q",
  double: "2P",
  negate: "-P",
  multiply: "kP"
};

export const OPERATION_GUIDE_RAINBOW = [
  { r: 224, g: 83, b: 96 },
  { r: 224, g: 139, b: 62 },
  { r: 214, g: 187, b: 72 },
  { r: 76, g: 176, b: 112 },
  { r: 47, g: 178, b: 194 },
  { r: 75, g: 132, b: 224 },
  { r: 151, g: 100, b: 220 },
  { r: 210, g: 86, b: 174 }
];

export const CURVE_TYPES = {
  weierstrass: {
    label: "Weierstrass",
    format: "y² = x³ + ax + b",
    aLabel: "a coefficient",
    bLabel: "b coefficient"
  },
  montgomery: {
    label: "Montgomery",
    format: "By² = x³ + Ax² + x",
    aLabel: "A coefficient",
    bLabel: "B coefficient"
  }
};
