import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';

export interface NameplateState {
  visible: boolean;
  name: string;
  title: string;
  level: number;
  accentColor: string;
  hpRatio: number; // 0..1 (-1 hides HP bar for main player if desired)
  showHpBar: boolean;
  superArmor?: boolean;
  tag?: string; // e.g., 'ALLY' or 'HERO'
}

function drawNameplateCanvas(
  ctx: CanvasRenderingContext2D,
  st: NameplateState,
): void {
  const W = 512;
  const H = 152;
  ctx.clearRect(0, 0, W, H);
  if (!st.visible) return;

  // Sleek dark translucent backdrop pill with sharp beveled accent border
  ctx.save();
  ctx.fillStyle = 'rgba(7, 11, 24, 0.84)';
  ctx.strokeStyle = st.superArmor ? '#fbbf24' : st.accentColor;
  ctx.lineWidth = st.superArmor ? 6 : 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, W - 28, st.showHpBar ? H - 24 : 96, 16);
  ctx.fill();
  ctx.stroke();

  // Top-left accent slash strip
  ctx.fillStyle = st.superArmor ? '#fbbf24' : st.accentColor;
  ctx.fillRect(24, 24, 9, st.showHpBar ? H - 44 : 74);

  // Power Level Badge ("LVL X") on top-right
  const badgeText = st.superArmor
    ? `ARMOR · LVL ${st.level}`
    : st.tag
      ? `${st.tag} · LVL ${st.level}`
      : `LVL ${st.level}`;
  ctx.font = '900 22px system-ui, -apple-system, sans-serif';
  const bw = Math.min(200, Math.max(96, ctx.measureText(badgeText).width + 26));
  const bx = W - 26 - bw;
  ctx.fillStyle = st.superArmor ? '#f59e0b' : st.accentColor;
  ctx.beginPath();
  ctx.roundRect(bx, 24, bw, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#070b18';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, bx + bw * 0.5, 42);

  // Character / Villain Name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 32px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 4;
  ctx.fillText(st.name.toUpperCase(), 44, 54);

  // Rank / Title subtitle
  ctx.shadowBlur = 0;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = st.superArmor ? '#fde68a' : '#cbd5e1';
  ctx.fillText(st.title, 44, 82);

  // Sleek 10-Segment Mini HP Bar
  if (st.showHpBar) {
    const barX = 44;
    const barY = 98;
    const barW = W - 70;
    const barH = 24;
    const ratio = Math.max(0, Math.min(1, st.hpRatio));

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 6);
    ctx.fill();

    if (ratio > 0) {
      const grad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      if (st.tag === 'ALLY') {
        grad.addColorStop(0, '#22d3ee');
        grad.addColorStop(1, '#34d399');
      } else if (st.superArmor) {
        grad.addColorStop(0, '#f59e0b');
        grad.addColorStop(1, '#fde047');
      } else {
        grad.addColorStop(0, st.accentColor);
        grad.addColorStop(1, '#fb7185');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(barX + 2, barY + 2, Math.max(4, (barW - 4) * ratio), barH - 4, 4);
      ctx.fill();
    }

    // Crisp 10-segment divider notches
    ctx.fillStyle = 'rgba(7, 11, 24, 0.72)';
    const segs = 10;
    for (let i = 1; i < segs; i++) {
      const sx = barX + (barW * i) / segs;
      ctx.fillRect(sx - 1.5, barY, 3, barH);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 6);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Crisp Billboarding 3D Overhead Nameplate Sprite (CanvasTexture).
 * Repaints only when label/HP%/armor/level changes for zero per-frame overhead.
 */
export const OverheadNameplate = React.memo(function OverheadNameplate({
  stateRef,
  yOffset = 3.2,
  scaleX = 4.2,
  scaleY = 1.25,
}: {
  stateRef: React.MutableRefObject<NameplateState>;
  yOffset?: number;
  scaleX?: number;
  scaleY?: number;
}) {
  const spriteRef = useRef<THREE.Sprite>(null);
  const lastKeyRef = useRef('');

  const {canvas, texture} = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 152;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return {canvas: c, texture: t};
  }, []);

  useEffect(() => () => {
    texture.dispose();
  }, [texture]);

  useFrame(() => {
    const sp = spriteRef.current;
    if (!sp) return;
    const st = stateRef.current;
    sp.visible = st.visible;
    if (!st.visible) return;

    const hpBucket = Math.round(Math.max(0, Math.min(1, st.hpRatio)) * 100);
    const key = `${st.name}|${st.title}|${st.level}|${st.accentColor}|${hpBucket}|${st.showHpBar ? 1 : 0}|${st.superArmor ? 1 : 0}|${st.tag ?? ''}`;
    if (key !== lastKeyRef.current) {
      lastKeyRef.current = key;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawNameplateCanvas(ctx, st);
        texture.needsUpdate = true;
      }
    }
  });

  return (
    <sprite
      ref={spriteRef}
      position={[0, yOffset, 0]}
      scale={[scaleX, scaleY, 1]}
      renderOrder={12}>
      <spriteMaterial
        map={texture}
        transparent
        depthTest={true}
        depthWrite={false}
        toneMapped={false}
      />
    </sprite>
  );
});
