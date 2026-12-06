import * as THREE from 'three';

interface DamageSlot {
  active: boolean;
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  vy: number;
  baseScale: number;
}

const POOL_SIZE = 14;

/**
 * Zero-React, zero-DOM pooled 3D world-space floating damage numbers.
 * Replaces <Html> portals + setDamagePopups React state so hitting enemies
 * NEVER re-renders <Scene> or triggers DOM layout reflows!
 */
export class FloatingNumberPool {
  public readonly rootGroup = new THREE.Group();
  private slots: DamageSlot[] = [];
  private cursor = 0;

  constructor() {
    this.rootGroup.name = 'FloatingNumberPool';
    for (let i = 0; i < POOL_SIZE; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 192;
      canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 25;
      this.rootGroup.add(sprite);
      this.slots.push({
        active: false,
        sprite,
        canvas,
        ctx,
        tex,
        mat,
        life: 0,
        maxLife: 0.78,
        vy: 3.1,
        baseScale: 2.2,
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    amount: number,
    color: string,
    label?: string,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;

    const text = label ?? `-${Math.round(amount)}`;
    const isHeavy = amount >= 120 || Boolean(label);

    const {ctx, canvas} = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = isHeavy
      ? '900 40px "Impact", "Arial Black", sans-serif'
      : '900 34px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.95)';
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2 + 2);
    ctx.fillStyle = color || '#fbbf24';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
    slot.tex.needsUpdate = true;

    slot.active = true;
    slot.life = 0.78;
    slot.maxLife = 0.78;
    slot.vy = isHeavy ? 3.8 : 2.9;
    slot.baseScale = isHeavy ? 2.85 : 2.15;
    slot.mat.opacity = 1;
    slot.sprite.position.set(
      x + (Math.random() - 0.5) * 0.95,
      y + 2.25,
      z + (Math.random() - 0.5) * 0.95,
    );
    slot.sprite.scale.set(slot.baseScale * 1.45, slot.baseScale * 0.48, 1);
    slot.sprite.visible = true;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      const prog = 1 - s.life / s.maxLife;
      s.sprite.position.y += s.vy * dt * (1 - prog * 0.55);
      // Crisp pop-in scale punch then smooth settle
      const pop = prog < 0.14 ? 0.7 + (prog / 0.14) * 0.52 : 1.22 - (prog - 0.14) * 0.28;
      s.sprite.scale.set(s.baseScale * pop * 1.35, s.baseScale * pop * 0.45, 1);
      s.mat.opacity = Math.min(1, (s.life / s.maxLife) * 1.65);
    }
  }

  public clear(): void {
    for (const s of this.slots) {
      s.active = false;
      s.sprite.visible = false;
    }
  }

  public dispose(): void {
    for (const s of this.slots) {
      s.tex.dispose();
      s.mat.dispose();
    }
    this.slots.length = 0;
  }
}
