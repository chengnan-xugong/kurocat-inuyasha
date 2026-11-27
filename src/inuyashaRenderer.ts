import neutralUrl from './assets/inuyasha/neutral.png';
import idle1Url from './assets/inuyasha/idle_1.png';
import idle2Url from './assets/inuyasha/idle_2.png';
import idle3Url from './assets/inuyasha/idle_3.png';
import idle4Url from './assets/inuyasha/idle_4.png';
import pet1Url from './assets/inuyasha/pet_1.png';
import pet2Url from './assets/inuyasha/pet_2.png';
import pet3Url from './assets/inuyasha/pet_3.png';
import pet4Url from './assets/inuyasha/pet_4.png';
import pet5Url from './assets/inuyasha/pet_5.png';
import type1Url from './assets/inuyasha/type_1.png';
import type2Url from './assets/inuyasha/type_2.png';
import type3Url from './assets/inuyasha/type_3.png';
import type4Url from './assets/inuyasha/type_4.png';
import type5Url from './assets/inuyasha/type_5.png';

import type { DaFeiYuLayout } from './dafeiyuRenderer';

export type InuyashaExpr =
  | 'neutral'
  | 'idle1'
  | 'idle2'
  | 'idle3'
  | 'idle4'
  | 'pet1'
  | 'pet2'
  | 'pet3'
  | 'pet4'
  | 'pet5'
  | 'type1'
  | 'type2'
  | 'type3'
  | 'type4'
  | 'type5';

type SpriteMap = Record<InuyashaExpr, HTMLImageElement | null>;

const SPRITE_URLS: Record<InuyashaExpr, string> = {
  neutral: neutralUrl,
  idle1: idle1Url,
  idle2: idle2Url,
  idle3: idle3Url,
  idle4: idle4Url,
  pet1: pet1Url,
  pet2: pet2Url,
  pet3: pet3Url,
  pet4: pet4Url,
  pet5: pet5Url,
  type1: type1Url,
  type2: type2Url,
  type3: type3Url,
  type4: type4Url,
  type5: type5Url,
};

const IDLE_SEQUENCE: Array<{ key: InuyashaExpr; dwell: number }> = [
  { key: 'idle1', dwell: 2200 }, // 抬脚挠耳朵 (scratch ear like a puppy)
  { key: 'idle2', dwell: 3000 }, // 无聊 (bored)
  { key: 'idle3', dwell: 3500 }, // 犯困 (sleepy)
  { key: 'idle4', dwell: Infinity }, // 睡着 (asleep, holds until woken)
];

interface FloatParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'heart' | 'zzz';
}

/**
 * Inuyasha (犬夜叉) sprite companion renderer for KuroCat.
 *
 * Public surface mirrors DaFeiYuRenderer so catEngine.ts can drive it identically.
 * Animation logic (per user spec):
 *  - idle  : 抬脚挠耳(idle1) -> 无聊(idle2) -> 犯困(idle3) -> 睡着(idle4), in order, then sleeps.
 *  - pet   : pet1..pet5, increasingly shy/embarrassed as petEnergy rises.
 *  - typing: type1..type5, happy -> increasingly angry as typing speed rises.
 *  - privacy: most embarrassed frame (pet5) + hands-over-eyes feel via bob.
 */
export class InuyashaRenderer {
  private sprites: SpriteMap | null = null;

  private current: InuyashaExpr = 'neutral';
  private from: InuyashaExpr = 'neutral';
  private to: InuyashaExpr = 'neutral';
  private fade = 1; // 1 = fully showing `to`
  private fadeChangedAt = -10000;

  private idleIndex = 0;
  private idleStageAt = performance.now();

  private lastKeyAt = -10000;
  private lastKeyX = 0;
  private keyTimes: number[] = [];
  private typingTier: 0 | 1 | 2 | 3 | 4 | 5 = 0;

  private petTier: 0 | 1 | 2 | 3 | 4 | 5 = 0;

  private bodyBob = 0;
  private bodyTilt = 0;
  private bodyTiltTarget = 0;
  private bodyTiltVel = 0;
  private bodyShiftX = 0;
  private bodyShiftTarget = 0;
  private bodyShiftVel = 0;

  private particles: FloatParticle[] = [];
  private lastMouseClickAt = -10000;

  constructor() {
    // Sprites lazy-load on first render so the default cat skins never decode 15 PNGs.
  }

  private ensureSprites(): SpriteMap {
    if (!this.sprites) {
      const map = {} as SpriteMap;
      for (const key of Object.keys(SPRITE_URLS) as InuyashaExpr[]) {
        const img = new Image();
        img.decoding = 'async';
        img.src = SPRITE_URLS[key];
        map[key] = img;
      }
      this.sprites = map;
    }
    return this.sprites;
  }

  public releaseSprites(): void {
    if (this.sprites) {
      for (const img of Object.values(this.sprites)) {
        if (img) img.src = '';
      }
      this.sprites = null;
    }
  }

  public onPrivacyModeChanged(_active: boolean): void {
    /* nothing stateful to clear */
  }

  public onPrivacyTyping(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.42);
  }

  public resetLeftHandForMouse(): void {
    /* hands are baked into the sprite; nothing to reset */
  }

  public onMouseAction(now = performance.now()): void {
    this.lastMouseClickAt = now;
  }

  public getHandBusyState(now: number): { leftHeld: number; rightHeld: number; rightBusy: boolean } {
    const held = now - this.lastKeyAt < 150 ? 1 : 0;
    return { leftHeld: held, rightHeld: 0, rightBusy: false };
  }

  public triggerTailPreview(_pt: { x: number; y: number }, _layout: DaFeiYuLayout): void {
    // Inuyasha has no tail; keys are handled by expression + lean. No-op.
  }

  public onKeyDown(
    _vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
    _useTail: boolean,
  ): void {
    if (layout.privacyMode || repeat) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.lastKeyX = pt.x;
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.55);

    const charX = layout.is108 ? 268 : 192;
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    this.bodyTiltTarget = normX * 0.06;
    this.bodyShiftTarget = normX * (layout.is108 ? 14 : 9);
    void charX;
  }

  public onKeyUp(_vk: number): void {
    /* nothing to release */
  }

  private targetExpr(now: number, layout: DaFeiYuLayout): InuyashaExpr {
    if (layout.privacyMode) return 'pet5';

    const isPetting = layout.petEnergy > 0.12 && now - this.lastKeyAt > 700;
    const isTyping =
      now - this.lastKeyAt < 700 || (now - this.lastMouseClickAt < 700 && layout.mouseLeft);

    if (isTyping && !isPetting) {
      const tier = this.typingTier;
      return (('type' + Math.max(1, tier)) as InuyashaExpr) || 'type1';
    }

    if (isPetting) {
      const tier = this.petTier || 1;
      return (('pet' + Math.max(1, tier)) as InuyashaExpr) || 'pet1';
    }

    // idle sequence progression
    return IDLE_SEQUENCE[this.idleIndex].key;
  }

  private computeTiers(now: number, layout: DaFeiYuLayout): void {
    // Typing CPS -> 1..5 (happy -> angry)
    while (this.keyTimes.length && now - this.keyTimes[0] > 2500) this.keyTimes.shift();
    const cps = this.keyTimes.length / 2.5;
    const recentTyping = now - this.lastKeyAt < 900;
    let t = 0;
    if (recentTyping || cps > 0.6) {
      if (cps < 1.4) t = 1;
      else if (cps < 2.2) t = 2;
      else if (cps < 3.2) t = 3;
      else if (cps < 4.6) t = 4;
      else t = 5;
    }
    this.typingTier = t as 0 | 1 | 2 | 3 | 4 | 5;

    // Pet energy -> 1..5 (increasingly shy)
    const e = layout.petEnergy;
    let p = 0;
    if (e > 0.12) p = e > 0.72 ? 5 : e > 0.52 ? 4 : e > 0.34 ? 3 : e > 0.2 ? 2 : 1;
    this.petTier = p as 0 | 1 | 2 | 3 | 4 | 5;
  }

  private stepIdle(now: number): void {
    const stage = IDLE_SEQUENCE[this.idleIndex];
    if (stage.dwell === Infinity) return; // asleep until woken
    if (now - this.idleStageAt >= stage.dwell) {
      this.idleIndex = Math.min(IDLE_SEQUENCE.length - 1, this.idleIndex + 1);
      this.idleStageAt = now;
    }
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    this.bodyBob *= Math.exp(-12 * dt);

    const woken =
      now - this.lastKeyAt < 250 ||
      layout.petEnergy > 0.12 ||
      layout.mouseLeft ||
      layout.mouseRight ||
      now - layout.mouseActiveAt < 250;

    if (woken) {
      this.idleIndex = 0;
      this.idleStageAt = now;
    } else {
      this.stepIdle(now);
    }

    this.computeTiers(now, layout);
    const target = this.targetExpr(now, layout);

    if (target !== this.to) {
      this.from = this.to;
      this.to = target;
      this.fade = 0;
      this.fadeChangedAt = now;
    }
    this.fade = Math.min(1, this.fade + dt * 7);

    // body physics
    if (!(now - this.lastKeyAt < 900)) {
      this.bodyTiltTarget = 0;
      this.bodyShiftTarget = 0;
    }
    const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
    this.bodyShiftVel += shiftAcc * dt;
    this.bodyShiftX += this.bodyShiftVel * dt;
    const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
    this.bodyTiltVel += tiltAcc * dt;
    this.bodyTilt += this.bodyTiltVel * dt;

    // ambient particles
    if (layout.petEnergy > 0.5 && Math.random() < 0.04) {
      this.particles.push({
        x: (layout.is108 ? 268 : 192) + (Math.random() - 0.5) * 60,
        y: 120 + Math.random() * 20,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.6 - Math.random() * 0.6,
        life: 1,
        kind: 'heart',
      });
    }
    if (this.idleIndex === IDLE_SEQUENCE.length - 1 && Math.random() < 0.012) {
      this.particles.push({
        x: (layout.is108 ? 268 : 192) + 20 + (Math.random() - 0.5) * 20,
        y: 150,
        vx: 0.5,
        vy: -0.15,
        life: 1,
        kind: 'zzz',
      });
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * (dt * 60);
      p.y += p.vy * (dt * 60);
      p.life -= 0.02 * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private aspectOf(layout: DaFeiYuLayout): number {
    const sprites = this.ensureSprites();
    const base = sprites.neutral || sprites.idle1 || sprites.idle2;
    if (base && base.complete && base.naturalWidth > 0 && base.naturalHeight > 0) {
      return Math.max(1.0, Math.min(1.9, base.naturalHeight / base.naturalWidth));
    }
    void layout;
    return 1.57;
  }

  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
  ): void {
    const sprites = this.ensureSprites();
    const charX = layout.is108 ? 268 : 192;
    const baseCharY = layout.is108 ? 366 : 364;
    const breath = Math.sin(now * 0.0034) * 2.2 + this.bodyBob * 3.8;
    const cx = charX + this.bodyShiftX;
    const drawW = layout.is108 ? 268 : 262;
    const drawH = drawW * this.aspectOf(layout);
    const pivotOff = 40;
    const pivotY = baseCharY + breath - pivotOff;
    const peekP = Math.max(0, Math.min(1, peekAmount));

    const drawExpr = (key: InuyashaExpr, alpha: number): void => {
      const img = sprites[key];
      if (!img || !img.complete || img.naturalWidth <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, pivotY);
      ctx.rotate(this.bodyTilt);
      ctx.scale(1 + this.bodyBob * 0.02, 1 - this.bodyBob * 0.015);
      ctx.drawImage(img, -drawW * 0.5, -drawH + pivotOff, drawW, drawH);
      ctx.restore();
    };

    ctx.save();
    if (peekP < 0.05) {
      ctx.beginPath();
      ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
      ctx.clip();
    }
    if (this.fade < 1 && this.from !== this.to) {
      drawExpr(this.from, 1 - this.fade);
    }
    drawExpr(this.to, 1);
    ctx.restore();

    // blush when petted
    if (layout.petEnergy > 0.2 && !layout.privacyMode) {
      const lvl = Math.min(1, (layout.petEnergy - 0.2) / 0.5);
      const chY = -drawH + pivotOff + drawH * 0.5;
      const chX = drawW * 0.26;
      for (const sgn of [-1, 1]) {
        const grad = ctx.createRadialGradient(cx + sgn * chX, pivotY + chY, 2, cx + sgn * chX, pivotY + chY, 16);
        grad.addColorStop(0, `rgba(255, 120, 150, ${(lvl * 0.4).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx + sgn * chX, pivotY + chY, 16, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  public renderForeground(
    ctx: CanvasRenderingContext2D,
    _dt: number,
    _now: number,
    _layout: DaFeiYuLayout,
  ): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '15px sans-serif';
      ctx.fillText(p.kind === 'heart' ? '💖' : '💤', p.x, p.y);
      ctx.restore();
    }
  }

  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;
    const dir = isLeft ? 1 : -1;
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      ctx.save();
      ctx.translate(edgeX, py);
      ctx.scale(dir, 1);
      ctx.fillStyle = '#f4efe9';
      ctx.strokeStyle = '#6e665b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(14, 0, 8.2, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}
