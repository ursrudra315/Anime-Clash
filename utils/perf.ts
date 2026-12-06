import type {GraphicsQuality} from '../types';

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, WARP) from the
 * GPU renderer string so rendering cost adapts cleanly without altering
 * scene content, layout, or gameplay logic.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

export interface GraphicsBudget {
  maxDpr: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  /** Shadow update cadence in frames (1 = every frame, 2 = 30Hz shadow updates, 0 = off) */
  shadowFrameInterval: number;
  bloomEnabled: boolean;
  antialias: boolean;
  rainCap: number;
}

/**
 * Pure deterministic graphics budget resolver for HIGH / MEDIUM / FAST
 * quality presets and software-WebGL fallback.
 * MEDIUM (default) runs direct rendering (no 5-pass offscreen Bloom FBO),
 * 1.0 DPR, and 2-frame shadow cadence for silky 60 FPS even on integrated GPUs.
 */
export function resolveGraphicsBudget(
  quality: GraphicsQuality,
  isSoftwareGl: boolean,
): GraphicsBudget {
  if (isSoftwareGl) {
    return {
      maxDpr: 1.0,
      shadowsEnabled: false,
      shadowMapSize: 512,
      shadowFrameInterval: 0,
      bloomEnabled: false,
      antialias: false,
      rainCap: 180,
    };
  }
  if (quality === 'high') {
    return {
      maxDpr: 1.35,
      shadowsEnabled: true,
      shadowMapSize: 1024,
      shadowFrameInterval: 1,
      bloomEnabled: true,
      antialias: true,
      rainCap: 640,
    };
  }
  if (quality === 'medium') {
    return {
      maxDpr: 1.0,
      shadowsEnabled: true,
      shadowMapSize: 512,
      shadowFrameInterval: 2,
      bloomEnabled: false,
      antialias: true,
      rainCap: 340,
    };
  }
  return {
    maxDpr: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowFrameInterval: 0,
    bloomEnabled: false,
    antialias: false,
    rainCap: 180,
  };
}
