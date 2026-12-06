import * as THREE from 'three';

export type ImpactWord =
  | 'SMASH!'
  | 'KRACK!'
  | 'BOOM!'
  | 'SLASH!'
  | 'SHING!'
  | 'ZAP!'
  | 'VROOOM!'
  | 'CLANG!'
  | 'SERIOUS!'
  | 'BARRAGE!'
  | 'METEOR!'
  | 'KAMEHAMEHA!'
  | 'CLONE RUSH!'
  | 'SHURIKEN!'
  | 'GATLING!'
  | 'RED ROC!'
  | 'LAPSE BLUE!'
  | 'PURPLE!'
  | 'ONI GIRI!'
  | 'ENMA SLASH!'
  | 'AWAKENED!'
  | 'CRAAAASH!';

const WORD_STYLES: Record<ImpactWord, {fill: string; grad: string}> = {
  'SMASH!': {fill: '#fde047', grad: '#f97316'},
  'KRACK!': {fill: '#fef08a', grad: '#ef4444'},
  'BOOM!': {fill: '#ffedd5', grad: '#ea580c'},
  'SLASH!': {fill: '#fecdd3', grad: '#ff2a55'},
  'SHING!': {fill: '#cffafe', grad: '#22d3ee'},
  'ZAP!': {fill: '#f0abfc', grad: '#a855f7'},
  'VROOOM!': {fill: '#bae6fd', grad: '#38bdf8'},
  'CLANG!': {fill: '#ffffff', grad: '#fbbf24'},
  'SERIOUS!': {fill: '#fff7d6', grad: '#ef4444'},
  'BARRAGE!': {fill: '#fef08a', grad: '#f97316'},
  'METEOR!': {fill: '#fef08a', grad: '#38bdf8'},
  'KAMEHAMEHA!': {fill: '#e0f2fe', grad: '#0284c7'},
  'CLONE RUSH!': {fill: '#ffedd5', grad: '#f97316'},
  'SHURIKEN!': {fill: '#cffafe', grad: '#06b6d4'},
  'GATLING!': {fill: '#ffe4e6', grad: '#e11d48'},
  'RED ROC!': {fill: '#fef08a', grad: '#dc2626'},
  'LAPSE BLUE!': {fill: '#e0f2fe', grad: '#0ea5e9'},
  'PURPLE!': {fill: '#f5d0fe', grad: '#9333ea'},
  'ONI GIRI!': {fill: '#d1fae5', grad: '#10b981'},
  'ENMA SLASH!': {fill: '#e9d5ff', grad: '#10b981'},
  'AWAKENED!': {fill: '#ffffff', grad: '#f59e0b'},
  'CRAAAASH!': {fill: '#fef08a', grad: '#ea580c'},
};

interface TextSlot {
  active: boolean;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  x: number;
  y: number;
  z: number;
  vy: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

const MAX_IMPACT_SPRITES = 14;

/**
 * Pooled 3D Comic-Book Impact Text Sprites rendered with crisp procedural CanvasTextures
 * (thick black outlines, dynamic starburst backdrop, tilted bold comic sound-effect fonts).
 */
export class ImpactTextPool {
  public readonly rootGroup = new THREE.Group();
  private readonly textures: Partial<Record<ImpactWord, THREE.CanvasTexture>> = {};
  private readonly slots: TextSlot[] = [];
  private cursor = 0;

  constructor() {
    this.rootGroup.name = 'ImpactTextPool';
    const initialTex = this.getWordTexture('SMASH!');

    for (let i = 0; i < MAX_IMPACT_SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: initialTex,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 20;
      this.rootGroup.add(sprite);
      this.slots.push({
        active: false,
        sprite,
        mat,
        x: 0,
        y: -999,
        z: 0,
        vy: 3.5,
        baseScale: 4.5,
        life: 0,
        maxLife: 0.6,
      });
    }
  }

  private getWordTexture(word: ImpactWord): THREE.CanvasTexture {
    const existing = this.textures[word];
    if (existing) return existing;
    const built = this.buildWordTexture(word);
    this.textures[word] = built;
    return built;
  }

  private buildWordTexture(word: ImpactWord): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const st = WORD_STYLES[word];

    ctx.clearRect(0, 0, 512, 256);
    ctx.save();
    ctx.translate(256, 128);
    ctx.rotate(-0.12);

    // Jagged comic starburst backing
    ctx.beginPath();
    const spikes = 14;
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const rx = i % 2 === 0 ? 236 : 152;
      const ry = i % 2 === 0 ? 96 : 58;
      const px = Math.cos(ang) * rx;
      const py = Math.sin(ang) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 8, 20, 0.78)';
    ctx.fill();
    ctx.strokeStyle = st.grad;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Auto-scale tilted bold comic font so longer anime move names fit cleanly inside starburst
    const fontSize = word.length >= 10 ? 58 : word.length >= 8 ? 72 : 94;
    ctx.font = `italic 900 ${fontSize}px "Orbitron", "Impact", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#05040a';
    ctx.lineWidth = word.length >= 10 ? 16 : 22;
    ctx.strokeText(word, 0, 4);

    const gr = ctx.createLinearGradient(0, -48, 0, 48);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.35, st.fill);
    gr.addColorStop(1, st.grad);
    ctx.fillStyle = gr;
    ctx.fillText(word, 0, 4);

    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public spawn(word: ImpactWord, x: number, y: number, z: number, scale = 4.6): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_IMPACT_SPRITES;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 1.4;
    slot.y = y + 1.2 + Math.random() * 0.8;
    slot.z = z + (Math.random() - 0.5) * 1.4;
    slot.vy = 3.2;
    slot.baseScale = scale;
    slot.maxLife = 0.62;
    slot.life = slot.maxLife;
    slot.mat.map = this.getWordTexture(word);
    slot.mat.opacity = 1;
    slot.mat.needsUpdate = true;
    slot.sprite.visible = true;
    slot.sprite.position.set(slot.x, slot.y, slot.z);
    slot.sprite.scale.set(scale * 0.3, scale * 0.15, 1);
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
      s.y += s.vy * (1 - prog * 0.6) * dt;
      s.sprite.position.set(s.x, s.y, s.z);

      // Punchy elastic pop-in (0..0.22) -> hold -> quick fade out (0.65..1.0)
      const pop =
        prog < 0.22
          ? THREE.MathUtils.lerp(0.35, 1.18, prog / 0.22)
          : prog < 0.38
            ? THREE.MathUtils.lerp(1.18, 1.0, (prog - 0.22) / 0.16)
            : 1.0 + (prog - 0.38) * 0.15;
      s.sprite.scale.set(s.baseScale * pop, s.baseScale * 0.5 * pop, 1);
      s.mat.opacity = prog > 0.65 ? Math.max(0, (1 - prog) / 0.35) : 1;
    }
  }

  public dispose(): void {
    Object.values(this.textures).forEach((t) => t?.dispose());
    this.slots.forEach((s) => s.mat.dispose());
  }
}
