// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

/**  --- Overlay component ---
 * A full-screen UI overlay component used to display game states
 * such as Start Menus, Pause Screens, Game Over, and Victory screens.
 * It renders a semi-transparent background with a title, optional description,
 * and a primary action button.
 */

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

/**
 * @param title - The main, large heading text to display (e.g., "GAME OVER").
 * @param description - Optional subtitle text to display below the title (e.g., "Final Score: 42").
 * @param actionLabel - The text to display inside the primary action button (e.g., "PLAY AGAIN").
 * @param onAction - Callback function executed when the user clicks the primary action button.
 * @param icon - Optional React node (like a Lucide icon) rendered inside the action button next to the label.
 * @param tone - The visual theme of the overlay which dictates background and hover colors. Defaults to 'neutral'. ('neutral' | 'danger' | 'victory')
 */
/** Focuses the referenced element on mount to ensure Enter works. */
export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Only focus if enabled is true
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope]'),
  ).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

/**
 * Auto-focuses the primary action button inside an overlay on mount and enables
 * D-pad arrow key focus navigation across focusable controls while cooperating
 * with `tv.tsx` (`useTvFocusRover`, `useTvModalStack`, and `TvScrollArea`).
 */
export function useOverlayFocusNavigation(
  containerRef: RefObject<HTMLElement>,
  autoFocus = true,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null &&
        !container.contains(activeScope) &&
        !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement &&
        active !== document.body &&
        container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [data-tv-focusable]',
          ),
        );
        const target =
          container.querySelector<HTMLElement>(
            '[data-testid="start-button"]',
          ) ??
          focusables.find(isVisible) ??
          focusables[0];
        target?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      const isDown = e.key === 'ArrowDown' || e.code === 'ArrowDown';
      const isUp = e.key === 'ArrowUp' || e.code === 'ArrowUp';
      const isRight = e.key === 'ArrowRight' || e.code === 'ArrowRight';
      const isLeft = e.key === 'ArrowLeft' || e.code === 'ArrowLeft';
      if (!isDown && !isUp && !isRight && !isLeft) return;

      const activeScope = getActiveTvScope();
      if (
        activeScope != null &&
        !currentContainer.contains(activeScope) &&
        !activeScope.contains(currentContainer)
      ) {
        return;
      }
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        !(active instanceof HTMLCanvasElement) &&
        !currentContainer.contains(active)
      ) {
        return;
      }

      const scopeRoot =
        activeScope != null && currentContainer.contains(activeScope)
          ? activeScope
          : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [data-tv-focusable]',
        ),
      ).filter(isVisible);
      if (!items.length) return;

      const isRtl =
        typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(scopeRoot).direction === 'rtl'
          : (document.documentElement?.dir || '').toLowerCase() === 'rtl';
      const isNext = isDown || (isRtl ? isLeft : isRight);
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const step = isNext ? 1 : -1;
      const next =
        index < 0
          ? items[0]
          : items[(index + step + items.length) % items.length];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, autoFocus]);
}

/**
 * Opens the referenced `<dialog>` element as a top-layer modal (`showModal()`)
 * and keeps it open while mounted.
 *
 * Sets `closedby="none"` (Chrome 134+, including Android TV WebView) so the
 * browser's `CloseWatcher` does not consume `Escape` / Android TV Back keys or
 * close the dialog on `START` screens, while keeping `cancel` / `close`
 * fallback listeners for engines without `closedby`.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal =
          typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) {
          dialog.removeAttribute('open');
        }
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) {
        openModal();
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, [dialogRef]);
}

/**
 * Full-screen terminal state modal (Start Menu, Pause Screen, Game Over, Victory).
 *
 * Renders a native `<dialog>` opened via `showModal()` in the browser top layer
 * so background canvas and HUD elements are automatically marked `inert`.
 * Because `showModal()` places `<dialog>` in the top layer above all CSS
 * `z-index` stacking contexts, pass any secondary buttons or panels (such as a
 * "Quit to Menu" or "How to Play" button) as `children` inside `<Overlay>`—or
 * use `MenuOverlay`—rather than rendering sibling `z-index` elements outside it.
 */
export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md">
          <h1
            id={titleId}
            className="text-3xl md:text-5xl font-black mb-4 text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-lg md:text-2xl mb-8 text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`bg-white text-black px-6 md:px-8 py-2 md:py-3 rounded-full font-bold text-lg md:text-xl transition-colors flex items-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
}

/**
 * A highly resilient menu wrapper that statically decouples scrolling from flexbox alignment.
 * It strictly avoids the clipping bug on mobile by preventing flex justify-center from being assigned
 * to the overflow-y-auto boundary. Plugs seamlessly into the AI's generation workflows.
 * The inner children should provide their own box styling (e.g., w-full max-w-md bg-slate-900 rounded).
 *
 * Kept as a `zIndex`-positioned `<div role="dialog" aria-modal="true" data-playground-modal="true">`
 * (backed by the host modal containment runtime) rather than a top-layer `showModal()` `<dialog>`,
 * so custom settings panels, confirmation `div`s, or toasts with a higher `zIndex` can still stack
 * above `MenuOverlay` without being trapped underneath the browser top layer.
 */
export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
}: MenuOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>(
      'h1, h2, h3, [role="heading"]',
    );
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) {
        heading.id = fallbackTitleId;
      }
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto w-full max-w-md flex flex-col items-center">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse or touch). */
export interface PointerState {
  /** The X coordinate of the pointer. */
  x: number;
  /** The Y coordinate of the pointer. */
  y: number;
  /** Whether the pointer is currently pressed down. */
  down: boolean;
}

/** A snapshot of the input state at a specific frame. */
export interface InputSnapshot {
  /** Map of actions to their active state. */
  actions: Record<InputAction, boolean>;
  /** The current state of the pointer. */
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  /** Injected by Android TV WebView when the host handles the Back key. */
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

/**
 * Initializes all input actions to a default 'false' state.
 */
const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

/**
 * Calculates the pointer's logical X/Y coordinates on the canvas.
 */
const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  const x = (event.clientX - rect.left) * (width / rect.width);
  const y = (event.clientY - rect.top) * (height / rect.height);
  return {x, y};
};

/**
 * Hook to capture and manage user input (keyboard and pointer).
 * @param canvasRef Reference to the game canvas element.
 * @param enabled Whether input capture is enabled.
 * @param logicalSize Optional logical size of the canvas for coordinate scaling.
 * @returns A mutable ref containing the current input snapshot.
 */
export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(
          event.key,
        ) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          event.code,
        );
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches(
            'button:not([disabled]), [data-tv-focusable], input, select, textarea',
          );
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-overlay-container], [data-tv-scope]',
          ),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          canvas.isConnected &&
          typeof canvas.setPointerCapture === 'function'
        ) {
          canvas.setPointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError from synthetic or stale pointerIds.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: true,
      };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          typeof canvas.releasePointerCapture === 'function' &&
          canvas.hasPointerCapture(event.pointerId)
        ) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError when pointer capture was already lost.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: false,
      };
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      if (inputRef.current.pointer) {
        inputRef.current.pointer.down = false;
      }
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled]);

  return inputRef;
};

/**
 * audio.ts — procedural sound effects via the Web Audio API.
 *
 * No asset files, no network: every sound is synthesized on the fly. Import the
 * shared `gameAudio` singleton, insert required SFX methods, and call them:
 *
 *   import { gameAudio } from './utils/helper';
 *
 *   // After inserting playArcadeLaser:
 *   gameAudio.playArcadeLaser();         // on shoot
 *
 * Autoplay: browsers block audio until the first user gesture. This module
 * unlocks itself on the first pointer/key/touch event, and every play call also
 * resumes the context — so it is safe to call any method at any time; calls made
 * before the first interaction simply no-op instead of throwing.
 *
 * Volume & mute are global (master): gameAudio.setVolume(0.4),
 * gameAudio.toggleMute().
 */

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxMaster: GainNode | null = null;
  private muted = false; // SFX muted
  private volume = 0.6; // master volume, 0..1

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted?: boolean}>;
        if (typeof customEvent.detail?.muted === 'boolean') {
          this.setMuted(customEvent.detail.muted);
        }
      });
    }
  }

  // --- Context lifecycle -----------------------------------------------------

  /**
   * Lazily create the AudioContext + master gain on first use. Returns null when
   * Web Audio is unavailable (e.g. during SSR), in which case all play calls
   * become no-ops.
   */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) {
      console.warn('[audio] Web Audio API not supported');
      return null;
    }

    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.sfxMaster = this.ctx.createGain();
    this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.sfxMaster.gain.setValueAtTime(
      this.muted ? 0 : 1,
      this.ctx.currentTime,
    );
    this.sfxMaster.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.attachUnlock();
    return this.ctx;
  }

  /** Resume the context on the first user gesture (one-shot). */
  private attachUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      void this.ctx?.resume().catch(() => {});
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock);
  }

  /** Manually resume the context — call from a click handler if needed. */
  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  }

  /** Prepare to play a one-shot. Returns null when muted or unavailable. */
  private begin(): Beat | null {
    const ctx = this.ensure();
    const out = this.sfxMaster;
    if (!ctx || !out || this.muted) return null;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return {ctx, out, now: ctx.currentTime};
  }

  // --- Master controls -------------------------------------------------------

  /** Set master volume (0..1). Affects SFX. */
  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (
      this.master &&
      this.ctx &&
      !this.muted &&
      Number.isFinite(this.ctx.currentTime)
    ) {
      this.master.gain.setValueAtTime(
        this.volume,
        Math.max(0, this.ctx.currentTime),
      );
    }
  }

  /** Toggle global SFX mute. Returns the new muted state. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.sfxMaster && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      this.sfxMaster.gain.setValueAtTime(
        muted ? 0 : 1,
        Math.max(0, this.ctx.currentTime),
      );
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  // --- Synthesis helpers -----------------------------------------------------

  /** Schedule one enveloped oscillator. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private blip(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      glide?: 'exp' | 'lin';
    },
  ) {
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(o.freq) ||
      !Number.isFinite(o.dur) ||
      o.dur <= 0
    ) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const isLinear = (o.glide ?? 'exp') === 'lin';
    const startFreq = isLinear ? o.freq : Math.max(1, o.freq);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(startFreq, startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      if (isLinear) {
        osc.frequency.linearRampToValueAtTime(o.freqTo, startAt + dur);
      } else {
        // Exponential ramps cannot target <= 0.
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, o.freqTo),
          startAt + dur,
        );
      }
    }

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.15;
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    osc.connect(g);
    g.connect(out);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  }

  /** Schedule a filtered white-noise burst (impacts, explosions). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private noiseBurst(
    b: Beat,
    at: number,
    o: {dur: number; gain?: number; from?: number; to?: number},
  ) {
    if (!Number.isFinite(at) || !Number.isFinite(o.dur) || o.dur <= 0) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const fromFreq =
      o.from !== undefined && Number.isFinite(o.from)
        ? Math.max(1, o.from)
        : 1000;
    const toFreq =
      o.to !== undefined && Number.isFinite(o.to) ? Math.max(1, o.to) : 80;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(fromFreq, startAt);
    filter.frequency.exponentialRampToValueAtTime(toFreq, startAt + dur);

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.18;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(startAt);
    src.stop(startAt + dur);
  }

  /** Small random multiplier so rapid-fire sounds don't feel robotic. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  // --- Sound effects ---------------------------------------------------------

  /** Generic one-shot tone — escape hatch for custom blips. */
  playTone(o: {
    type?: OscillatorType;
    freq: number;
    freqTo?: number;
    dur?: number;
    gain?: number;
  }) {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, {
      type: o.type,
      freq: o.freq,
      freqTo: o.freqTo,
      dur: o.dur ?? 0.15,
      gain: o.gain,
    });
  }

  // INSERT_SFX_HERE
  /** Realistic Layered Heavy Punch: 45Hz sub-bass chest thump + sharp air-crack burst + concrete rattle. */
  playMeleePunch() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    // 45Hz sub-bass chest thump
    this.blip(b, b.now, { type: 'sine', freq: 92 * v, freqTo: 42 * v, dur: 0.22, gain: 0.26 });
    this.blip(b, b.now, { type: 'triangle', freq: 165 * v, freqTo: 45 * v, dur: 0.14, gain: 0.18 });
    // Sharp high-frequency air-crack transient
    this.noiseBurst(b, b.now, { dur: 0.055, gain: 0.17, from: 4800, to: 900 });
    // Low-mid concrete grit rattle
    this.noiseBurst(b, b.now + 0.025, { dur: 0.14, gain: 0.12, from: 640, to: 95 });
  }

  playChiptuneExplosion() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.noiseBurst(b, b.now, { dur: 0.4, gain: 0.2, from: 1000, to: 100 });
    this.blip(b, b.now, { type: 'triangle', freq: 160 * v, freqTo: 30 * v, dur: 0.35, gain: 0.25 });
  }

  /** Realistic Layered Plasma Blast: rumbling plasma roar + high-voltage crackle + distant boom. */
  playArcadeLaser() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const dur = 0.26;
    const osc = b.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1450 * v, b.now);
    osc.frequency.exponentialRampToValueAtTime(62 * v, b.now + dur);
    const filter = b.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 4.5;
    filter.frequency.setValueAtTime(2600 * v, b.now);
    filter.frequency.exponentialRampToValueAtTime(120 * v, b.now + dur);
    const gain = b.ctx.createGain();
    gain.gain.setValueAtTime(0.14, b.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, b.now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(b.out);
    osc.start(b.now);
    osc.stop(b.now + dur);
    // High-voltage crackle + distant echoing plasma thump
    this.noiseBurst(b, b.now, { dur: 0.14, gain: 0.14, from: 5600, to: 1600 });
    this.blip(b, b.now + 0.04, { type: 'sine', freq: 84 * v, freqTo: 36, dur: 0.34, gain: 0.18 });
  }

  playRetroJump() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'square', freq: 150 * v, freqTo: 600 * v, dur: 0.15, gain: 0.1 });
  }

  playJumpLandingThud() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 140 * v, freqTo: 35 * v, dur: 0.16, gain: 0.15 });
    this.noiseBurst(b, b.now, { dur: 0.12, gain: 0.08, from: 300, to: 60 });
  }

  playPowerupChime() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.06, { type: 'sine', freq: freq * v, dur: 0.15, gain: 0.06 });
    });
  }

  /** Realistic Blades & Armored Hits: crisp resonant metallic ring + sharp spark hiss + weight thump. */
  playSwordClash() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'triangle', freq: 1960 * v, freqTo: 1840 * v, dur: 0.34, gain: 0.11 });
    this.blip(b, b.now, { type: 'sine', freq: 2880 * v, freqTo: 2680 * v, dur: 0.28, gain: 0.08 });
    this.blip(b, b.now, { type: 'sine', freq: 4180 * v, dur: 0.18, gain: 0.055 });
    this.blip(b, b.now, { type: 'sine', freq: 112 * v, freqTo: 45, dur: 0.12, gain: 0.13 });
    // Sharp metallic spark hiss
    this.noiseBurst(b, b.now, { dur: 0.13, gain: 0.14, from: 6200, to: 1800 });
  }

  playGeneralDamage() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 180, dur: 0.1, gain: 0.22 });
    this.blip(b, b.now + 0.1, {
      type: 'sawtooth',
      freq: 90,
      dur: 0.15,
      gain: 0.22,
    });
  }

  playCrispClick() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 1200 * v, dur: 0.015, gain: 0.1 });
  }

  playVictoryFanfare() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.00, 523.25];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.1, { type: 'sawtooth', freq: freq * v, dur: 0.4, gain: 0.06 });
      this.blip(b, b.now + i * 0.1, { type: 'sine', freq: freq * v, dur: 0.4, gain: 0.04 });
    });
    const chordTime = notes.length * 0.1;
    notes.forEach((freq) => {
      this.blip(b, b.now + chordTime, { type: 'triangle', freq: freq * v, dur: 0.8, gain: 0.06 });
    });
  }

  playDefeatMotif() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [311.13, 261.63, 246.94, 196.00];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.15, { type: 'sawtooth', freq: freq * v, dur: 0.3, gain: 0.08 });
      this.blip(b, b.now + i * 0.15, { type: 'sine', freq: freq * 0.5 * v, dur: 0.35, gain: 0.06 });
    });
  }

  playAwakeningHum() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sawtooth', freq: 110 * v, freqTo: 440 * v, dur: 0.55, gain: 0.14 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 220 * v, freqTo: 880 * v, dur: 0.5, gain: 0.11 });
    this.noiseBurst(b, b.now, { dur: 0.35, gain: 0.12, from: 2200, to: 420 });
  }

  playEngineRev() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sawtooth', freq: 68 * v, freqTo: 128 * v, dur: 0.14, gain: 0.07 });
    this.blip(b, b.now, { type: 'triangle', freq: 44 * v, freqTo: 82 * v, dur: 0.16, gain: 0.08 });
  }

  playImpactBassDrop() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 150, freqTo: 28, dur: 0.45, gain: 0.28 });
    this.noiseBurst(b, b.now, { dur: 0.32, gain: 0.18, from: 1400, to: 90 });
  }

  playBossHorn() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 92, freqTo: 78, dur: 0.95, gain: 0.16 });
    this.blip(b, b.now + 0.04, { type: 'sawtooth', freq: 138, freqTo: 117, dur: 0.9, gain: 0.11 });
    this.blip(b, b.now, { type: 'sine', freq: 55, freqTo: 46, dur: 1.0, gain: 0.22 });
    this.noiseBurst(b, b.now, { dur: 0.25, gain: 0.09, from: 900, to: 180 });
  }

  playLightningStrike() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.noiseBurst(b, b.now, { dur: 0.28, gain: 0.24, from: 4200, to: 140 });
    this.blip(b, b.now, { type: 'sawtooth', freq: 1400 * v, freqTo: 75 * v, dur: 0.22, gain: 0.14 });
    this.blip(b, b.now + 0.04, { type: 'sine', freq: 120, freqTo: 32, dur: 0.4, gain: 0.24 });
  }

  /** TITAN-ZERO Heavy Chest-Rattling Kinetic Impact: 42Hz sub-bass drop + high-frequency sonic-boom air crack + rumbling concrete crunch. */
  playTitanHeavyImpact(power = 1.0) {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.05);
    const p = Math.max(0.55, Math.min(1.6, power));
    // 1. Deep 42Hz sub-bass chest drop
    this.blip(b, b.now, { type: 'sine', freq: 96 * v, freqTo: 42, dur: 0.24 * p, gain: 0.34 * p });
    this.blip(b, b.now + 0.025, { type: 'sine', freq: 44 * v, freqTo: 26, dur: 0.48 * p, gain: 0.3 * p });
    this.blip(b, b.now, { type: 'triangle', freq: 155 * v, freqTo: 42, dur: 0.18 * p, gain: 0.2 * p });
    // 2. Crisp high-frequency sonic-boom air crack
    this.noiseBurst(b, b.now, { dur: 0.065, gain: 0.26 * p, from: 6800, to: 1150 });
    // 3. Low rumbling concrete crunch & asphalt grit
    this.noiseBurst(b, b.now + 0.02, { dur: 0.32 * p, gain: 0.22 * p, from: 620, to: 58 });
    this.noiseBurst(b, b.now + 0.09, { dur: 0.18 * p, gain: 0.13 * p, from: 1900, to: 260 });
  }

  /** Heavy layered slam: 45Hz sub-bass chest thump + sharp air-crack + crumbling concrete rattle. */
  playCraterRumble(power = 1.0) {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.06);
    const p = Math.max(0.5, Math.min(1.5, power));
    // Deep 45Hz sub-bass chest thump + low seismic decay
    this.blip(b, b.now, { type: 'sine', freq: 72 * v, freqTo: 42, dur: 0.26 * p, gain: 0.34 * p });
    this.blip(b, b.now + 0.03, { type: 'sine', freq: 52 * v, freqTo: 24, dur: 0.62 * p, gain: 0.28 * p });
    this.blip(b, b.now, { type: 'triangle', freq: 148 * v, freqTo: 38, dur: 0.32, gain: 0.2 * p });
    // Sharp high-frequency air-crack shock transient
    this.noiseBurst(b, b.now, { dur: 0.075, gain: 0.24 * p, from: 5400, to: 880 });
    // Crumbling low-mid concrete & asphalt rattle staggered after impact
    this.noiseBurst(b, b.now + 0.02, { dur: 0.45 * p, gain: 0.22 * p, from: 720, to: 65 });
    this.noiseBurst(b, b.now + 0.1, { dur: 0.16, gain: 0.12, from: 2200, to: 420 });
    this.noiseBurst(b, b.now + 0.22, { dur: 0.2, gain: 0.1, from: 1600, to: 280 });
    this.noiseBurst(b, b.now + 0.36, { dur: 0.18, gain: 0.07, from: 1200, to: 200 });
  }

  /** Sizzling molten scorch / steam / electric crackle. */
  playSizzleSteam() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, { dur: 0.32, gain: 0.11, from: 5200, to: 1100 });
    this.blip(b, b.now + 0.02, { type: 'sawtooth', freq: 620, freqTo: 180, dur: 0.16, gain: 0.05 });
  }

  /** Pressurized fire hydrant burst & metallic snap. */
  playHydrantSnap() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'triangle', freq: 480, freqTo: 110, dur: 0.12, gain: 0.16 });
    this.noiseBurst(b, b.now + 0.04, { dur: 0.48, gain: 0.15, from: 3800, to: 1400 });
  }

  /** Loud metallic Perfect Parry CLANG with harmonic overtones & sub impact. */
  playParryClang() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.03);
    this.blip(b, b.now, { type: 'sine', freq: 1480 * v, freqTo: 1320 * v, dur: 0.45, gain: 0.22 });
    this.blip(b, b.now, { type: 'triangle', freq: 2340 * v, dur: 0.36, gain: 0.16 });
    this.blip(b, b.now, { type: 'square', freq: 3180 * v, dur: 0.22, gain: 0.09 });
    this.blip(b, b.now, { type: 'sine', freq: 140, freqTo: 42, dur: 0.25, gain: 0.22 });
    this.noiseBurst(b, b.now, { dur: 0.09, gain: 0.16, from: 5000, to: 1200 });
  }

  /** Deep Awakening transformation power-up roar + rising harmonic sweep. */
  playAwakeningRoar() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 68, freqTo: 196, dur: 1.05, gain: 0.18 });
    this.blip(b, b.now, { type: 'sine', freq: 52, freqTo: 130, dur: 1.15, gain: 0.28 });
    this.blip(b, b.now + 0.14, { type: 'triangle', freq: 261.63, freqTo: 783.99, dur: 0.85, gain: 0.12 });
    this.noiseBurst(b, b.now, { dur: 0.9, gain: 0.14, from: 400, to: 2600 });
  }

  /** Sharp high-pitched teleport chirp for Solaris phase-blink follow-up. */
  playTeleportChirp() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 2200, freqTo: 620, dur: 0.08, gain: 0.16 });
    this.blip(b, b.now + 0.05, { type: 'triangle', freq: 920, freqTo: 2900, dur: 0.11, gain: 0.14 });
  }

  /** Springy elastic bounce sound for Vector projectile deflection. */
  playRubberBounce() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 180, freqTo: 520, dur: 0.14, gain: 0.2 });
    this.blip(b, b.now + 0.08, { type: 'triangle', freq: 520, freqTo: 240, dur: 0.12, gain: 0.14 });
  }

  /** Rhythmic spring-loaded piston thump burst for Vector's E Piston Volley. */
  playElasticPistonThump() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.08);
    this.blip(b, b.now, { type: 'sine', freq: 130 * v, freqTo: 48 * v, dur: 0.11, gain: 0.22 });
    this.blip(b, b.now + 0.015, { type: 'triangle', freq: 240 * v, freqTo: 460 * v, dur: 0.06, gain: 0.12 });
    this.noiseBurst(b, b.now, { dur: 0.05, gain: 0.14, from: 4200, to: 850 });
  }

  /** Joyful energetic rhythmic percussion-synth beat + electric surge for Vector's R Radiant Awakening. */
  playRadiantBeat() {
    const b = this.begin();
    if (!b) return;
    // Energetic bouncy 4-hit percussive tom-drum cadence
    const times = [0, 0.13, 0.26, 0.42, 0.56];
    const pitches = [110, 148, 128, 176, 220];
    times.forEach((dt, i) => {
      this.blip(b, b.now + dt, { type: 'sine', freq: pitches[i], freqTo: 52, dur: 0.12, gain: 0.24 });
      this.blip(b, b.now + dt, { type: 'triangle', freq: pitches[i] * 2.1, freqTo: pitches[i], dur: 0.07, gain: 0.12 });
    });
    // Bright white-gold electric chime pulse
    this.blip(b, b.now + 0.05, { type: 'sine', freq: 880, freqTo: 1760, dur: 0.35, gain: 0.12 });
    this.noiseBurst(b, b.now, { dur: 0.18, gain: 0.16, from: 5400, to: 620 });
  }

  /** Rising hum + crackling wind pulse while holding V to manually charge energy. */
  playChargeHumPulse(chargePct = 0.5) {
    const b = this.begin();
    if (!b) return;
    const base = 95 + chargePct * 115;
    this.blip(b, b.now, { type: 'sawtooth', freq: base, freqTo: base * 1.18, dur: 0.22, gain: 0.08 });
    this.blip(b, b.now, { type: 'sine', freq: base * 0.5, freqTo: base * 0.58, dur: 0.24, gain: 0.12 });
    this.noiseBurst(b, b.now, { dur: 0.2, gain: 0.06, from: 1600, to: 420 });
  }

  /** Heavy concrete crunch when slamming a boss into a skyscraper wall. */
  playWallCrunch() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 115, freqTo: 26, dur: 0.36, gain: 0.28 });
    this.noiseBurst(b, b.now, { dur: 0.28, gain: 0.24, from: 2200, to: 140 });
    this.noiseBurst(b, b.now + 0.09, { dur: 0.18, gain: 0.14, from: 4800, to: 1200 });
  }

  /** Massive Dramatic KO cinematic sub-bass drop & shockwave boom. */
  playDramaticBassDrop() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 135, freqTo: 22, dur: 0.85, gain: 0.34 });
    this.blip(b, b.now, { type: 'triangle', freq: 210, freqTo: 32, dur: 0.55, gain: 0.22 });
    this.blip(b, b.now + 0.03, { type: 'sawtooth', freq: 88, freqTo: 28, dur: 0.65, gain: 0.14 });
    this.noiseBurst(b, b.now, { dur: 0.55, gain: 0.24, from: 1800, to: 55 });
  }

  /** Towering downward hyperbeam roar + sub-bass column blast. */
  playDramaticBeamBlast() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 180, freqTo: 62, dur: 1.15, gain: 0.2 });
    this.blip(b, b.now, { type: 'sine', freq: 110, freqTo: 26, dur: 1.2, gain: 0.3 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 520, freqTo: 140, dur: 0.9, gain: 0.14 });
    this.noiseBurst(b, b.now, { dur: 1.1, gain: 0.22, from: 3200, to: 120 });
  }

  /** Crystalline stasis hum when Aether-Six's Zero-Point Barrier pauses a projectile mid-air. */
  playStasisBarrier() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 1180, freqTo: 1760, dur: 0.22, gain: 0.14 });
    this.blip(b, b.now + 0.04, { type: 'triangle', freq: 590, freqTo: 880, dur: 0.28, gain: 0.11 });
  }

  /** Deep resonant space-shimmer swell when Starfield Sanctum cosmic dome expands. */
  playCosmicDomeExpand() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 88, freqTo: 36, dur: 0.95, gain: 0.28 });
    this.blip(b, b.now + 0.05, { type: 'triangle', freq: 660, freqTo: 1320, dur: 0.72, gain: 0.12 });
    this.blip(b, b.now + 0.12, { type: 'sine', freq: 990, freqTo: 1980, dur: 0.65, gain: 0.09 });
    this.noiseBurst(b, b.now, { dur: 0.5, gain: 0.14, from: 2800, to: 180 });
  }

  /** Sharp metallic katana-draw glint ring for Kensai Cross-Slash Dash windup. */
  playBladeDrawChime() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'triangle', freq: 1480, freqTo: 2420, dur: 0.2, gain: 0.16 });
    this.blip(b, b.now + 0.03, { type: 'sine', freq: 2960, freqTo: 1980, dur: 0.26, gain: 0.1 });
    this.noiseBurst(b, b.now, { dur: 0.12, gain: 0.12, from: 5200, to: 1400 });
  }

  /** Spiraling emerald blade cyclone roar for Kensai Q & Nine-Blade Phantom detonation. */
  playEmeraldWaveRoar() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 240, freqTo: 72, dur: 0.78, gain: 0.2 });
    this.blip(b, b.now, { type: 'sine', freq: 120, freqTo: 28, dur: 0.85, gain: 0.3 });
    this.blip(b, b.now + 0.05, { type: 'triangle', freq: 920, freqTo: 340, dur: 0.45, gain: 0.15 });
    this.noiseBurst(b, b.now, { dur: 0.65, gain: 0.24, from: 3800, to: 160 });
  }

  /** Crisp energetic tag-swap whoosh + rising harmonic chime when pressing B. */
  playTagSwap() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'triangle', freq: 520, freqTo: 1240, dur: 0.16, gain: 0.16 });
    this.blip(b, b.now + 0.05, { type: 'sine', freq: 780, freqTo: 1560, dur: 0.18, gain: 0.14 });
    this.noiseBurst(b, b.now, { dur: 0.14, gain: 0.11, from: 2600, to: 700 });
  }

  /** Dual Tag-Team Ultimate synchronized twin-chord bass drop + resonance roar. */
  playTagTeamBurst() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 150, freqTo: 24, dur: 0.95, gain: 0.34 });
    this.blip(b, b.now, { type: 'sawtooth', freq: 260, freqTo: 82, dur: 0.85, gain: 0.2 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 587, freqTo: 880, dur: 0.42, gain: 0.16 });
    this.blip(b, b.now + 0.14, { type: 'triangle', freq: 880, freqTo: 1320, dur: 0.48, gain: 0.15 });
    this.noiseBurst(b, b.now, { dur: 0.72, gain: 0.25, from: 2400, to: 85 });
  }

  /** Movie-style Hero Intro soundscape: deep trailer sub-bass swell + rising city wind. */
  playIntroSoundscape() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 38, freqTo: 72, dur: 1.45, gain: 0.26, glide: 'lin' });
    this.blip(b, b.now + 0.1, { type: 'sawtooth', freq: 65, freqTo: 98, dur: 1.35, gain: 0.08, glide: 'lin' });
    this.noiseBurst(b, b.now, { dur: 1.6, gain: 0.12, from: 220, to: 1450 });
  }

  /** Soft atmospheric city wind whoosh for Hero Intro Shot 1. */
  playIntroCityWind() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, { dur: 1.45, gain: 0.11, from: 680, to: 180 });
    this.noiseBurst(b, b.now + 0.25, { dur: 1.1, gain: 0.08, from: 1100, to: 260 });
    this.blip(b, b.now, { type: 'sine', freq: 62, freqTo: 48, dur: 1.2, gain: 0.08, glide: 'lin' });
  }

  /** Crisp ninja smoke-puff burst for Kaze's Holo-Decoy summon & vanish. */
  playIntroSmokeBurst() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.06);
    this.blip(b, b.now, { type: 'sine', freq: 135 * v, freqTo: 42, dur: 0.16, gain: 0.22 });
    this.noiseBurst(b, b.now, { dur: 0.34, gain: 0.2, from: 2800, to: 260 });
  }

  /** Hollow wooden clack + crisp smoke poof for Kaze's Substitution Decoy passive. */
  playWoodDecoyClack() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.05);
    // Crisp resonant hollow hardwood clack transient
    this.blip(b, b.now, { type: 'triangle', freq: 760 * v, freqTo: 290 * v, dur: 0.055, gain: 0.26 });
    this.blip(b, b.now + 0.015, { type: 'sine', freq: 1180 * v, freqTo: 420 * v, dur: 0.045, gain: 0.18 });
    // White smoke burst poof + high-speed blink zip
    this.noiseBurst(b, b.now, { dur: 0.26, gain: 0.2, from: 3200, to: 340 });
    this.blip(b, b.now + 0.04, { type: 'sine', freq: 920, freqTo: 2240, dur: 0.11, gain: 0.12 });
  }

  /** Howling spiraling wind vortex charge for Kaze's Q Tempest Vortex. */
  playHowlingWindVortex() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, { dur: 0.52, gain: 0.22, from: 420, to: 4200 });
    this.blip(b, b.now, { type: 'sine', freq: 240, freqTo: 980, dur: 0.45, gain: 0.14 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 480, freqTo: 1640, dur: 0.4, gain: 0.1 });
  }

  /** Quiet crystalline stasis hush as falling raindrops pause mid-air around Aether-Six. */
  playIntroQuietRainPause() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 980, freqTo: 490, dur: 0.85, gain: 0.09 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 1480, freqTo: 740, dur: 0.72, gain: 0.06 });
    this.noiseBurst(b, b.now, { dur: 0.5, gain: 0.06, from: 3200, to: 220 });
  }

  /** Shimmering multi-drop rain splash cascade when Aether-Six releases paused raindrops. */
  playIntroRainSplash() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, { dur: 0.42, gain: 0.16, from: 5200, to: 900 });
    this.noiseBurst(b, b.now + 0.08, { dur: 0.35, gain: 0.12, from: 4100, to: 620 });
    this.blip(b, b.now, { type: 'sine', freq: 720, freqTo: 240, dur: 0.18, gain: 0.08 });
  }

  /** Sharp cinematic hero title card energy chime (fires at 2.2s in Movie Intro). */
  playIntroTitleChime() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 1046.5, freqTo: 1567.98, dur: 0.42, gain: 0.14 });
    this.blip(b, b.now + 0.04, { type: 'triangle', freq: 2093, dur: 0.52, gain: 0.1 });
    this.blip(b, b.now, { type: 'sine', freq: 88, freqTo: 40, dur: 0.48, gain: 0.24 });
    this.noiseBurst(b, b.now, { dur: 0.18, gain: 0.11, from: 4200, to: 900 });
  }

  /** Deep rolling atmospheric storm thunder rumble (fires 0.4s after sky lightning flash). */
  playThunderRumble() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.08);
    this.blip(b, b.now, { type: 'sine', freq: 62 * v, freqTo: 24, dur: 1.55, gain: 0.28 });
    this.blip(b, b.now + 0.18, { type: 'triangle', freq: 84 * v, freqTo: 28, dur: 1.25, gain: 0.16 });
    this.noiseBurst(b, b.now, { dur: 0.45, gain: 0.18, from: 1100, to: 90 });
    this.noiseBurst(b, b.now + 0.26, { dur: 1.2, gain: 0.16, from: 520, to: 48 });
    this.noiseBurst(b, b.now + 0.72, { dur: 0.95, gain: 0.1, from: 320, to: 42 });
  }

  /** Royal Cinematic Villain Arrival: deep brass horn swell + heavy impact sub-drop. */
  playRoyalArrival() {
    const b = this.begin();
    if (!b) return;
    // Deep majestic brass fifth swell
    this.blip(b, b.now, { type: 'sawtooth', freq: 73.4, freqTo: 73.4, dur: 1.35, gain: 0.13 });
    this.blip(b, b.now + 0.05, { type: 'sawtooth', freq: 110, freqTo: 110, dur: 1.25, gain: 0.11 });
    this.blip(b, b.now + 0.12, { type: 'triangle', freq: 146.8, freqTo: 146.8, dur: 1.15, gain: 0.11 });
    // Heavy royal impact drop
    this.blip(b, b.now + 0.14, { type: 'sine', freq: 115, freqTo: 26, dur: 0.88, gain: 0.32 });
    this.noiseBurst(b, b.now + 0.14, { dur: 0.45, gain: 0.2, from: 1400, to: 85 });
  }

  /** Hydraulic mech cannon lock roar for TITAN-X Royal Entrance. */
  playMechHydraulicRoar() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 120, freqTo: 48, dur: 0.52, gain: 0.18 });
    this.blip(b, b.now + 0.16, { type: 'square', freq: 340, freqTo: 620, dur: 0.18, gain: 0.1 });
    this.noiseBurst(b, b.now, { dur: 0.35, gain: 0.18, from: 2600, to: 220 });
  }

  /** Massive Skyscraper Structural Buckling & Shear Groan: twisting steel + seismic quake + glass cascades! */
  playBuildingCollapseRumble() {
    const b = this.begin();
    if (!b) return;
    // Deep low-frequency earthquake crumbling rumble + metallic beam groan
    this.blip(b, b.now, { type: 'sine', freq: 58, freqTo: 20, dur: 2.3, gain: 0.34 });
    this.blip(b, b.now + 0.08, { type: 'sawtooth', freq: 112, freqTo: 42, dur: 1.45, gain: 0.14 });
    this.blip(b, b.now + 0.38, { type: 'triangle', freq: 190, freqTo: 64, dur: 0.85, gain: 0.12 });
    this.noiseBurst(b, b.now, { dur: 2.0, gain: 0.26, from: 680, to: 52 });
    // Staggered glass curtain shatter & snapping concrete girders
    this.noiseBurst(b, b.now + 0.22, { dur: 0.45, gain: 0.19, from: 4200, to: 950 });
    this.noiseBurst(b, b.now + 0.95, { dur: 0.58, gain: 0.24, from: 1350, to: 110 });
  }

  /** Colossal Skyscraper Ground-Slam Impact: sub-bass shockwave boom + sweeping pyroclastic dust roar! */
  playBuildingGroundSlam() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 92, freqTo: 18, dur: 1.35, gain: 0.42 });
    this.blip(b, b.now + 0.04, { type: 'sawtooth', freq: 68, freqTo: 22, dur: 0.92, gain: 0.2 });
    this.noiseBurst(b, b.now, { dur: 1.25, gain: 0.34, from: 1600, to: 48 });
    this.noiseBurst(b, b.now + 0.18, { dur: 0.95, gain: 0.24, from: 420, to: 62 });
  }

  /** Synthesized VHS tape-rewind zip & high-speed pitch whir for Defeat Rewind clip! */
  playTapeRewindZip() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sawtooth', freq: 240, freqTo: 1850, dur: 0.45, gain: 0.14 });
    this.blip(b, b.now + 0.38, { type: 'triangle', freq: 1650, freqTo: 2480, dur: 0.48, gain: 0.12 });
    this.blip(b, b.now + 0.78, { type: 'sine', freq: 2200, freqTo: 420, dur: 0.32, gain: 0.14 });
    this.noiseBurst(b, b.now, { dur: 1.05, gain: 0.13, from: 1800, to: 5200 });
  }

  /** Crisp wind-whoosh + high harmonic chime for Titan-Zero Ghost Sidestep! */
  playWindWhooshChime() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, { dur: 0.24, gain: 0.16, from: 3600, to: 420 });
    this.blip(b, b.now + 0.02, { type: 'sine', freq: 1320, freqTo: 1980, dur: 0.18, gain: 0.11 });
  }

  /** Arcade Character Select hover: sharp metallic high-tech click + low sub-tick. */
  playSelectHover() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.04);
    this.blip(b, b.now, { type: 'triangle', freq: 1860 * v, freqTo: 2420 * v, dur: 0.032, gain: 0.09 });
    this.blip(b, b.now, { type: 'sine', freq: 115 * v, freqTo: 58, dur: 0.045, gain: 0.12 });
  }

  /** Arcade Character Select lock-in: heavy cinematic bass boom + energy power-up chime. */
  playSelectLock() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, { type: 'sine', freq: 128, freqTo: 30, dur: 0.58, gain: 0.3 });
    this.blip(b, b.now, { type: 'sawtooth', freq: 110, freqTo: 55, dur: 0.38, gain: 0.13 });
    this.noiseBurst(b, b.now, { dur: 0.26, gain: 0.18, from: 2800, to: 180 });
    const chime = [587.33, 880, 1174.66, 1760];
    chime.forEach((f, i) => {
      this.blip(b, b.now + 0.03 + i * 0.045, { type: 'triangle', freq: f, dur: 0.22, gain: 0.09 });
    });
  }

  /** High-voltage VS Screen slam: deep brass horn swell + crackling lightning thunderclap. */
  playVsSlam() {
    const b = this.begin();
    if (!b) return;
    // Deep dramatic brass power-chord swell
    this.blip(b, b.now, { type: 'sawtooth', freq: 65.41, freqTo: 65.41, dur: 1.35, gain: 0.15 });
    this.blip(b, b.now + 0.03, { type: 'sawtooth', freq: 98.0, freqTo: 98.0, dur: 1.3, gain: 0.12 });
    this.blip(b, b.now + 0.06, { type: 'triangle', freq: 130.81, freqTo: 130.81, dur: 1.2, gain: 0.11 });
    // Center emblem slam + crackling lightning thunderclap
    this.blip(b, b.now + 0.1, { type: 'sine', freq: 145, freqTo: 24, dur: 0.92, gain: 0.34 });
    this.noiseBurst(b, b.now + 0.1, { dur: 0.35, gain: 0.24, from: 5400, to: 160 });
    this.noiseBurst(b, b.now + 0.34, { dur: 0.95, gain: 0.16, from: 900, to: 52 });
  }

  /** Sharp concrete rock-crack shatter SFX when a re-breakable debris slab fractures into fragments! */
  playRockCrack() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.08);
    this.blip(b, b.now, { type: 'triangle', freq: 190 * v, freqTo: 48, dur: 0.16, gain: 0.22 });
    this.noiseBurst(b, b.now, { dur: 0.09, gain: 0.24, from: 4400, to: 620 });
    this.noiseBurst(b, b.now + 0.04, { dur: 0.18, gain: 0.16, from: 1800, to: 180 });
  }
}

/** Shared singleton — import and use anywhere. */
export const gameAudio = new GameAudio();

// ============================================================================
// GENERAL UTILITIES & MATH HELPERS
// ============================================================================

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value));
};

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void => {
  const scale = window.devicePixelRatio || 1;
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);

  if (
    ctx.canvas.width !== displayWidth ||
    ctx.canvas.height !== displayHeight
  ) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;

  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }

    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;

    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

/**
 * A 2D coordinate representing a position in the game world.
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * An entity within the game.
 */
export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The current phase of the game.
 */
export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'LEVEL_COMPLETE';

/**
 * The overall state of the game.
 */
export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The music track to be used in the game.
 */
export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

/**
 * Configuration for a sprite sheet.
 */
export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

/**
 * Preloads all assets defined in the manifest.
 * Returns a dictionary of loaded images (keyed by manifest ID) and a loading state.
 *
 * WARNING: Generated sprites already have transparent backgrounds removed server-side.
 * Do not run client-side `ctx.getImageData()` loops to strip backgrounds. If you ever
 * call `ctx.getImageData()`, wrap it in `try / catch` and fall back to raw `ctx.drawImage()`
 * in case an external asset fell back to `no-cors` loading.
 */
export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>(
    {},
  );
  const [isReady, setIsReady] = useState(false);

  // Stringify the manifest to prevent infinite re-renders if an inline object is passed
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    const urls = Object.entries(currentManifest);
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    let loadedCount = 0;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};

    urls.forEach(([id, url]) => {
      const img = new Image();
      let retriedWithoutCors = false;
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedAssets[id] = img; // Keyed by manifest ID for easy lookup
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.onerror = () => {
        if (!retriedWithoutCors) {
          retriedWithoutCors = true;
          img.removeAttribute('crossorigin');
          img.src = url;
          return;
        }
        console.warn(`[AssetPreloader] Failed to load asset: ${id} at ${url}`);
        loadedAssets[id] = null;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.src = url;
    });
  }, [manifestStr]);

  return {assets, isReady};
}

/**
 * Safely draws an entire image asset on the canvas. If the asset failed to load,
 * falls back to rendering a primitive geometric shape to prevent crashing.
 *
 * Note: Draws from top-left (consistent with standard Canvas drawImage).
 *
 * WARNING: This draws the WHOLE source image (5-arg drawImage) and does not support
 * frame extraction. For animated spritesheets, use the `html-sprite-renderer` skill
 * (`SpriteRenderer` class) instead.
 */
export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    fallbackDraw(ctx);
  }
}

/**
 * Robust background drawing function.
 * If a background image is provided, it draws it covering the full canvas width and height.
 * If camera coordinates are provided, it can optionally do parallax scrolling.
 * If the image fails to load, it falls back to a solid color.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
) {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    // Parallax logic: scroll the background slightly slower than the camera
    const parallaxFactor = 0.5;
    const bgX = (camX * parallaxFactor) % canvasWidth;
    const bgY = (camY * parallaxFactor) % canvasHeight;

    // Draw a 2x2 grid of the background image to ensure the whole screen is covered during scrolling
    ctx.drawImage(bgImg, -bgX, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX, -bgY + canvasHeight, canvasWidth, canvasHeight);
    ctx.drawImage(
      bgImg,
      -bgX + canvasWidth,
      -bgY + canvasHeight,
      canvasWidth,
      canvasHeight,
    );
  } else {
    // Fallback to solid color
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  const isIpadOs =
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch &&
    window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX &&
    window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

/**
 * Detects mobile/touch devices, including landscape phone viewports in
 * Chrome DevTools touch emulation without activating on full-size touch
 * laptops. Reacts to viewport resize, orientation changes, and DevTools
 * touch-emulation media query changes.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);

  useEffect(() => {
    const update = () => {
      setIsMobile(computeIsMobile());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return isMobile;
}
