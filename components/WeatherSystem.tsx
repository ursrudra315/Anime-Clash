import {useFrame} from '@react-three/fiber';
import React, {MutableRefObject, useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import type {GraphicsQuality, WeatherMode} from '../types';
import {gameAudio} from '../utils';
import {detectSoftwareWebGL, resolveGraphicsBudget} from '../utils/perf';

const RAIN_COUNT = 900; // Capped dynamically via resolveGraphicsBudget()
const RIPPLE_COUNT = 12;
const PUDDLE_COUNT = 8;

const _wDummy = new THREE.Object3D();

interface RippleSlot {
  active: boolean;
  x: number;
  z: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

/**
 * Dynamic Realistic Weather System (60 FPS):
 * - 1,200 falling rain streaks via single BufferGeometry LineSegments in a camera-tracking cylinder
 * - Expanding white puddle splash ripple rings on wet asphalt around player's feet
 * - Dark glossy rain puddles (roughness 0.08, metalness 0.35) reflecting neon, lamps & glowing attacks
 * - Wave 1-2 light evening drizzle -> Wave 3+ heavy wind-tilted storm + 8-14s sky lightning bolts & 0.4s delayed thunder!
 */
export interface RainPartImpulse {
  x: number;
  z: number;
  radius: number;
  strength: number;
  timer: number;
}

export const WeatherSystem = React.memo(function WeatherSystem({
  weatherMode,
  graphicsQuality = 'medium',
  waveNumber,
  playerPosRef,
  lightningFlashRef,
  rainPartRef,
  freezeBubbleRadiusRef,
}: {
  weatherMode: WeatherMode;
  graphicsQuality?: GraphicsQuality;
  waveNumber: number;
  playerPosRef: MutableRefObject<THREE.Vector3>;
  lightningFlashRef: MutableRefObject<number>;
  rainPartRef?: MutableRefObject<RainPartImpulse>;
  freezeBubbleRadiusRef?: MutableRefObject<number>;
}) {
  const rainLinesRef = useRef<any>(null);
  const rainMatRef = useRef<any>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh>(null);
  const puddleMeshRef = useRef<THREE.InstancedMesh>(null);
  const skyBoltRef = useRef<any>(null);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Pre-allocate 1,200 raindrop cylinder offsets & velocities
  const rainData = useMemo(() => {
    const positions = new Float32Array(RAIN_COUNT * 6);
    const offsetsX = new Float32Array(RAIN_COUNT);
    const offsetsY = new Float32Array(RAIN_COUNT);
    const offsetsZ = new Float32Array(RAIN_COUNT);
    const speeds = new Float32Array(RAIN_COUNT);
    const lengths = new Float32Array(RAIN_COUNT);

    for (let i = 0; i < RAIN_COUNT; i++) {
      const ang = ((i * 2.3999632) % (Math.PI * 2));
      const r = 3.2 + Math.sqrt(((i * 73.13) % 100) / 100) * 42;
      offsetsX[i] = Math.cos(ang) * r;
      offsetsY[i] = ((i * 19.37) % 34);
      offsetsZ[i] = Math.sin(ang) * r;
      speeds[i] = 28 + (i % 7) * 2.6;
      lengths[i] = 0.85 + (i % 5) * 0.22;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return {geom, positions, offsetsX, offsetsY, offsetsZ, speeds, lengths};
  }, []);

  // Pre-allocated sky lightning bolt jagged Line geometry (10 vertices)
  const boltGeom = useMemo(() => {
    const pts = new Float32Array(10 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    return {geom: g, pts};
  }, []);

  useEffect(() => () => {
    rainData.geom.dispose();
    boltGeom.geom.dispose();
  }, [boltGeom.geom, rainData.geom]);

  // Sparse glossy rain puddles tucked cleanly along downtown avenue shoulders (no cluttered center spots!)
  const puddles = useMemo(() => {
    const arr: Array<{x: number; z: number; rx: number; rz: number; rot: number}> = [];
    for (let i = 0; i < PUDDLE_COUNT; i++) {
      const ang = (i / PUDDLE_COUNT) * Math.PI * 2 + 0.35;
      const dist = 26 + ((i * 19.3) % 62);
      arr.push({
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        rx: 3.4 + (i % 3) * 1.1,
        rz: 1.8 + ((i + 1) % 3) * 0.7,
        rot: i * 0.92,
      });
    }
    return arr;
  }, []);

  // Populate all 26 glossy puddles in a single InstancedMesh draw call
  useEffect(() => {
    const pm = puddleMeshRef.current;
    if (!pm) return;
    puddles.forEach((pd, i) => {
      const yP = pd.x * pd.x + pd.z * pd.z <= 39 * 39 ? 0.132 : 0.022;
      _wDummy.position.set(pd.x, yP, pd.z);
      _wDummy.rotation.set(-Math.PI / 2, 0, pd.rot);
      _wDummy.scale.set(pd.rx, pd.rz, 1);
      _wDummy.updateMatrix();
      pm.setMatrixAt(i, _wDummy.matrix);
    });
    pm.instanceMatrix.needsUpdate = true;
  }, [puddles]);

  const ripplesRef = useRef<RippleSlot[]>(
    Array.from({length: RIPPLE_COUNT}, () => ({
      active: false,
      x: 0,
      z: 0,
      life: 0,
      maxLife: 0.45,
      maxRadius: 0.42,
    })),
  );
  const rippleCursorRef = useRef(0);

  const stormState = useRef({
    nextBoltTimer: 7.5,
    boltVisTimer: 0,
    pendingThunderTimer: -1,
  });

  useFrame(({camera}, delta) => {
    const dt = Math.min(delta, 0.05);
    const isClear = weatherMode === 'clear';
    const isStorm =
      weatherMode === 'storm' || (weatherMode === 'auto' && waveNumber >= 3);
    const isDrizzle = weatherMode === 'auto' && waveNumber < 3;

    const pPos = playerPosRef?.current;
    const refX = pPos ? pPos.x : camera.position.x;
    const refY = pPos ? pPos.y : 0;
    const refZ = pPos ? pPos.z : camera.position.z;

    // 1. Quality-Scaled Falling Rain Cylinder (HIGH: 900, MEDIUM: 500, FAST: 300; drawRange skips inactive vertices!)
    if (rainLinesRef.current && rainMatRef.current) {
      if (isClear) {
        rainLinesRef.current.visible = false;
      } else {
        rainLinesRef.current.visible = true;
        const maxQualityRain = Math.min(
          RAIN_COUNT,
          resolveGraphicsBudget(graphicsQuality, isSoftwareGl).rainCap,
        );
        const activeCount = isStorm
          ? maxQualityRain
          : Math.round(maxQualityRain * 0.65);
        rainData.geom.setDrawRange(0, activeCount * 2);

        const windX = isStorm ? -5.8 : -1.2;
        const windZ = isStorm ? 2.6 : 0.4;
        const speedMult = isStorm ? 1.38 : 0.88;
        const cx = camera.position.x;
        const cz = camera.position.z;
        const baseFloor = Math.max(0, refY - 2);

        const pos = rainData.positions;
        const {offsetsX, offsetsY, offsetsZ, speeds, lengths} = rainData;

        const rp = rainPartRef?.current;
        if (rp && rp.timer > 0) {
          rp.timer = Math.max(0, rp.timer - dt);
        }
        const partActive = Boolean(rp && rp.timer > 0 && rp.radius > 1);
        const partX = rp ? rp.x : 0;
        const partZ = rp ? rp.z : 0;
        const partR = rp ? rp.radius : 1;
        const partRSq = partR * partR;
        const partStr = rp ? rp.strength * Math.min(1, rp.timer * 2.5) : 0;
        const freezeR = freezeBubbleRadiusRef?.current ?? 0;
        const freezeRSq = freezeR * freezeR;

        for (let i = 0; i < activeCount; i++) {
          const idx = i * 6;
          let x = cx + offsetsX[i];
          let z = cz + offsetsZ[i];

          const inFreezeBubble =
            freezeR > 0.5 &&
            (x - refX) * (x - refX) + (z - refZ) * (z - refZ) < freezeRSq;

          if (!inFreezeBubble) {
            offsetsY[i] -= speeds[i] * speedMult * dt;
            if (offsetsY[i] < 0) {
              offsetsY[i] += 34;
            }
          }
          const y = baseFloor + offsetsY[i];
          const len = inFreezeBubble ? 0.14 : lengths[i] * (isStorm ? 1.45 : 0.92);
          let tiltX = inFreezeBubble ? 0 : windX * 0.048 * len;
          let tiltZ = inFreezeBubble ? 0 : windZ * 0.048 * len;

          if (partActive && !inFreezeBubble) {
            const pdx = x - partX;
            const pdz = z - partZ;
            const pd2 = pdx * pdx + pdz * pdz;
            if (pd2 < partRSq && pd2 > 0.04) {
              const pd = Math.sqrt(pd2);
              const push = (1 - pd / partR) * partStr;
              const nx = pdx / pd;
              const nz = pdz / pd;
              x += nx * push * 0.65;
              z += nz * push * 0.65;
              tiltX += nx * push * 0.42;
              tiltZ += nz * push * 0.42;
            }
          }

          pos[idx] = x;
          pos[idx + 1] = y;
          pos[idx + 2] = z;
          pos[idx + 3] = x + tiltX;
          pos[idx + 4] = y - len;
          pos[idx + 5] = z + tiltZ;
        }
        const attr = rainData.geom.getAttribute('position') as THREE.BufferAttribute;
        attr.needsUpdate = true;
        rainMatRef.current.opacity = isStorm ? 0.44 : 0.25;
      }
    }

    // 2. Subtle Sparse Raindrop Ripple Rings on Wet Asphalt
    const ripMesh = rippleMeshRef.current;
    if (ripMesh) {
      if (!isClear && Math.random() < (isStorm ? 0.55 : 0.28)) {
        const px = refX;
        const pz = refZ;
        const slot = ripplesRef.current[rippleCursorRef.current];
        rippleCursorRef.current = (rippleCursorRef.current + 1) % RIPPLE_COUNT;
        const ang = Math.random() * Math.PI * 2;
        const rad = 2.4 + Math.random() * 14.5;
        slot.active = true;
        slot.x = px + Math.cos(ang) * rad;
        slot.z = pz + Math.sin(ang) * rad;
        slot.maxLife = 0.28 + Math.random() * 0.16;
        slot.life = slot.maxLife;
        slot.maxRadius = 0.14 + Math.random() * 0.12;
      }
      let ripDirty = false;
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        const r = ripplesRef.current[i];
        if (!r.active) continue;
        ripDirty = true;
        if (isClear) {
          r.active = false;
          _wDummy.position.set(0, -999, 0);
          _wDummy.scale.set(0, 0, 0);
          _wDummy.updateMatrix();
          ripMesh.setMatrixAt(i, _wDummy.matrix);
          continue;
        }
        r.life -= dt;
        if (r.life <= 0) {
          r.active = false;
          _wDummy.position.set(0, -999, 0);
          _wDummy.scale.set(0, 0, 0);
          _wDummy.updateMatrix();
          ripMesh.setMatrixAt(i, _wDummy.matrix);
          continue;
        }
        const prog = 1 - r.life / r.maxLife;
        const sc = 0.08 + prog * r.maxRadius;
        const yElev = r.x * r.x + r.z * r.z <= 39 * 39 ? 0.145 : 0.032;
        _wDummy.position.set(r.x, yElev, r.z);
        _wDummy.rotation.set(-Math.PI / 2, 0, 0);
        _wDummy.scale.set(sc, sc, 1);
        _wDummy.updateMatrix();
        ripMesh.setMatrixAt(i, _wDummy.matrix);
      }
      if (ripDirty) {
        ripMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Storm Sky Lightning Bolts (every 8-14s in Wave 3+ / Storm mode -> 0.4s delayed Thunder Rumble!)
    const st = stormState.current;
    if (lightningFlashRef.current > 0) {
      lightningFlashRef.current = Math.max(0, lightningFlashRef.current - dt * 4.8);
    }
    if (st.pendingThunderTimer > 0) {
      st.pendingThunderTimer -= dt;
      if (st.pendingThunderTimer <= 0) {
        st.pendingThunderTimer = -1;
        gameAudio.playThunderRumble();
      }
    }
    if (st.boltVisTimer > 0) {
      st.boltVisTimer -= dt;
      if (skyBoltRef.current) skyBoltRef.current.visible = st.boltVisTimer > 0;
    } else if (skyBoltRef.current) {
      skyBoltRef.current.visible = false;
    }

    if (isStorm && !isDrizzle) {
      st.nextBoltTimer -= dt;
      if (st.nextBoltTimer <= 0) {
        st.nextBoltTimer = 8 + Math.random() * 6; // 8–14 seconds
        st.boltVisTimer = 0.24;
        st.pendingThunderTimer = 0.4; // Deep rolling thunder 0.4s after flash!
        lightningFlashRef.current = 1.0;

        // Build jagged sky cloud lightning arc across the skyline!
        const ang = Math.random() * Math.PI * 2;
        const dist = 65 + Math.random() * 55;
        let bx = refX + Math.cos(ang) * dist;
        let bz = refZ + Math.sin(ang) * dist;
        const pts = boltGeom.pts;
        for (let k = 0; k < 10; k++) {
          const y = 135 - k * 10.5;
          pts[k * 3] = bx + (Math.random() - 0.5) * 14;
          pts[k * 3 + 1] = y;
          pts[k * 3 + 2] = bz + (Math.random() - 0.5) * 14;
          bx += (Math.random() - 0.5) * 8;
          bz += (Math.random() - 0.5) * 8;
        }
        const bAttr = boltGeom.geom.getAttribute('position') as THREE.BufferAttribute;
        bAttr.needsUpdate = true;
        if (skyBoltRef.current) skyBoltRef.current.visible = true;
      }
    }
  });

  return (
    <group>
      {/* 1,200-Streak Falling Rain Cylinder */}
      <lineSegments
        ref={rainLinesRef}
        geometry={rainData.geom}
        frustumCulled={false}>
        <lineBasicMaterial
          ref={rainMatRef}
          color="#bae6fd"
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </lineSegments>

      {/* Expanding White Raindrop Splash Ripple Rings on Wet Asphalt (shadows OFF!) */}
      <instancedMesh
        ref={rippleMeshRef}
        args={[undefined, undefined, RIPPLE_COUNT]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <ringGeometry args={[0.72, 1.0, 14]} />
        <meshBasicMaterial
          color="#bae6fd"
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Sparse Instanced Glossy Rain Puddles along avenue shoulders (1 draw call) */}
      <instancedMesh
        ref={puddleMeshRef}
        args={[undefined, undefined, puddles.length]}
        visible={weatherMode !== 'clear'}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <circleGeometry args={[1, 14]} />
        <meshStandardMaterial
          color="#0a101c"
          roughness={0.08}
          metalness={0.42}
          transparent
          opacity={0.26}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Jagged Storm Cloud Sky Lightning Bolt */}
      <line
        ref={skyBoltRef as any}
        geometry={boltGeom.geom}
        visible={false}
        frustumCulled={false}>
        <lineBasicMaterial color="#e0f2fe" toneMapped={false} />
      </line>
    </group>
  );
});
