import {Info, Play, RotateCw, Volume2, VolumeX, Zap} from 'lucide-react';
import React, {
  MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BOSS_WAVES,
  HERO_FINISHERS,
  HERO_LIST,
  HERO_MAP,
  THEME,
} from '../constants';
import type {AllyMode, HeroId} from '../types';
import {gameAudio} from '../utils/helper';
import {getBossPortraitUrl} from '../utils/portraits';
import type {ShowcaseStageControl} from './CharacterSelectStage';

const HERO_EXTRA_STATS: Record<HeroId, {range: number; aura: number}> = {
  titan: {range: 78, aura: 99},
  solaris: {range: 96, aura: 97},
  kaze: {range: 86, aura: 94},
  vector: {range: 92, aura: 93},
  aether: {range: 97, aura: 99},
  kensai: {range: 89, aura: 96},
};

const HERO_PORTRAIT_FILES: Record<HeroId, string> = {
  titan: '/portraits/titan.png',
  solaris: '/portraits/solaris.png',
  kaze: '/portraits/kaze.png',
  vector: '/portraits/vector.png',
  aether: '/portraits/aether.png',
  kensai: '/portraits/kensai.png',
};

type SelectStep = 'p1' | 'p2' | 'ready' | 'vs';

export interface CharacterSelectOverlayProps {
  selectedHero: HeroId;
  partnerHero: HeroId;
  allyMode: AllyMode;
  onChangeMainHero: (id: HeroId) => void;
  onChangePartnerHero: (id: HeroId) => void;
  onToggleAllyMode: () => void;
  onEnterBattle: () => void;
  onOpenHowToPlay: () => void;
  sfxMuted: boolean;
  onToggleMute: () => void;
  heroPortraits: Record<HeroId, string>;
  customPortraits: Partial<Record<HeroId, string>>;
  onUploadPortraits: (files: FileList) => void;
  stageControlRef: MutableRefObject<ShowcaseStageControl>;
  onStageShowP2Change: (show: boolean) => void;
}

export const CharacterSelectOverlay = React.memo(function CharacterSelectOverlay({
  selectedHero,
  partnerHero,
  allyMode,
  onChangeMainHero,
  onChangePartnerHero,
  onToggleAllyMode,
  onEnterBattle,
  onOpenHowToPlay,
  sfxMuted,
  onToggleMute,
  heroPortraits,
  customPortraits,
  onUploadPortraits,
  stageControlRef,
  onStageShowP2Change,
}: CharacterSelectOverlayProps) {
  const [step, setStep] = useState<SelectStep>('p1');
  const [cursorIdx, setCursorIdx] = useState<number>(() =>
    Math.max(0, HERO_LIST.findIndex((h) => h.id === selectedHero)),
  );
  const [lockFlash, setLockFlash] = useState(false);
  const [vsElapsed, setVsElapsed] = useState(0);
  const [failedStaticUrls, setFailedStaticUrls] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{dragging: boolean; lastX: number}>({
    dragging: false,
    lastX: 0,
  });

  // Resolve portrait URL: uploaded custom -> static /portraits/<id>.png -> procedural canvas fallback
  const resolvePortrait = useCallback(
    (id: HeroId) => {
      if (customPortraits[id]) return customPortraits[id]!;
      const staticUrl = HERO_PORTRAIT_FILES[id];
      if (!failedStaticUrls[id]) return staticUrl;
      return heroPortraits[id];
    },
    [customPortraits, failedStaticUrls, heroPortraits],
  );

  // Keep 3D stage informed about P2 visibility & focused spotlight slot
  useEffect(() => {
    const showP2 = step !== 'p1';
    stageControlRef.current.showP2 = showP2;
    stageControlRef.current.focusedSlot = step === 'p2' ? 2 : 1;
    onStageShowP2Change(showP2);
  }, [onStageShowP2Change, stageControlRef, step]);

  const triggerLockFlash = useCallback(() => {
    setLockFlash(true);
    window.setTimeout(() => setLockFlash(false), 260);
  }, []);

  const pickRandomHero = useCallback(
    (exclude?: HeroId): HeroId => {
      const pool = HERO_LIST.filter((h) => h.id !== exclude);
      const chosen = pool[Math.floor(Math.random() * pool.length)] ?? HERO_LIST[0];
      return chosen.id;
    },
    [],
  );

  const handleHoverTile = useCallback(
    (idx: number) => {
      if (step === 'vs') return;
      setCursorIdx(idx);
      gameAudio.playSelectHover();
      if (idx < HERO_LIST.length) {
        const hid = HERO_LIST[idx].id;
        if (step === 'p1') {
          if (hid !== selectedHero) onChangeMainHero(hid);
        } else if (step === 'p2') {
          if (hid !== selectedHero && hid !== partnerHero) {
            onChangePartnerHero(hid);
          }
        }
      }
    },
    [onChangeMainHero, onChangePartnerHero, partnerHero, selectedHero, step],
  );

  const handleLockP1 = useCallback(
    (forcedId?: HeroId) => {
      const targetId = forcedId ?? selectedHero;
      if (targetId !== selectedHero) {
        onChangeMainHero(targetId);
      }
      // Guarantee partner is a different hero
      if (partnerHero === targetId) {
        const nextP2 = HERO_LIST.find((h) => h.id !== targetId)?.id ?? 'solaris';
        onChangePartnerHero(nextP2);
      }
      stageControlRef.current.p1LockNonce += 1;
      gameAudio.playSelectLock();
      triggerLockFlash();
      setStep('p2');
      const p2Index = HERO_LIST.findIndex(
        (h) => h.id === (partnerHero === targetId ? HERO_LIST.find((x) => x.id !== targetId)?.id : partnerHero),
      );
      if (p2Index >= 0) setCursorIdx(p2Index);
    },
    [
      onChangeMainHero,
      onChangePartnerHero,
      partnerHero,
      selectedHero,
      stageControlRef,
      triggerLockFlash,
    ],
  );

  const handleLockP2 = useCallback(
    (forcedId?: HeroId) => {
      let targetId = forcedId ?? partnerHero;
      if (targetId === selectedHero) {
        targetId = pickRandomHero(selectedHero);
      }
      if (targetId !== partnerHero) {
        onChangePartnerHero(targetId);
      }
      stageControlRef.current.p2LockNonce += 1;
      gameAudio.playSelectLock();
      triggerLockFlash();
      setStep('ready');
    },
    [
      onChangePartnerHero,
      partnerHero,
      pickRandomHero,
      selectedHero,
      stageControlRef,
      triggerLockFlash,
    ],
  );

  const handleClickTile = useCallback(
    (idx: number) => {
      if (step === 'vs') return;
      // Tile 6 = RANDOM dice tile!
      if (idx === HERO_LIST.length) {
        if (step === 'p1') {
          const rnd = pickRandomHero();
          const rndIdx = HERO_LIST.findIndex((h) => h.id === rnd);
          setCursorIdx(rndIdx >= 0 ? rndIdx : 0);
          handleLockP1(rnd);
        } else {
          const rnd = pickRandomHero(selectedHero);
          const rndIdx = HERO_LIST.findIndex((h) => h.id === rnd);
          setCursorIdx(rndIdx >= 0 ? rndIdx : 1);
          handleLockP2(rnd);
        }
        return;
      }

      const hid = HERO_LIST[idx].id;
      setCursorIdx(idx);
      if (step === 'p1') {
        handleLockP1(hid);
      } else if (step === 'p2') {
        if (hid === selectedHero) {
          gameAudio.playCrispClick();
          return;
        }
        handleLockP2(hid);
      } else if (step === 'ready') {
        // Clicking another tile in ready mode lets you swap P2 smoothly!
        if (hid !== selectedHero) {
          handleLockP2(hid);
        }
      }
    },
    [handleLockP1, handleLockP2, pickRandomHero, selectedHero, step],
  );

  const handleLaunchVs = useCallback(() => {
    if (step === 'vs') return;
    gameAudio.resume();
    gameAudio.playVsSlam();
    setVsElapsed(0);
    setStep('vs');
  }, [step]);

  const handleBackToP1 = useCallback(() => {
    gameAudio.playCrispClick();
    setStep('p1');
    const p1Idx = HERO_LIST.findIndex((h) => h.id === selectedHero);
    setCursorIdx(p1Idx >= 0 ? p1Idx : 0);
  }, [selectedHero]);

  // 2.2-Second High-Voltage VS Face-Off Timer -> Shatters cleanly into Hero Entry Cutscene!
  useEffect(() => {
    if (step !== 'vs') return;
    let raf = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const sec = (now - startTs) / 1000;
      setVsElapsed(sec);
      if (sec >= 2.2) {
        onEnterBattle();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [onEnterBattle, step]);

  // Full Keyboard Navigation (WASD / Arrow Keys + Enter/Space + Esc) on Character Select!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (step === 'vs') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onEnterBattle();
        }
        return;
      }
      const totalTiles = HERO_LIST.length + 1;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleHoverTile((cursorIdx + 1) % totalTiles);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleHoverTile((cursorIdx - 1 + totalTiles) % totalTiles);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const active = document.activeElement;
        // Let explicitly focused utility buttons (How to Play, Mute, Upload) handle their own click
        if (
          active instanceof HTMLButtonElement &&
          active.dataset.selectUtility === 'true'
        ) {
          return;
        }
        e.preventDefault();
        if (step === 'ready') {
          handleLaunchVs();
        } else {
          handleClickTile(cursorIdx);
        }
      } else if (e.key === 'Escape') {
        if (step === 'p2' || step === 'ready') {
          e.preventDefault();
          handleBackToP1();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cursorIdx,
    handleBackToP1,
    handleClickTile,
    handleHoverTile,
    handleLaunchVs,
    onEnterBattle,
    step,
  ]);

  // Drag horizontally on background to orbit 3D showcase camera + subtle mouse parallax!
  const handleBgPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, label')) return;
    dragRef.current.dragging = true;
    dragRef.current.lastX = e.clientX;
  }, []);

  const handleBgPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      stageControlRef.current.parallaxX = nx;
      stageControlRef.current.parallaxY = ny;
      if (dragRef.current.dragging) {
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        stageControlRef.current.orbitYaw = Math.max(
          -1.05,
          Math.min(1.05, stageControlRef.current.orbitYaw - dx * 0.0065),
        );
      }
    },
    [stageControlRef],
  );

  const handleBgPointerUp = useCallback(() => {
    dragRef.current.dragging = false;
  }, []);

  const p1Def = HERO_MAP[selectedHero];
  const p2Def = HERO_MAP[partnerHero];
  const p1Extra = HERO_EXTRA_STATS[selectedHero];
  const p2Extra = HERO_EXTRA_STATS[partnerHero];
  const p1Locked = step !== 'p1';
  const p2Locked = step === 'ready' || step === 'vs';

  const villainPortraits = useMemo(
    () =>
      BOSS_WAVES.map((b) => ({
        ...b,
        url: getBossPortraitUrl(b.kind),
      })),
    [],
  );

  // ============================================================================
  // HIGH-VOLTAGE 2.2-SECOND "VS" FACE-OFF TRANSITION SCREEN
  // ============================================================================
  if (step === 'vs') {
    const slamIn = Math.min(1, vsElapsed / 0.28);
    const shatterOut = Math.max(0, (vsElapsed - 1.82) / 0.38);
    const shakeX = vsElapsed > 0.12 && vsElapsed < 0.45 ? Math.sin(vsElapsed * 95) * 8 : 0;
    const shakeY = vsElapsed > 0.12 && vsElapsed < 0.45 ? Math.cos(vsElapsed * 82) * 6 : 0;

    return (
      <div
        className="fixed inset-0 z-50 overflow-hidden bg-slate-950 select-none"
        style={{
          transform: `translate(${shakeX}px, ${shakeY}px) scale(${1 + shatterOut * 0.14})`,
          opacity: 1 - shatterOut,
        }}>
        {/* Left Half: Heroic Blue-Gold Duo Panel */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: 'polygon(0 0, 56% 0, 44% 100%, 0 100%)',
            background:
              'linear-gradient(135deg, #04122e 0%, #10326e 55%, #b45309 100%)',
          }}>
          <div className="h-full flex flex-col justify-center pl-4 sm:pl-12 pr-12 sm:pr-24 gap-3 sm:gap-5 max-w-[54%]">
            <div className="text-[10px] sm:text-xs font-black tracking-[0.3em] text-amber-300 uppercase">
              HERO DUO DEPLOYING
            </div>
            <div className="flex items-center gap-3">
              <img
                src={resolvePortrait(selectedHero)}
                alt={p1Def.name}
                onError={() =>
                  setFailedStaticUrls((prev) => ({...prev, [selectedHero]: true}))
                }
                className="w-16 h-16 sm:w-24 sm:h-24 rounded-xl border-2 border-amber-300 object-cover shadow-[0_0_28px_rgba(251,191,36,0.8)] -skew-x-6"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-black text-cyan-300 tracking-widest">
                  P1 MAIN FIGHTER
                </div>
                <div
                  className="text-xl sm:text-4xl font-black italic tracking-wider text-white drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)] truncate"
                  style={{fontFamily: THEME.displayFont}}>
                  {p1Def.name}
                </div>
                <div className="text-[11px] sm:text-xs font-bold text-amber-200 uppercase tracking-widest truncate">
                  {p1Def.codename}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 pl-2 sm:pl-5">
              <img
                src={resolvePortrait(partnerHero)}
                alt={p2Def.name}
                onError={() =>
                  setFailedStaticUrls((prev) => ({...prev, [partnerHero]: true}))
                }
                className="w-12 h-12 sm:w-18 sm:h-18 rounded-xl border-2 border-cyan-300 object-cover shadow-[0_0_22px_rgba(34,211,238,0.75)] -skew-x-6"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-black text-emerald-300 tracking-widest">
                  P2 ALLY PARTNER
                </div>
                <div
                  className="text-base sm:text-2xl font-black italic tracking-wider text-cyan-100 truncate"
                  style={{fontFamily: THEME.displayFont}}>
                  {p2Def.name}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Half: Menacing Crimson-Violet Villain Squad Panel */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)',
            background:
              'linear-gradient(225deg, #1a041f 0%, #6b0f2a 55%, #4c1d95 100%)',
          }}>
          <div className="h-full ml-auto flex flex-col justify-center items-end pr-4 sm:pr-12 pl-12 sm:pl-24 gap-2.5 sm:gap-3.5 max-w-[54%] text-right">
            <div className="text-[10px] sm:text-xs font-black tracking-[0.3em] text-rose-300 uppercase">
              WAVE 1–6 VILLAIN SQUAD
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {villainPortraits.map((v) => (
                <div
                  key={v.kind}
                  className="flex items-center justify-end gap-2 bg-slate-950/65 border border-rose-500/60 rounded-lg px-2 py-1.5 -skew-x-6">
                  <div className="skew-x-6 min-w-0">
                    <div
                      className="text-xs sm:text-base font-black tracking-wide truncate"
                      style={{color: v.accentColor, fontFamily: THEME.displayFont}}>
                      {v.name}
                    </div>
                    <div className="text-[9px] text-slate-300 truncate max-w-[90px]">
                      {v.title}
                    </div>
                  </div>
                  <img
                    src={v.url}
                    alt={v.name}
                    className="skew-x-6 w-9 h-9 sm:w-12 sm:h-12 rounded-md border border-rose-400/70 object-cover shrink-0"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Jagged Diagonal Electric Lightning Bolt Slashing Down the Center */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none">
          <polyline
            points="565,0 532,140 562,215 510,360 546,445 480,610 518,695 455,860 440,1000"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="22"
            strokeLinejoin="miter"
            opacity="0.65"
          />
          <polyline
            points="565,0 532,140 562,215 510,360 546,445 480,610 518,695 455,860 440,1000"
            fill="none"
            stroke="#ffffff"
            strokeWidth="9"
            strokeLinejoin="miter"
          />
        </svg>

        {/* Top Banner: GET READY FOR THE NEXT BATTLE */}
        <div className="absolute top-4 sm:top-8 inset-x-0 flex justify-center px-4">
          <div className="-skew-x-12 px-5 sm:px-9 py-1.5 bg-black/85 border-y-2 border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.75)]">
            <span
              className="block skew-x-12 text-xs sm:text-lg font-black tracking-[0.34em] text-amber-300 uppercase"
              style={{fontFamily: THEME.displayFont}}>
              GET READY FOR THE NEXT BATTLE
            </span>
          </div>
        </div>

        {/* Giant Metallic "VS" Center Slam Emblem */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="text-7xl sm:text-9xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-amber-300 to-rose-500 select-none"
            style={{
              fontFamily: THEME.displayFont,
              transform: `scale(${2.6 - slamIn * 1.6}) rotate(-8deg)`,
              filter: 'drop-shadow(0 0 26px rgba(251,191,36,0.95)) drop-shadow(0 6px 0 #090d18)',
            }}>
            VS
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // AAA LIVE 3D FIGHTING-GAME CHARACTER SELECT HUD (TRANSPARENT GLASS OVER 3D STAGE)
  // ============================================================================
  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-between overflow-hidden select-none pointer-events-auto"
      onPointerDown={handleBgPointerDown}
      onPointerMove={handleBgPointerMove}
      onPointerUp={handleBgPointerUp}
      onPointerCancel={handleBgPointerUp}
      onPointerLeave={handleBgPointerUp}>
      {/* Brief Chromatic / Energy Flash on Hero Lock-In */}
      {lockFlash && (
        <div
          className="absolute inset-0 pointer-events-none z-50"
          style={{
            boxShadow:
              'inset 12px 0 40px rgba(34,211,238,0.75), inset -12px 0 40px rgba(251,191,36,0.75)',
            background:
              'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.42) 0%, transparent 65%)',
          }}
        />
      )}

      {/* Hidden Bulk Portrait File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadPortraits(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* TOP ARCADE HEADER BAR */}
      <div className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 bg-gradient-to-b from-slate-950/90 via-slate-950/60 to-transparent z-20">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            className="text-base sm:text-2xl font-black italic tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-white to-cyan-300 whitespace-nowrap"
            style={{fontFamily: THEME.displayFont}}>
            ANIME LEGENDS: CLASH
          </div>
          <div
            className={`-skew-x-12 px-2.5 sm:px-3.5 py-0.5 border text-[10px] sm:text-xs font-black tracking-widest uppercase whitespace-nowrap ${
              step === 'p1'
                ? 'bg-cyan-500/25 border-cyan-300 text-cyan-200'
                : step === 'p2'
                  ? 'bg-rose-500/25 border-rose-300 text-rose-200'
                  : 'bg-amber-500/30 border-amber-300 text-amber-200 animate-pulse'
            }`}>
            <span className="block skew-x-12">
              {step === 'p1'
                ? 'STEP 1 · SELECT MAIN FIGHTER (P1)'
                : step === 'p2'
                  ? 'STEP 2 · SELECT PARTNER ALLY (P2)'
                  : 'DUO LOCKED · READY FOR BATTLE!'}
            </span>
          </div>
        </div>

        {/* Top-Right Utility Controls (Ally Mode, Upload Portraits, Sound, Help) */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-select-utility="true"
            onClick={() => {
              gameAudio.playCrispClick();
              onToggleAllyMode();
            }}
            className="px-2 py-1 rounded-md bg-slate-950/75 hover:bg-slate-800 border border-cyan-500/60 text-[10px] sm:text-[11px] font-black text-cyan-200 whitespace-nowrap">
            ALLY: {allyMode === 'always' ? 'ALWAYS ON' : 'SUMMON [G]'}
          </button>
          <button
            type="button"
            data-select-utility="true"
            onClick={() => {
              gameAudio.playCrispClick();
              fileInputRef.current?.click();
            }}
            className="px-2 py-1 rounded-md bg-slate-950/75 hover:bg-slate-800 border border-fuchsia-400/60 text-[10px] sm:text-[11px] font-black text-fuchsia-200 whitespace-nowrap">
            Upload Portraits
          </button>
          <button
            type="button"
            data-select-utility="true"
            onClick={onToggleMute}
            aria-label="Toggle Sound"
            className="px-2 py-1 rounded-md bg-slate-950/75 hover:bg-slate-800 border border-slate-600 text-slate-100 text-xs flex items-center gap-1">
            {sfxMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            type="button"
            data-select-utility="true"
            onClick={() => {
              gameAudio.playCrispClick();
              onOpenHowToPlay();
            }}
            className="px-2 py-1 rounded-md bg-slate-950/75 hover:bg-slate-800 border border-slate-600 text-cyan-200 text-[10px] sm:text-xs font-bold flex items-center gap-1">
            <Info size={13} />
            <span className="max-[420px]:hidden">Controls</span>
          </button>
        </div>
      </div>

      {/* MIDDLE ROW: TRANSPARENT GLASS P1 & P2 FIGHTER DOSSIER PANELS (Open Center Leaves 3D Fighters Unobstructed!) */}
      <div className="flex-1 min-h-0 flex items-start justify-between px-3 sm:px-6 pt-1 sm:pt-3 pointer-events-none gap-2">
        {/* TOP-LEFT DOSSIER: P1 MAIN FIGHTER */}
        <div className="w-[46%] sm:w-72 md:w-80 bg-slate-950/55 backdrop-blur-md border-l-4 border-y border-r border-white/15 rounded-r-xl p-2.5 sm:p-3.5 shadow-2xl space-y-2 [@media(max-height:450px)]:p-2"
          style={{borderLeftColor: p1Def.accentColor}}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] font-black tracking-widest">
                  P1 MAIN
                </span>
                {p1Locked && (
                  <span className="-skew-x-12 px-2 py-0.5 bg-amber-400 text-slate-950 text-[9px] sm:text-[10px] font-black tracking-wider border border-white shadow-[0_0_12px_rgba(251,191,36,0.9)]">
                    <span className="block skew-x-12">P1 LOCKED</span>
                  </span>
                )}
              </div>
              <h2
                className="text-xl sm:text-3xl [@media(max-height:450px)]:text-lg font-black italic tracking-wide text-white leading-none mt-1 truncate"
                style={{fontFamily: THEME.displayFont}}>
                {p1Def.name}
              </h2>
              <div
                className="h-[3px] w-24 sm:w-40 mt-1 -skew-x-12"
                style={{
                  backgroundColor: p1Def.accentColor,
                  boxShadow: `0 0 12px ${p1Def.accentColor}`,
                }}
              />
              <div
                className="text-[10px] sm:text-xs font-black tracking-[0.2em] uppercase mt-1 truncate"
                style={{color: p1Def.accentColor}}>
                {p1Def.codename}
              </div>
            </div>
          </div>

          {/* 4 Animated Neon Stat Bars (Smoothly Refill on Hover!) */}
          <div className="space-y-1 text-[10px] font-black [@media(max-height:450px)]:hidden">
            {[
              {label: 'POWER', val: p1Def.stats.power, col: '#fbbf24'},
              {label: 'SPEED', val: p1Def.stats.speed, col: '#22d3ee'},
              {label: 'RANGE', val: p1Extra.range, col: '#c084fc'},
              {label: 'AURA', val: p1Extra.aura, col: '#fb7185'},
            ].map((st) => (
              <div key={st.label} className="flex items-center gap-2">
                <span className="w-11 text-slate-300 tracking-wider">{st.label}</span>
                <div className="flex-1 h-1.5 bg-slate-900/90 rounded-full overflow-hidden border border-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${st.val}%`,
                      backgroundColor: st.col,
                      boxShadow: `0 0 8px ${st.col}`,
                    }}
                  />
                </div>
                <span className="w-6 text-right text-slate-200 tabular-nums">
                  {st.val}
                </span>
              </div>
            ))}
          </div>

          {/* Compact Glowing Move Keycap Badges (E / RMB / Q / X) */}
          <div className="grid grid-cols-2 gap-1 text-[9px] sm:text-[10px] pt-0.5 [@media(max-height:450px)]:hidden">
            {[
              {k: 'E', name: p1Def.skill.name, c: 'border-cyan-400/70 text-cyan-200'},
              {k: p1Def.special.keyLabel, name: p1Def.special.name, c: 'border-emerald-400/70 text-emerald-200'},
              {k: 'Q', name: p1Def.ultimate.name, c: 'border-amber-400/80 text-amber-200'},
              {k: 'X', name: HERO_FINISHERS[selectedHero][0].replace(/!$/, ''), c: 'border-rose-400/80 text-rose-200'},
            ].map((m) => (
              <div
                key={m.k}
                className="flex items-center gap-1 bg-slate-950/75 border border-white/10 rounded px-1.5 py-0.5 min-w-0">
                <span
                  className={`px-1 rounded border text-[8px] font-black shrink-0 ${m.c}`}>
                  {m.k}
                </span>
                <span className="truncate text-slate-200 font-bold">{m.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* TOP-RIGHT DOSSIER: P2 PARTNER ALLY (Appears live once P1 locked, or previews current duo partner) */}
        <div
          className={`w-[46%] sm:w-72 md:w-80 bg-slate-950/55 backdrop-blur-md border-r-4 border-y border-l border-white/15 rounded-l-xl p-2.5 sm:p-3.5 shadow-2xl space-y-2 transition-all duration-300 [@media(max-height:450px)]:p-2 ${
            p1Locked ? 'opacity-100 translate-x-0' : 'opacity-45 translate-x-1'
          }`}
          style={{borderRightColor: p2Def.accentColor}}>
          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              {p2Locked && (
                <span className="-skew-x-12 px-2 py-0.5 bg-emerald-400 text-slate-950 text-[9px] sm:text-[10px] font-black tracking-wider border border-white shadow-[0_0_12px_rgba(52,211,153,0.9)]">
                  <span className="block skew-x-12">P2 LOCKED</span>
                </span>
              )}
              <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-black tracking-widest">
                P2 ALLY
              </span>
            </div>
            <h2
              className="text-xl sm:text-3xl [@media(max-height:450px)]:text-lg font-black italic tracking-wide text-white leading-none mt-1 truncate"
              style={{fontFamily: THEME.displayFont}}>
              {p2Def.name}
            </h2>
            <div
              className="h-[3px] w-24 sm:w-40 ml-auto mt-1 -skew-x-12"
              style={{
                backgroundColor: p2Def.accentColor,
                boxShadow: `0 0 12px ${p2Def.accentColor}`,
              }}
            />
            <div
              className="text-[10px] sm:text-xs font-black tracking-[0.2em] uppercase mt-1 truncate"
              style={{color: p2Def.accentColor}}>
              {p1Locked ? p2Def.codename : 'LOCK P1 TO CHOOSE PARTNER'}
            </div>
          </div>

          <div className="space-y-1 text-[10px] font-black [@media(max-height:450px)]:hidden">
            {[
              {label: 'POWER', val: p2Def.stats.power, col: '#fbbf24'},
              {label: 'SPEED', val: p2Def.stats.speed, col: '#22d3ee'},
              {label: 'RANGE', val: p2Extra.range, col: '#c084fc'},
              {label: 'AURA', val: p2Extra.aura, col: '#fb7185'},
            ].map((st) => (
              <div key={st.label} className="flex items-center gap-2">
                <span className="w-6 text-slate-200 tabular-nums">{st.val}</span>
                <div className="flex-1 h-1.5 bg-slate-900/90 rounded-full overflow-hidden border border-white/10">
                  <div
                    className="h-full ml-auto rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${st.val}%`,
                      backgroundColor: st.col,
                      boxShadow: `0 0 8px ${st.col}`,
                    }}
                  />
                </div>
                <span className="w-11 text-right text-slate-300 tracking-wider">
                  {st.label}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1 text-[9px] sm:text-[10px] pt-0.5 [@media(max-height:450px)]:hidden">
            {[
              {k: 'E', name: p2Def.skill.name, c: 'border-cyan-400/70 text-cyan-200'},
              {k: 'Q', name: p2Def.ultimate.name, c: 'border-amber-400/80 text-amber-200'},
            ].map((m) => (
              <div
                key={`p2m-${m.k}`}
                className="flex items-center gap-1 bg-slate-950/75 border border-white/10 rounded px-1.5 py-0.5 min-w-0">
                <span className={`px-1 rounded border text-[8px] font-black shrink-0 ${m.c}`}>
                  {m.k}
                </span>
                <span className="truncate text-slate-200 font-bold">{m.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER SKEWED PARALLELOGRAM ARCADE ROSTER BAR + ACTION STRIP */}
      <div className="w-full max-w-full flex flex-col items-center gap-2 px-2 sm:px-4 pb-3 sm:pb-4 pt-2 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent z-20">
        {/* Step Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {step !== 'p1' && (
            <button
              type="button"
              onClick={handleBackToP1}
              className="-skew-x-12 px-3 sm:px-4 py-1.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-500 text-slate-200 text-xs font-black tracking-wider">
              <span className="flex items-center gap-1.5 skew-x-12">
                <RotateCw size={13} />
                <span>BACK / CHANGE P1</span>
              </span>
            </button>
          )}

          {step === 'p1' && (
            <button
              type="button"
              onClick={() => handleLockP1(selectedHero)}
              className="-skew-x-12 px-5 sm:px-7 py-2 rounded-md bg-gradient-to-r from-cyan-400 to-amber-300 hover:from-cyan-300 hover:to-amber-200 text-slate-950 text-xs sm:text-sm font-black tracking-widest shadow-[0_0_24px_rgba(34,211,238,0.65)]">
              <span className="flex items-center gap-1.5 skew-x-12">
                <Zap size={15} />
                <span>LOCK IN P1: {p1Def.name}</span>
              </span>
            </button>
          )}

          {step === 'p2' && (
            <button
              type="button"
              onClick={() => handleLockP2(partnerHero)}
              className="-skew-x-12 px-5 sm:px-7 py-2 rounded-md bg-gradient-to-r from-rose-500 to-emerald-400 hover:from-rose-400 hover:to-emerald-300 text-slate-950 text-xs sm:text-sm font-black tracking-widest shadow-[0_0_24px_rgba(244,63,94,0.65)]">
              <span className="flex items-center gap-1.5 skew-x-12">
                <Zap size={15} />
                <span>LOCK IN P2: {p2Def.name}</span>
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="start-button"
            onClick={handleLaunchVs}
            className={`-skew-x-12 px-5 sm:px-8 py-2 rounded-md font-black text-xs sm:text-base tracking-widest transition-all ${
              step === 'ready'
                ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-slate-950 border-2 border-white shadow-[0_0_32px_rgba(251,191,36,0.95)] animate-pulse'
                : 'bg-slate-900/90 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/75 text-amber-200'
            }`}>
            <span className="flex items-center gap-1.5 skew-x-12">
              <Play size={16} />
              <span>
                {step === 'ready'
                  ? 'ENTER BATTLE [SPACE / CLICK]'
                  : `QUICK BATTLE (${p1Def.name} + ${p2Def.name})`}
              </span>
            </span>
          </button>
        </div>

        {/* 6 Skewed Parallelogram Hero Tiles + 1 RANDOM Dice Tile */}
        <div className="w-full max-w-4xl flex items-center justify-center gap-1.5 sm:gap-2.5 overflow-x-auto py-1 px-2">
          {HERO_LIST.map((hero, idx) => {
            const isP1 = hero.id === selectedHero;
            const isP2 = hero.id === partnerHero && step !== 'p1';
            const isCursor = cursorIdx === idx;
            return (
              <button
                key={hero.id}
                type="button"
                onMouseEnter={() => handleHoverTile(idx)}
                onClick={() => handleClickTile(idx)}
                className={`relative group shrink-0 w-[50px] h-[64px] sm:w-[88px] sm:h-[96px] [@media(max-height:450px)]:w-[64px] [@media(max-height:450px)]:h-[60px] -skew-x-12 rounded-md overflow-hidden border-2 transition-all duration-150 ${
                  isP1
                    ? 'border-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.85)] scale-105 z-10'
                    : isP2
                      ? 'border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.85)] scale-105 z-10'
                      : isCursor
                        ? 'border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.7)] -translate-y-1'
                        : 'border-slate-600/90 hover:border-white/80 opacity-90 hover:opacity-100'
                }`}
                style={{
                  background: `linear-gradient(160deg, #0b1224 0%, ${hero.accentColor}38 100%)`,
                }}>
                <img
                  src={resolvePortrait(hero.id)}
                  alt={hero.name}
                  onError={() =>
                    setFailedStaticUrls((prev) => ({...prev, [hero.id]: true}))
                  }
                  className="w-full h-full object-cover skew-x-12 scale-125 group-hover:scale-135 transition-transform duration-200"
                />
                {/* Bottom Name Plate */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-2 pb-0.5 px-1">
                  <span
                    className="block skew-x-12 text-[8px] sm:text-[10px] font-black tracking-tight text-center truncate"
                    style={{color: hero.accentColor, fontFamily: THEME.displayFont}}>
                    {hero.name}
                  </span>
                </div>

                {/* Glowing Animated Corner Brackets for P1 (Cyan/Gold) & P2 (Crimson/Emerald) */}
                {isP1 && (
                  <>
                    <div className="absolute top-0.5 left-0.5 px-1 bg-cyan-400 text-slate-950 text-[8px] sm:text-[9px] font-black leading-tight">
                      <span className="block skew-x-12">P1</span>
                    </div>
                    <div className="absolute inset-0 border-2 border-amber-300/75 animate-pulse pointer-events-none" />
                  </>
                )}
                {isP2 && (
                  <>
                    <div className="absolute top-0.5 right-0.5 px-1 bg-rose-500 text-white text-[8px] sm:text-[9px] font-black leading-tight">
                      <span className="block skew-x-12">P2</span>
                    </div>
                    <div className="absolute inset-0 border-2 border-emerald-300/75 animate-pulse pointer-events-none" />
                  </>
                )}
              </button>
            );
          })}

          {/* Tile 7: RANDOM Dice Tile */}
          <button
            type="button"
            onMouseEnter={() => handleHoverTile(HERO_LIST.length)}
            onClick={() => handleClickTile(HERO_LIST.length)}
            className={`relative shrink-0 w-[50px] h-[64px] sm:w-[82px] sm:h-[96px] [@media(max-height:450px)]:w-[60px] [@media(max-height:450px)]:h-[60px] -skew-x-12 rounded-md border-2 flex flex-col items-center justify-center gap-1 transition-all duration-150 bg-gradient-to-br from-fuchsia-950/90 via-slate-900 to-cyan-950/90 ${
              cursorIdx === HERO_LIST.length
                ? 'border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.8)] -translate-y-1'
                : 'border-fuchsia-500/70 hover:border-amber-300'
            }`}>
            <span
              className="skew-x-12 text-xl sm:text-3xl font-black text-amber-300 leading-none"
              style={{fontFamily: THEME.displayFont}}>
              ?
            </span>
            <span className="skew-x-12 text-[8px] sm:text-[10px] font-black tracking-widest text-fuchsia-200 uppercase">
              RANDOM
            </span>
          </button>
        </div>

        <div className="text-[10px] text-slate-400 font-semibold tracking-wider text-center [@media(max-height:450px)]:hidden">
          WASD / ARROWS Navigate · CLICK / ENTER Lock In · DRAG STAGE Orbit 3D Camera · ESC Back
        </div>
      </div>
    </div>
  );
});
