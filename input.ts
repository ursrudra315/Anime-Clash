import {useEffect, useRef, type MutableRefObject, type RefObject} from 'react';

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap'
  | 'sprint'
  | 'dive'
  | 'skill'
  | 'signature'
  | 'ultimate'
  | 'interact'
  | 'block'
  | 'lockOn'
  | 'awakening'
  | 'chargePower'
  | 'dramaticFinish'
  | 'summonPartner'
  | 'hotSwap'
  | 'tagUltimate'
  | 'weatherToggle'
  | 'graphicsToggle'
  | 'sandboxToggle'
  | 'nightToggle'
  | 'helpToggle'
  | 'mission'
  | 'shop'
  | 'primary'
  | 'secondary'
  | 'hero1'
  | 'hero2'
  | 'hero3'
  | 'hero4'
  | 'hero5';

/** Represents the state of the pointer (mouse/touch). */
export interface PointerState {
  /** Pointer position in NDC (-1..1) for raycasting. */
  nx: number;
  ny: number;
  /** Pointer position in client pixels (relative to container). */
  clientX: number;
  clientY: number;
  down: boolean;
  /** Accumulated mouse-look deltas (consumed each frame in Game.tsx). */
  lookDeltaX: number;
  lookDeltaY: number;
  pointerLocked: boolean;
}

/** Snapshot of the input state at a given frame. */
export interface InputSnapshot {
  actions: Record<InputAction, boolean>;
  pointer: PointerState;
  /** Normalized analog movement vector (-1..1 on x and y; +y is down/backward). */
  analogMove?: {x: number; y: number};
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
  Shift: 'sprint',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Control: 'dive',
  ControlLeft: 'dive',
  ControlRight: 'dive',
  e: 'skill',
  E: 'skill',
  KeyE: 'skill',
  c: 'signature',
  C: 'signature',
  KeyC: 'signature',
  q: 'ultimate',
  Q: 'ultimate',
  KeyQ: 'ultimate',
  f: 'block',
  F: 'block',
  KeyF: 'block',
  Tab: 'lockOn',
  t: 'sandboxToggle',
  T: 'sandboxToggle',
  KeyT: 'sandboxToggle',
  r: 'awakening',
  R: 'awakening',
  KeyR: 'awakening',
  v: 'chargePower',
  V: 'chargePower',
  KeyV: 'chargePower',
  x: 'dramaticFinish',
  X: 'dramaticFinish',
  KeyX: 'dramaticFinish',
  g: 'summonPartner',
  G: 'summonPartner',
  KeyG: 'summonPartner',
  b: 'hotSwap',
  B: 'hotSwap',
  KeyB: 'hotSwap',
  p: 'weatherToggle',
  P: 'weatherToggle',
  KeyP: 'weatherToggle',
  o: 'graphicsToggle',
  O: 'graphicsToggle',
  KeyO: 'graphicsToggle',
  h: 'tagUltimate',
  H: 'tagUltimate',
  KeyH: 'tagUltimate',
  n: 'nightToggle',
  N: 'nightToggle',
  KeyN: 'nightToggle',
  m: 'mission',
  M: 'mission',
  KeyM: 'mission',
  u: 'shop',
  U: 'shop',
  KeyU: 'shop',
  '1': 'hero1',
  Digit1: 'hero1',
  '2': 'hero2',
  Digit2: 'hero2',
  '3': 'hero3',
  Digit3: 'hero3',
  '4': 'hero4',
  Digit4: 'hero4',
  '5': 'hero5',
  Digit5: 'hero5',
};

function createEmptyActions(): Record<InputAction, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    confirm: false,
    cancel: false,
    tap: false,
    sprint: false,
    dive: false,
    skill: false,
    signature: false,
    ultimate: false,
    interact: false,
    block: false,
    lockOn: false,
    awakening: false,
    chargePower: false,
    dramaticFinish: false,
    summonPartner: false,
    hotSwap: false,
    tagUltimate: false,
    weatherToggle: false,
    graphicsToggle: false,
    sandboxToggle: false,
    nightToggle: false,
    helpToggle: false,
    mission: false,
    shop: false,
    primary: false,
    secondary: false,
    hero1: false,
    hero2: false,
    hero3: false,
    hero4: false,
    hero5: false,
  };
}

/** Creates a fresh, zeroed InputSnapshot for 3D games and mobile overlays. */
export function createInitialInputSnapshot(): InputSnapshot {
  return {
    actions: createEmptyActions(),
    pointer: {
      nx: 0,
      ny: 0,
      clientX: 0,
      clientY: 0,
      down: false,
      lookDeltaX: 0,
      lookDeltaY: 0,
      pointerLocked: false,
    },
    analogMove: {x: 0, y: 0},
  };
}

function getPointerNDC(
  event: PointerEvent,
  container: HTMLElement,
): {nx: number; ny: number; clientX: number; clientY: number} {
  const rect = container.getBoundingClientRect();
  const width = rect.width || 1;
  const height = rect.height || 1;
  const clientX = event.clientX - rect.left;
  const clientY = event.clientY - rect.top;
  const nx = (clientX / width) * 2 - 1;
  const ny = -(clientY / height) * 2 + 1;
  return {nx, ny, clientX, clientY};
}

/**
 * Unified input hook for 3D games — captures keyboard, mouse buttons,
 * Pointer Lock mouse-look deltas, and fallback drag-look smoothly.
 */
export function useInput(
  containerRef: RefObject<HTMLDivElement>,
  options: {
    enabled?: boolean;
    externalInputRef?: MutableRefObject<InputSnapshot>;
  } = {},
): MutableRefObject<InputSnapshot> {
  const {enabled = true, externalInputRef} = options;
  const internalInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const inputRef = externalInputRef ?? internalInputRef;

  useEffect(() => {
    if (!enabled) {
      Object.assign(inputRef.current, createInitialInputSnapshot());
      return;
    }

    const activePointers = new Map<
      number,
      {nx: number; ny: number; clientX: number; clientY: number}
    >();
    let draggingMouse = false;
    let lastClientX = 0;
    let lastClientY = 0;

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      if (event.key === 'Tab' || event.code === 'Tab') {
        event.preventDefault();
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const container = containerRef.current;

    const handlePointerDown = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      activePointers.set(event.pointerId, pos);
      inputRef.current.pointer.nx = pos.nx;
      inputRef.current.pointer.ny = pos.ny;
      inputRef.current.pointer.clientX = pos.clientX;
      inputRef.current.pointer.clientY = pos.clientY;
      inputRef.current.pointer.down = true;
      inputRef.current.actions.tap = true;

      if (event.pointerType === 'mouse') {
        if (event.button === 0) {
          inputRef.current.actions.primary = true;
        } else if (event.button === 1) {
          event.preventDefault();
          inputRef.current.actions.lockOn = true;
        } else if (event.button === 2) {
          inputRef.current.actions.secondary = true;
        }
        draggingMouse = true;
        lastClientX = event.clientX;
        lastClientY = event.clientY;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      if (activePointers.has(event.pointerId)) {
        activePointers.set(event.pointerId, pos);
      }
      inputRef.current.pointer.nx = pos.nx;
      inputRef.current.pointer.ny = pos.ny;
      inputRef.current.pointer.clientX = pos.clientX;
      inputRef.current.pointer.clientY = pos.clientY;
      inputRef.current.pointer.down = activePointers.size > 0;

      if (document.pointerLockElement && event.pointerType === 'mouse') {
        inputRef.current.pointer.lookDeltaX += event.movementX || 0;
        inputRef.current.pointer.lookDeltaY += event.movementY || 0;
      } else if (draggingMouse && event.pointerType === 'mouse') {
        const dx = event.clientX - lastClientX;
        const dy = event.clientY - lastClientY;
        lastClientX = event.clientX;
        lastClientY = event.clientY;
        inputRef.current.pointer.lookDeltaX += dx;
        inputRef.current.pointer.lookDeltaY += dy;
      }
    };

    const handleMouseMoveLocked = (event: MouseEvent) => {
      if (document.pointerLockElement) {
        inputRef.current.pointer.lookDeltaX += event.movementX || 0;
        inputRef.current.pointer.lookDeltaY += event.movementY || 0;
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!container) return;
      activePointers.delete(event.pointerId);
      inputRef.current.actions.tap = false;
      if (event.pointerType === 'mouse') {
        if (event.button === 0) inputRef.current.actions.primary = false;
        if (event.button === 1) inputRef.current.actions.lockOn = false;
        if (event.button === 2) inputRef.current.actions.secondary = false;
        draggingMouse = false;
      }
      if (activePointers.size > 0) {
        const latestPos = Array.from(activePointers.values()).pop();
        if (latestPos) {
          inputRef.current.pointer.nx = latestPos.nx;
          inputRef.current.pointer.ny = latestPos.ny;
          inputRef.current.pointer.clientX = latestPos.clientX;
          inputRef.current.pointer.clientY = latestPos.clientY;
          inputRef.current.pointer.down = true;
        }
      } else {
        const pos = getPointerNDC(event, container);
        inputRef.current.pointer.nx = pos.nx;
        inputRef.current.pointer.ny = pos.ny;
        inputRef.current.pointer.clientX = pos.clientX;
        inputRef.current.pointer.clientY = pos.clientY;
        inputRef.current.pointer.down = false;
      }
    };

    const handleMouseDownGlobal = (event: MouseEvent) => {
      if (document.pointerLockElement) {
        if (event.button === 0) inputRef.current.actions.primary = true;
        if (event.button === 1) {
          event.preventDefault();
          inputRef.current.actions.lockOn = true;
        }
        if (event.button === 2) inputRef.current.actions.secondary = true;
      }
    };

    const handleMouseUpGlobal = (event: MouseEvent) => {
      if (event.button === 0) inputRef.current.actions.primary = false;
      if (event.button === 1) inputRef.current.actions.lockOn = false;
      if (event.button === 2) inputRef.current.actions.secondary = false;
      draggingMouse = false;
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    const handlePointerLockChange = () => {
      inputRef.current.pointer.pointerLocked = Boolean(
        document.pointerLockElement,
      );
    };

    const handleBlur = () => {
      activePointers.clear();
      draggingMouse = false;
      Object.assign(inputRef.current, createInitialInputSnapshot());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMoveLocked);
    window.addEventListener('mousedown', handleMouseDownGlobal);
    window.addEventListener('mouseup', handleMouseUpGlobal);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    if (container) {
      container.addEventListener('pointerdown', handlePointerDown);
      container.addEventListener('pointermove', handlePointerMove);
      container.addEventListener('pointerup', handlePointerUp);
      container.addEventListener('pointercancel', handlePointerUp);
      container.addEventListener('contextmenu', handleContextMenu);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMoveLocked);
      window.removeEventListener('mousedown', handleMouseDownGlobal);
      window.removeEventListener('mouseup', handleMouseUpGlobal);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener(
        'pointerlockchange',
        handlePointerLockChange,
      );

      if (container) {
        container.removeEventListener('pointerdown', handlePointerDown);
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerup', handlePointerUp);
        container.removeEventListener('pointercancel', handlePointerUp);
        container.removeEventListener('contextmenu', handleContextMenu);
      }
    };
  }, [containerRef, enabled, inputRef]);

  return inputRef;
}
