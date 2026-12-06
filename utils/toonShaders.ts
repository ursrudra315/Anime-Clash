import * as THREE from 'three';

/**
 * Generates crisp stepped 1D DataTextures for Three.js MeshToonMaterial
 * to produce cel-shaded 3D lighting & shadow bands.
 */
function createToonGradient(steps: number[]): THREE.DataTexture {
  const data = new Uint8Array(steps.length * 4);
  for (let i = 0; i < steps.length; i++) {
    const v = steps[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** 4-band crisp cel-shading gradient. */
export const TOON_GRADIENT_4 = createToonGradient([88, 152, 224, 255]);

/** 3-band bold cel-shading gradient ideal for characters & vehicles. */
export const TOON_GRADIENT_3 = createToonGradient([102, 198, 255]);

/** Deep indigo-black ink color for inverted-hull outlines. */
export const TOON_INK_COLOR = '#120c1f';

/** Shared inverted-hull outline material for crisp silhouettes. */
export const TOON_OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: TOON_INK_COLOR,
  side: THREE.BackSide,
});
