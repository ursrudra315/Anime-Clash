// tslint:disable
/* eslint-disable */
import {
  Activity,
  Home,
  Info,
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CharacterSelectOverlay} from './components/CharacterSelectOverlay';
import type {ShowcaseStageControl} from './components/CharacterSelectStage';
import {
  getConfig,
  getWaveSquad,
  getWaveSquadTitle,
  HERO_FINISHERS,
  HERO_LIST,
  HERO_MAP,
  THEME,
  TOTAL_CAMPAIGN_WAVES,
  VILLAIN_DEF_MAP,
  WAVE_UPGRADES,
} from './constants';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  createTouchState,
  FloatingStick,
  HoldButton,
  LookDragZone,
  TapButton,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  AllyMode,
  GraphicsQuality,
  HeroId,
  HudTelemetry,
  LightingPreset,
  WaveUpgradeId,
  WaveUpgradesState,
  WeatherMode,
} from './types';
import BackgroundMusic from './utils/BackgroundMusic';
import {battleSynthMusic} from './utils/BattleSynthMusic';
import {gameAudio, type GameState, MenuOverlay} from './utils/helper';
import {getBossPortraitUrl, getHeroPortraitUrl} from './utils/portraits';
import {
  canSkipVictoryPose,
  VICTORY_POSE_PROFILES,
} from './utils/victoryPose';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

function createInitialUpgrades(): WaveUpgradesState {
  return {
    damageStacks: 0,
    mobilityStacks: 0,
    cooldownStacks: 0,
  };
}

function createInitialTelemetry(
  heroId: HeroId,
  partnerId: HeroId = 'solaris',
  allyMode: AllyMode = 'always',
  waveNum = 1,
): HudTelemetry {
  const squad = getWaveSquad(waveNum);
  const bDef = VILLAIN_DEF_MAP[squad[0] ?? 'cyberBruiser'];
  const hpScale = 1 + (waveNum - 1) * 0.25;
  return {
    hp: getConfig('playerMaxHealth'),
    maxHp: getConfig('playerMaxHealth'),
    energy: 35,
    score: 0,
    heroId,
    waveNumber: waveNum,
    endlessCycle: Math.max(0, waveNum - TOTAL_CAMPAIGN_WAVES),
    bossKind: bDef.kind,
    bossName: bDef.name,
    bossTitle: bDef.title,
    bossHp: Math.round(bDef.baseHp * hpScale),
    bossMaxHp: Math.round(bDef.baseHp * hpScale),
    bossActive: true,
    bossEntranceTimer: 2.5,
    isFlying: false,
    isGrappling: false,
    leapCharge: 0,
    pointerLocked: false,
    cdPrimary: 0,
    cdSkill: 0,
    cdDash: 0,
    cdSpecial: 0,
    lockedOn: false,
    isBlocking: false,
    parryPopupTimer: 0,
    awakeningGauge: 25,
    awakeningActive: false,
    awakeningRemaining: 0,
    awakeningZoomTimer: 0,
    bossPhase2: false,
    bossPhase2BannerTimer: 0,
    clashActive: false,
    clashProgress: 50,
    clashTimer: 0,
    hitFlash: 0,
    impactFlash: 0,
    dodgeFlash: 0,
    speedLines: 0,
    bannerText: '',
    cinematicTimer: 0,
    cinematicBannerText: '',
    isPowerCharging: false,
    chromaticFlash: 0,
    koGraphicTimer: 0,
    dramaticFinishReady: false,
    dramaticKoTimer: 0,
    dramaticKoTitle: '',
    dramaticKoBwFlash: 0,
    dramaticKoWhiteFlash: 0,
    dramaticKoEmeraldTint: 0,
    partnerId,
    partnerHp: getConfig('playerMaxHealth'),
    partnerMaxHp: getConfig('playerMaxHealth'),
    partnerActive: allyMode === 'always',
    partnerDowned: false,
    partnerReviveTimer: 0,
    partnerSummonRemaining: 0,
    partnerSummonCd: 0,
    allyMode,
    hotSwapCd: 0,
    tagSwapFlash: 0,
    tagUltTimer: 0,
    tagUltHero1: heroId,
    tagUltHero2: partnerId,
    villains: squad.map((k, idx) => {
      const vd = VILLAIN_DEF_MAP[k];
      const vhp = Math.round(vd.baseHp * hpScale);
      return {
        id: idx,
        kind: k,
        name: vd.name,
        title: vd.title,
        accentColor: vd.accentColor,
        hp: vhp,
        maxHp: vhp,
        level: waveNum,
        alive: true,
        superArmor: false,
      };
    }),
    waveSquadBanner: `WAVE ${waveNum} — SQUAD INCOMING! (${getWaveSquadTitle(waveNum)})`,
    attackCalloutText: '',
    attackCalloutSub: '',
    attackCalloutColor: '#fbbf24',
    attackCalloutTimer: 0,
    emergencyBackupOpen: false,
    dynamicCamEnabled: true,
    introActive: waveNum === 1,
    introElapsed: 0,
    introLetterboxPct: waveNum === 1 ? 12 : 0,
    introTitleVisible: false,
    royalIntroActive: false,
    royalIntroTitle: '',
    royalIntroSub: '',
    royalIntroAccent: '#ff2e4c',
    royalIntroLetterboxPct: 0,
    weatherMode: 'auto',
    collapsedBuildingsCount: 0,
    defeatReplayPhase: 'none',
    defeatReplayProgress: 0,
    defeatVillainName: 'KAIRO',
    defeatMoveName: 'PLASMA STRIKE',
    defeatAccentColor: '#ff2e4c',
    villainSigWarnTimer: 0,
    villainSigWarnText: '',
    villainSigActive: false,
    villainSigTitle: '',
    villainSigSub: '',
    villainSigAccent: '#ff2e4c',
    impactFrameTimer: 0,
    impactFrameInverted: false,
    lastCastKey: '',
    lastCastTimer: 0,
    victoryPoseActive: false,
    victoryPoseElapsed: 0,
    victoryPoseHeroId: heroId,
    victoryPoseWave: waveNum,
    victoryPoseFinal: false,
  };
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.max(1, initialLevel);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [selectedHero, setSelectedHero] = useState<HeroId>('titan');
  const [partnerHero, setPartnerHero] = useState<HeroId>('solaris');
  const [allyMode, setAllyMode] = useState<AllyMode>('always');
  const [selectShowP2, setSelectShowP2] = useState(false);
  const [customPortraits, setCustomPortraits] = useState<
    Partial<Record<HeroId, string>>
  >({});
  const selectStageControlRef = useRef<ShowcaseStageControl>({
    p1Hero: 'titan',
    p2Hero: 'solaris',
    showP2: false,
    focusedSlot: 1,
    p1LockNonce: 0,
    p2LockNonce: 0,
    orbitYaw: 0,
    parallaxX: 0,
    parallaxY: 0,
  });
  const [waveNumber, setWaveNumber] = useState(startLevel);
  const [waveJumpNonce, setWaveJumpNonce] = useState(0);
  const [waveModal, setWaveModal] = useState<'none' | 'upgrade' | 'victoryBanner'>('none');
  const [upgrades, setUpgrades] = useState<WaveUpgradesState>(createInitialUpgrades);
  const upgradesRef = useRef(upgrades);
  upgradesRef.current = upgrades;
  const [fullHealSignal, setFullHealSignal] = useState(0);
  const [resetCitySignal, setResetCitySignal] = useState(0);
  const [collapseNearestSignal, setCollapseNearestSignal] = useState(0);
  const [victoryPoseSignal, setVictoryPoseSignal] = useState(0);
  const [victoryPoseSkipSignal, setVictoryPoseSkipSignal] = useState(0);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('sunset');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>('medium');
  const fpsDomRef = useRef<HTMLSpanElement | null>(null);
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [isEmergencyBackupOpen, setIsEmergencyBackupOpen] = useState(false);
  const [emergencyBackupHero, setEmergencyBackupHero] = useState<HeroId | null>(null);
  const [emergencyBackupNonce, setEmergencyBackupNonce] = useState(0);
  const [dynamicCamEnabled, setDynamicCamEnabled] = useState(true);

  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  useTouchReset(
    touchRef,
    gameState.status,
    showTouchControls,
    isGameMenuOpen || waveModal !== 'none',
  );

  // Procedural Hero & Boss Portrait URLs (100% self-contained Canvas data URLs)
  const heroPortraits = useMemo(
    () => ({
      titan: getHeroPortraitUrl('titan'),
      solaris: getHeroPortraitUrl('solaris'),
      kaze: getHeroPortraitUrl('kaze'),
      vector: getHeroPortraitUrl('vector'),
      aether: getHeroPortraitUrl('aether'),
      kensai: getHeroPortraitUrl('kensai'),
    }),
    [],
  );

  const hudTelemetryRef = useRef<HudTelemetry>(
    createInitialTelemetry('titan', 'solaris', 'always', startLevel),
  );
  const [hud, setHud] = useState<HudTelemetry>(() =>
    createInitialTelemetry('titan', 'solaris', 'always', startLevel),
  );

  const handleHudSync = useCallback(() => {
    setHud({...hudTelemetryRef.current});
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('skyline-fonts')) {
      const link = document.createElement('link');
      link.id = 'skyline-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Rajdhani:wght@600;700&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
  }, []);

  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as unknown as Record<string, unknown>).canHandleBackKey =
      canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  // --- Game Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      const safeWave = Math.max(1, level);
      levelStartScoreRef.current = score;
      prevLevelRef.current = safeWave;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      const freshHud = createInitialTelemetry(
        selectedHero,
        partnerHero,
        allyMode,
        safeWave,
      );
      freshHud.score = score;
      hudTelemetryRef.current = freshHud;
      setHud(freshHud);
      setWaveNumber(safeWave);
      setWaveModal('none');
      if (safeWave === 1) {
        setUpgrades(createInitialUpgrades());
      }
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: safeWave,
        score,
      }));
      setGameKey((prev) => prev + 1);
      gameAudio.resume();
      if (sdk) sdk.startGame();
    },
    [allyMode, partnerHero, sdk, selectedHero],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  // Triggered after final villain of the Multi-Villain Wave is defeated!
  const handleBossDefeated = useCallback((defeatedWave: number) => {
    setIsEmergencyBackupOpen(false);
    if (defeatedWave === 6) {
      // Beat Wave 6 (Final Gauntlet: VEXUS + TITAN-X + RYUJIN) -> Victory Banner + Endless Mode!
      setWaveModal('victoryBanner');
    } else {
      // Beat Waves 1-5 or 7+ -> Show 3 Upgrade Cards!
      setWaveModal('upgrade');
    }
  }, []);

  const handleToggleDynamicCam = useCallback(() => {
    setDynamicCamEnabled((v) => !v);
  }, []);

  const handleCycleWeather = useCallback(() => {
    setWeatherMode((m) =>
      m === 'auto' ? 'storm' : m === 'storm' ? 'clear' : 'auto',
    );
  }, []);

  const handleCycleGraphicsQuality = useCallback(() => {
    setGraphicsQuality((q) =>
      q === 'high' ? 'medium' : q === 'medium' ? 'fast' : 'high',
    );
  }, []);

  const handlePickEmergencyBackup = useCallback((heroId: HeroId) => {
    gameAudio.playPowerupChime();
    setPartnerHero(heroId);
    setEmergencyBackupHero(heroId);
    setEmergencyBackupNonce((n) => n + 1);
    setIsEmergencyBackupOpen(false);
  }, []);

  const handleSelectWaveUpgrade = useCallback(
    (upgradeId: WaveUpgradeId) => {
      gameAudio.playPowerupChime();
      setUpgrades((prev) => ({
        damageStacks:
          upgradeId === 'damage' ? prev.damageStacks + 1 : prev.damageStacks,
        mobilityStacks:
          upgradeId === 'mobility'
            ? prev.mobilityStacks + 1
            : prev.mobilityStacks,
        cooldownStacks:
          upgradeId === 'recovery'
            ? prev.cooldownStacks + 1
            : prev.cooldownStacks,
      }));
      if (upgradeId === 'recovery') {
        setFullHealSignal((n) => n + 1);
      }
      const nextWave = waveNumber + 1;
      setWaveModal('none');
      setWaveNumber(nextWave);
      setGameState((prev) => ({...prev, level: nextWave}));
    },
    [waveNumber],
  );

  const handleContinueEndless = useCallback(() => {
    gameAudio.playPowerupChime();
    setWaveModal('upgrade');
  }, []);

  const handleSwitchHero = useCallback(() => {
    gameAudio.playCrispClick();
    setWaveModal('none');
    setIsGameMenuOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  const handleTogglePauseMenu = useCallback(() => {
    if (gameStateRef.current.status !== 'PLAYING') return;
    setIsHowToPlayOpen(false);
    setIsGameMenuOpen((prev) => {
      const next = !prev;
      if (next && document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      return next;
    });
  }, []);

  usePlaygroundGameLifecycle(gameState, sdk);

  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const handleToggleSandbox = useCallback(() => {
    setIsSandboxOpen((v) => !v);
  }, []);

  const handleTriggerDramaticFinish = useCallback((variant?: 1 | 2 | 3) => {
    const key =
      variant === 1
        ? 'hero1'
        : variant === 2
          ? 'hero2'
          : variant === 3
            ? 'hero3'
            : 'dramaticFinish';
    sharedInputRef.current.actions[key] = true;
    window.setTimeout(() => {
      sharedInputRef.current.actions[key] = false;
    }, 120);
  }, []);

  const handleSelectMainHero = useCallback(
    (id: HeroId) => {
      if (id === partnerHero) {
        setPartnerHero(selectedHero);
      }
      setSelectedHero(id);
      selectStageControlRef.current.p1Hero = id;
    },
    [partnerHero, selectedHero],
  );

  const handleSelectPartnerHero = useCallback(
    (id: HeroId) => {
      if (id === selectedHero) {
        setSelectedHero(partnerHero);
      }
      setPartnerHero(id);
      selectStageControlRef.current.p2Hero = id;
    },
    [partnerHero, selectedHero],
  );

  const handleUploadPortraits = useCallback((files: FileList) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setCustomPortraits((prev) => {
      const next = {...prev};
      const used = new Set<HeroId>();
      // First pass: match uploaded filenames containing hero ids or names
      for (const file of arr) {
        const lower = file.name.toLowerCase();
        const match = HERO_LIST.find(
          (h) =>
            lower.includes(h.id) ||
            lower.includes(h.name.toLowerCase().replace('-', '')),
        );
        if (match && !used.has(match.id)) {
          used.add(match.id);
          next[match.id] = URL.createObjectURL(file);
        }
      }
      // Second pass: assign any remaining files sequentially across roster slots
      let slotIdx = 0;
      for (const file of arr) {
        const lower = file.name.toLowerCase();
        const alreadyMatched = HERO_LIST.some(
          (h) =>
            used.has(h.id) &&
            (lower.includes(h.id) ||
              lower.includes(h.name.toLowerCase().replace('-', ''))),
        );
        if (alreadyMatched) continue;
        while (slotIdx < HERO_LIST.length && used.has(HERO_LIST[slotIdx].id)) {
          slotIdx++;
        }
        if (slotIdx < HERO_LIST.length) {
          const hid = HERO_LIST[slotIdx].id;
          used.add(hid);
          next[hid] = URL.createObjectURL(file);
          slotIdx++;
        }
      }
      return next;
    });
    gameAudio.playPowerupChime();
  }, []);

  const handleHotSwapHeroes = useCallback((newMain: HeroId, newPartner: HeroId) => {
    setSelectedHero(newMain);
    setPartnerHero(newPartner);
  }, []);

  const pulseAction = useCallback(
    (action: 'hotSwap' | 'tagUltimate' | 'summonPartner' | 'confirm') => {
      sharedInputRef.current.actions[action] = true;
      window.setTimeout(() => {
        sharedInputRef.current.actions[action] = false;
      }, 120);
    },
    [],
  );

  const handleJumpWave = useCallback((targetWave: number) => {
    gameAudio.playCrispClick();
    setWaveModal('none');
    setWaveNumber(targetWave);
    setWaveJumpNonce((n) => n + 1);
    setGameState((prev) => ({...prev, level: targetWave}));
  }, []);

  const isOverlayVisible =
    isGameMenuOpen ||
    isHowToPlayOpen ||
    isEmergencyBackupOpen ||
    waveModal !== 'none' ||
    gameState.status !== 'PLAYING';
  const isMusicPlaying = gameState.status === 'PLAYING' && !isOverlayVisible;

  // Dynamic Web Audio Synth Soundtrack (Dark-Synth Groove on Character Select -> Driving Battle Beat in Gameplay!)
  const isSelectGrooveActive =
    gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen;
  useEffect(() => {
    if (isMusicPlaying) {
      battleSynthMusic.start('battle');
    } else if (isSelectGrooveActive) {
      battleSynthMusic.start('menu');
    } else {
      battleSynthMusic.stop();
    }
    return () => battleSynthMusic.stop();
  }, [isMusicPlaying, isSelectGrooveActive]);

  useEffect(() => {
    battleSynthMusic.setMuted(musicMuted || sfxMuted);
  }, [musicMuted, sfxMuted]);

  useEffect(() => {
    battleSynthMusic.setPhase2(hud.bossPhase2);
  }, [hud.bossPhase2]);

  const activeHero = HERO_MAP[selectedHero];
  const partnerHeroDef = HERO_MAP[partnerHero];
  const awakeReady = hud.awakeningGauge >= 100 && !hud.awakeningActive;
  const bossPortraitUrl = getBossPortraitUrl(hud.bossKind);
  const hpPct = Math.max(
    0,
    Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100),
  );
  const partnerHpPct = Math.max(
    0,
    Math.min(100, (hud.partnerHp / Math.max(1, hud.partnerMaxHp)) * 100),
  );
  const ultReady = hud.energy >= 100;

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-zinc-950 text-white select-none"
      style={{fontFamily: THEME.fontFamily}}>
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* Compact Top Gameplay Header (hidden cleanly during Movie Intro, Royal Villain Entrance, Defeat Replay & Photo Mode!) */}
      {gameState.status === 'PLAYING' &&
        !photoMode &&
        !hud.introActive &&
        !hud.royalIntroActive &&
        !hud.villainSigActive &&
        hud.defeatReplayPhase === 'none' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-950/94 border-b border-amber-500/40 z-20 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <div className="px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500/30 to-fuchsia-500/30 border border-amber-400/70 text-[11px] sm:text-xs font-black tracking-wide text-amber-200 whitespace-nowrap">
              WAVE {hud.waveNumber}
              {hud.waveNumber > TOTAL_CAMPAIGN_WAVES
                ? ' · ENDLESS'
                : ` / ${TOTAL_CAMPAIGN_WAVES}`}
            </div>
            <div className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] sm:text-xs font-bold whitespace-nowrap">
              <span className="text-slate-400 mr-1 max-[400px]:hidden">SCORE</span>
              <span className="text-amber-300 tabular-nums">
                {hud.score.toLocaleString()}
              </span>
            </div>
            <div className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-black whitespace-nowrap" style={{color: activeHero.accentColor}}>
              {activeHero.name}
            </div>
            <button
              type="button"
              onClick={() => setSfxMuted(gameAudio.toggleMute())}
              aria-label="Toggle Sound"
              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs flex items-center gap-1">
              {sfxMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
            <button
              type="button"
              onClick={handleToggleDynamicCam}
              className={`px-2 py-0.5 rounded-md border text-[11px] font-black whitespace-nowrap ${
                dynamicCamEnabled
                  ? 'bg-emerald-500/25 border-emerald-400/80 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}>
              [C] Cinematic Cam: {dynamicCamEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                handleCycleGraphicsQuality();
              }}
              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-fuchsia-400/60 text-fuchsia-200 text-[11px] font-black whitespace-nowrap">
              [O] GFX: {graphicsQuality.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={handleToggleSandbox}
              className={`px-2 py-0.5 rounded-md border text-[11px] font-black whitespace-nowrap ${
                isSandboxOpen
                  ? 'bg-cyan-500 text-slate-950 border-white'
                  : 'bg-slate-900 hover:bg-slate-800 border-cyan-500/60 text-cyan-200'
              }`}>
              Tools (T)
            </button>
          </div>

          <button
            type="button"
            onClick={handleTogglePauseMenu}
            data-testid="menu-button"
            className="shrink-0 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-amber-400/60 text-amber-200 px-2.5 py-1 rounded-md text-xs font-bold">
            <Settings size={14} />
            <span>Menu</span>
          </button>
        </header>
      )}

      {/* Main 3D Battleground Viewport */}
      <div className="flex-1 w-full min-h-0 relative bg-slate-950 overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          selectedHero={selectedHero}
          partnerHero={partnerHero}
          allyMode={allyMode}
          onHotSwapHeroes={handleHotSwapHeroes}
          emergencyBackupHero={emergencyBackupHero}
          emergencyBackupNonce={emergencyBackupNonce}
          onEmergencyBackupTrigger={setIsEmergencyBackupOpen}
          dynamicCamEnabled={dynamicCamEnabled}
          onToggleDynamicCam={handleToggleDynamicCam}
          waveNumber={waveNumber}
          waveJumpNonce={waveJumpNonce}
          lightingPreset={lightingPreset}
          weatherMode={weatherMode}
          onCycleWeather={handleCycleWeather}
          graphicsQuality={graphicsQuality}
          onCycleGraphicsQuality={handleCycleGraphicsQuality}
          fpsDomRef={fpsDomRef}
          resetCitySignal={resetCitySignal}
          collapseNearestSignal={collapseNearestSignal}
          victoryPoseSignal={victoryPoseSignal}
          victoryPoseSkipSignal={victoryPoseSkipSignal}
          victoryShowcaseActive={
            waveModal === 'victoryBanner' || gameState.status === 'VICTORY'
          }
          onToggleSandbox={handleToggleSandbox}
          upgradesRef={upgradesRef}
          fullHealSignal={fullHealSignal}
          onBossDefeated={handleBossDefeated}
          isPaused={isGameMenuOpen || isHowToPlayOpen || waveModal !== 'none'}
          onTogglePauseMenu={handleTogglePauseMenu}
          assistOnRef={assistOnRef}
          hudTelemetryRef={hudTelemetryRef}
          onHudSync={handleHudSync}
          isOverlayVisible={isOverlayVisible}
          selectStageControlRef={selectStageControlRef}
          selectShowP2={selectShowP2}
        />

        {/* 3D VICTORY POSE CINEMATIC HUD — Center viewport kept wide open for the live 3D posing hero! */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.victoryPoseActive &&
          (() => {
            const vp = VICTORY_POSE_PROFILES[hud.victoryPoseHeroId] ?? VICTORY_POSE_PROFILES[selectedHero];
            const skippable = canSkipVictoryPose(hud.victoryPoseElapsed);
            return (
              <div
                data-testid="victory-pose-hud"
                className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between">
                {/* Top Cinema Bar with Victory Title */}
                <div className="w-full bg-gradient-to-b from-slate-950/92 via-slate-950/70 to-transparent px-6 pt-3 pb-7 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="px-3 py-1 rounded-md border text-xs font-black tracking-[0.22em] uppercase shadow-lg"
                      style={{
                        borderColor: vp.accentColor,
                        color: vp.accentColor,
                        backgroundColor: 'rgba(2, 6, 23, 0.85)',
                      }}>
                      {hud.victoryPoseFinal
                        ? 'FINAL GAUNTLET CLEARED'
                        : `WAVE ${hud.victoryPoseWave} VICTORY`}
                    </div>
                    <div
                      className="text-xl sm:text-2xl font-black tracking-wider text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
                      style={{fontFamily: THEME.displayFont}}>
                      {vp.poseTitle}
                    </div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="text-[10px] font-bold tracking-[0.2em] text-slate-400 uppercase">
                      SCORE
                    </div>
                    <div className="text-lg font-black text-amber-300 tabular-nums">
                      {hud.score.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Bottom Lower-Third Winner Card — keeps center hero silhouette 100% unobstructed */}
                <div className="w-full bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent px-6 pt-8 pb-5 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3">
                  <div className="max-w-xl">
                    <div className="flex items-center gap-2.5 mb-1">
                      <span
                        className="inline-block w-2.5 h-7 rounded-sm"
                        style={{backgroundColor: vp.accentColor}}
                      />
                      <h2
                        className="text-3xl sm:text-4xl font-black tracking-wide text-white drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)]"
                        style={{fontFamily: THEME.displayFont}}>
                        {vp.heroName} WINS!
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-200 italic drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] pl-5">
                      {vp.quote}
                    </p>
                  </div>
                  {skippable && (
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setVictoryPoseSkipSignal((n) => n + 1);
                      }}
                      className="pointer-events-auto shrink-0 px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm tracking-wider uppercase text-slate-950 shadow-xl transition-transform hover:scale-105 active:scale-95"
                      style={{
                        background: `linear-gradient(90deg, ${vp.accentColor}, ${vp.secondaryColor})`,
                      }}>
                      [SPACE] CONTINUE →
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

        {/* Tiny Unobtrusive Live FPS Counter in Top-Right Corner (Direct DOM Ref — ZERO React re-renders!) */}
        <div className="absolute top-1.5 right-2 z-30 pointer-events-none flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950/75 border border-emerald-400/40 text-[10px] font-black tracking-wider text-emerald-300 tabular-nums">
          <span ref={fpsDomRef}>60 FPS</span>
          <span className="text-slate-400">· {graphicsQuality.toUpperCase()}</span>
        </div>

        {/* Radial Speedlines & Screen Flash Juice */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.speedLines > 0.1 && (
            <div
              className="absolute inset-0 pointer-events-none z-10"
              style={{
                opacity: hud.speedLines * 0.55,
                background:
                  'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.42) 0deg 1.2deg, transparent 1.2deg 9deg)',
                WebkitMaskImage:
                  'radial-gradient(circle at 50% 50%, transparent 48%, black 88%)',
                maskImage:
                  'radial-gradient(circle at 50% 50%, transparent 48%, black 88%)',
              }}
            />
          )}
        {gameState.status === 'PLAYING' && hud.dodgeFlash > 0.04 && (
          <div
            className="absolute inset-0 pointer-events-none z-10 border-4 border-cyan-400/80"
            style={{backgroundColor: `rgba(34,211,238,${hud.dodgeFlash * 0.2})`}}
          />
        )}
        {gameState.status === 'PLAYING' && hud.impactFlash > 0.04 && (
          <div
            className="absolute inset-0 pointer-events-none z-10"
            style={{
              backgroundColor: `rgba(255,248,210,${hud.impactFlash * 0.35})`,
            }}
          />
        )}
        {gameState.status === 'PLAYING' && hud.hitFlash > 0.04 && (
          <div
            className="absolute inset-0 pointer-events-none z-10 border-4 border-rose-500/80"
            style={{backgroundColor: `rgba(225,29,72,${hud.hitFlash * 0.25})`}}
          />
        )}

        {/* 0.2s Hot-Swap Tag Flash */}
        {gameState.status === 'PLAYING' && hud.tagSwapFlash > 0.01 && (
          <div
            className="absolute inset-0 pointer-events-none z-20 border-4 border-amber-300/90"
            style={{
              opacity: Math.min(1, hud.tagSwapFlash * 4),
              background:
                'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.22) 0%, rgba(251,191,36,0.24) 100%)',
            }}
          />
        )}

        {/* DUAL TAG-TEAM ULTIMATE WIDE TWO-SHOT LETTERBOX & SPLIT-BANNER */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.tagUltTimer > 0.01 && (
            <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
              <div
                className="absolute inset-0"
                style={{
                  opacity: 0.6,
                  background:
                    'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.45) 0deg 1.1deg, transparent 1.1deg 7.5deg)',
                  WebkitMaskImage:
                    'radial-gradient(circle at 50% 50%, transparent 42%, black 86%)',
                  maskImage:
                    'radial-gradient(circle at 50% 50%, transparent 42%, black 86%)',
                }}
              />
              <div className="absolute top-0 inset-x-0 h-10 sm:h-14 bg-black border-b-2 border-cyan-400/80" />
              <div className="absolute bottom-0 inset-x-0 h-10 sm:h-14 bg-black border-t-2 border-amber-400/80" />
              <div className="absolute top-12 sm:top-16 inset-x-0 flex justify-center px-3">
                <div className="flex items-center gap-2 sm:gap-3 -skew-x-12 bg-slate-950/92 border-2 border-white px-3 sm:px-5 py-1.5 shadow-[0_0_36px_rgba(56,189,248,0.85)]">
                  {heroPortraits[hud.tagUltHero1] && (
                    <img
                      src={heroPortraits[hud.tagUltHero1]}
                      alt={HERO_MAP[hud.tagUltHero1].name}
                      className="skew-x-12 w-10 h-10 sm:w-14 sm:h-14 rounded-lg border-2 border-amber-300 object-cover"
                    />
                  )}
                  <div className="skew-x-12 text-center px-1 sm:px-2">
                    <div
                      className="text-base sm:text-2xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-white to-cyan-300"
                      style={{fontFamily: THEME.displayFont}}>
                      TAG-TEAM ULTIMATE!
                    </div>
                    <div className="text-[10px] sm:text-xs font-black tracking-wider text-fuchsia-200">
                      {HERO_MAP[hud.tagUltHero1].name} × {HERO_MAP[hud.tagUltHero2].name} · 1.8× POWER
                    </div>
                  </div>
                  {heroPortraits[hud.tagUltHero2] && (
                    <img
                      src={heroPortraits[hud.tagUltHero2]}
                      alt={HERO_MAP[hud.tagUltHero2].name}
                      className="skew-x-12 w-10 h-10 sm:w-14 sm:h-14 rounded-lg border-2 border-cyan-300 object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          )}

        {/* 6.0-SECOND 4-SHOT TAG-TEAM DUO HERO INTRO CUTSCENE: 12% Letterbox Bars, Dual Title Card (3.3–5.0s) & [SPACE] Skip Intro */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.introActive && (
            <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
              {/* Top 12% Black Cinema Letterbox Bar (smoothly retracts in Shot 4: 5.0–6.0s) */}
              <div
                className="absolute top-0 inset-x-0 bg-black transition-[height] duration-100 ease-out"
                style={{height: `${hud.introLetterboxPct}vh`}}
              />
              {/* Bottom 12% Black Cinema Letterbox Bar (smoothly retracts in Shot 4: 5.0–6.0s) */}
              <div
                className="absolute bottom-0 inset-x-0 bg-black transition-[height] duration-100 ease-out flex items-center justify-end px-4 sm:px-6"
                style={{height: `${hud.introLetterboxPct}vh`}}>
                <button
                  type="button"
                  onClick={() => pulseAction('confirm')}
                  className="pointer-events-auto px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] sm:text-xs font-bold tracking-widest text-slate-200 uppercase">
                  [SPACE] Skip Intro
                </button>
              </div>
              {/* Subtle Cinematic Vignette */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, transparent 48%, rgba(0,0,0,0.58) 100%)',
                }}
              />
              {/* Sleek Lower-Left Dual Movie Title Card during Shot 3 (3.3–5.0s): [P1 NAME] × [P2 NAME] / TAG-TEAM VANGUARD */}
              {hud.introTitleVisible && (
                <div
                  className="absolute left-5 sm:left-10 transition-all duration-300"
                  style={{
                    bottom: `calc(${Math.max(4, hud.introLetterboxPct)}vh + 22px)`,
                    opacity:
                      hud.introElapsed > 4.75
                        ? Math.max(0, (5.1 - hud.introElapsed) / 0.35)
                        : Math.min(1, Math.max(0, (hud.introElapsed - 3.3) / 0.28)),
                  }}>
                  <div
                    className="flex flex-wrap items-baseline gap-2.5 sm:gap-4 text-2xl sm:text-5xl font-black tracking-[0.18em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)] leading-none"
                    style={{fontFamily: THEME.displayFont}}>
                    <span style={{color: activeHero.accentColor}}>{activeHero.name}</span>
                    <span className="text-white/85 text-xl sm:text-4xl">×</span>
                    <span style={{color: partnerHeroDef.accentColor}}>{partnerHeroDef.name}</span>
                  </div>
                  <div
                    className="h-[3.5px] w-64 sm:w-[420px] mt-2.5 rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${activeHero.accentColor}, #ffffff 50%, ${partnerHeroDef.accentColor})`,
                      boxShadow: `0 0 20px ${activeHero.accentColor}, 0 0 24px ${partnerHeroDef.accentColor}`,
                    }}
                  />
                  <div className="text-xs sm:text-sm font-black tracking-[0.36em] uppercase mt-1.5 text-slate-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                    TAG-TEAM VANGUARD
                  </div>
                </div>
              )}
            </div>
          )}

        {/* 3.2-SECOND HIGH-AURA ROYAL CINEMATIC VILLAIN ENTRANCE OVERLAY (Lower-Right Crimson-and-Gold Banner + [SPACE] Skip) */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.royalIntroActive && (
            <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
              <div
                className="absolute top-0 inset-x-0 bg-black border-b-2 border-amber-400/75 transition-[height] duration-100 ease-out"
                style={{height: `${hud.royalIntroLetterboxPct}vh`}}
              />
              <div
                className="absolute bottom-0 inset-x-0 bg-black border-t-2 border-rose-500/75 transition-[height] duration-100 ease-out flex items-center justify-start px-4 sm:px-6"
                style={{height: `${hud.royalIntroLetterboxPct}vh`}}>
                <button
                  type="button"
                  onClick={() => pulseAction('confirm')}
                  className="pointer-events-auto px-3 py-1 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/45 text-[11px] sm:text-xs font-black tracking-widest text-amber-200 uppercase">
                  [SPACE] Skip
                </button>
              </div>
              <div
                className="absolute right-4 sm:right-10 max-w-md sm:max-w-lg transition-all duration-300"
                style={{bottom: `calc(${Math.max(4, hud.royalIntroLetterboxPct)}vh + 18px)`}}>
                <div className="-skew-x-12 bg-gradient-to-l from-slate-950/96 via-rose-950/92 to-slate-950/90 border-r-4 border-y-2 border-l border-amber-400 px-5 sm:px-7 py-2.5 shadow-[0_0_45px_rgba(244,63,94,0.6)]">
                  <div className="skew-x-12 text-right">
                    <div className="text-[10px] sm:text-xs font-black tracking-[0.32em] text-amber-300 uppercase">
                      ROYAL VILLAIN ARRIVAL
                    </div>
                    <div
                      className="text-xl sm:text-4xl font-black tracking-[0.16em] text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-rose-300 leading-tight mt-0.5"
                      style={{fontFamily: THEME.displayFont}}>
                      {hud.royalIntroTitle}
                    </div>
                    <div
                      className="h-[3px] w-44 sm:w-64 ml-auto mt-1.5 rounded-full"
                      style={{
                        backgroundColor: hud.royalIntroAccent,
                        boxShadow: `0 0 16px ${hud.royalIntroAccent}`,
                      }}
                    />
                    <div className="text-[10px] sm:text-xs font-black tracking-[0.2em] text-rose-200 mt-1.5 uppercase">
                      {hud.royalIntroSub}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* 0.7s GLOWING RED VILLAIN SIGNATURE MOVE WARNING TELEGRAPH (DODGE [SHIFT] OR PARRY [F]!) */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.villainSigWarnTimer > 0.01 && (
            <div className="absolute inset-0 pointer-events-none z-30 flex items-start justify-center pt-20 px-4">
              <div
                className="absolute inset-0 animate-pulse"
                style={{
                  boxShadow: 'inset 0 0 95px rgba(255, 30, 66, 0.78)',
                }}
              />
              <div
                className="relative -skew-x-12 px-5 sm:px-8 py-2 bg-rose-700/95 border-2 border-amber-300 shadow-[0_0_32px_rgba(255,30,66,0.95)] animate-pulse"
                style={{fontFamily: THEME.displayFont}}>
                <span className="block skew-x-12 text-xs sm:text-lg font-black tracking-widest text-white">
                  {hud.villainSigWarnText}
                </span>
              </div>
            </div>
          )}

        {/* 2.8s CINEMATIC VILLAIN SIGNATURE MOVE OVERLAY (10% Black Letterbox Bars + Crimson-Gold Title!) */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.villainSigActive && (
            <div className="absolute inset-0 pointer-events-none z-[35] overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[10vh] bg-black border-b-2 border-rose-500/80" />
              <div className="absolute bottom-0 inset-x-0 h-[10vh] bg-black border-t-2 border-rose-500/80 flex items-center justify-center">
                <span
                  className="text-xs sm:text-sm font-black tracking-[0.32em] text-rose-300 uppercase"
                  style={{fontFamily: THEME.displayFont}}>
                  VILLAIN SIGNATURE ASSAULT
                </span>
              </div>
              <div className="absolute top-[12vh] inset-x-0 flex justify-center px-4">
                <div
                  className="-skew-x-12 px-6 sm:px-10 py-1.5 sm:py-2 bg-gradient-to-r from-slate-950/95 via-rose-800/95 to-slate-950/95 border-2 border-amber-400 shadow-[0_0_36px_rgba(244,63,94,0.9)]"
                  style={{fontFamily: THEME.displayFont}}>
                  <div className="skew-x-12 text-center">
                    <div className="text-[10px] sm:text-xs font-black tracking-[0.26em] text-amber-300 uppercase">
                      {hud.villainSigSub}
                    </div>
                    <div className="text-lg sm:text-3xl font-black tracking-widest text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                      {hud.villainSigTitle}!
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* VILLAIN-SIDE CINEMATIC DEFEAT REWIND & SLOW-MO REPLAY OVERLAY */}
        {gameState.status === 'PLAYING' && hud.defeatReplayPhase !== 'none' && (
          <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
            {/* Step 1 (0.5s): Knockout Freeze-Frame + "DEFEATED" Title Pulse */}
            {hud.defeatReplayPhase === 'freeze' && (
              <div className="absolute inset-0 flex items-center justify-center bg-rose-950/35">
                <div
                  className="text-5xl sm:text-8xl font-black tracking-[0.22em] text-rose-500 animate-pulse"
                  style={{
                    fontFamily: THEME.displayFont,
                    textShadow:
                      '0 0 36px rgba(244,63,94,0.95), 4px 4px 0 #ffffff, -4px -4px 0 #ffffff',
                  }}>
                  DEFEATED
                </div>
              </div>
            )}

            {/* Step 2 (1.1s): Quick VHS-Style Rewind (3.5x reverse) + Scanlines + Chromatic Shift */}
            {hud.defeatReplayPhase === 'rewind' && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, rgba(0,0,0,0.22) 2px, rgba(0,0,0,0.22) 5px)',
                    boxShadow:
                      'inset 10px 0 32px rgba(34,211,238,0.65), inset -10px 0 32px rgba(244,63,94,0.65)',
                  }}
                />
                <div className="absolute top-6 left-6 px-4 py-1.5 rounded-lg bg-black/85 border-2 border-cyan-400 text-cyan-200 font-black text-xs sm:text-base tracking-widest animate-pulse">
                  &lt;&lt; REWINDING FINAL BLOW
                </div>
                <div className="absolute bottom-6 left-6 right-6 h-2 bg-black/70 rounded-full overflow-hidden border border-cyan-400/60">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-rose-400"
                    style={{width: `${Math.round((1 - hud.defeatReplayProgress) * 100)}%`}}
                  />
                </div>
              </>
            )}

            {/* Step 3 (3.2s at 0.35x Slow-Mo): Villain-Side Camera + Crimson-and-Gold Final Blow Banner! */}
            {hud.defeatReplayPhase === 'replay' && (
              <>
                <div className="absolute top-0 inset-x-0 h-11 sm:h-14 bg-black border-b-2 border-amber-400/80 flex items-center justify-between px-4 sm:px-6">
                  <span
                    className="text-xs sm:text-sm font-black tracking-[0.24em] text-amber-300 uppercase"
                    style={{fontFamily: THEME.displayFont}}>
                    ● VILLAIN CAM REPLAY · 0.35× SLOW-MO
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                    {Math.round(hud.defeatReplayProgress * 100)}%
                  </span>
                </div>
                <div className="absolute bottom-0 inset-x-0 h-12 sm:h-16 bg-gradient-to-r from-slate-950 via-rose-950/95 to-slate-950 border-t-2 border-amber-400/85 flex items-center justify-center px-3">
                  <button
                    type="button"
                    onClick={() => pulseAction('confirm')}
                    className="pointer-events-auto px-4 sm:px-6 py-1.5 rounded-full bg-rose-700/85 hover:bg-rose-600 border border-amber-300 text-[11px] sm:text-sm font-black tracking-widest text-amber-100 uppercase shadow-[0_0_24px_rgba(244,63,94,0.85)]"
                    style={{fontFamily: THEME.displayFont}}>
                    FINAL BLOW — {hud.defeatVillainName}: {hud.defeatMoveName} &nbsp;•&nbsp; [SPACE] SKIP
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* 70-110ms Dynamic High-Contrast B&W / Inverted Action Impact Frame + Radial Pulse! */}
        {gameState.status === 'PLAYING' && hud.impactFrameTimer > 0.004 && (
          <div
            className="absolute inset-0 pointer-events-none z-[34]"
            style={{
              backdropFilter: hud.impactFrameInverted
                ? 'invert(0.92) contrast(2.2)'
                : 'grayscale(1) contrast(2.5)',
              WebkitBackdropFilter: hud.impactFrameInverted
                ? 'invert(0.92) contrast(2.2)'
                : 'grayscale(1) contrast(2.5)',
              background:
                'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.22) 0%, transparent 58%, rgba(0,0,0,0.45) 100%)',
            }}
          />
        )}

        {/* 90ms Impact Chromatic Flash */}
        {gameState.status === 'PLAYING' && hud.chromaticFlash > 0.005 && (
          <div
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              opacity: Math.min(1, hud.chromaticFlash * 11),
              boxShadow:
                'inset 8px 0 28px rgba(34,211,238,0.65), inset -8px 0 28px rgba(244,63,94,0.65)',
              background:
                'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.28) 0%, transparent 62%)',
            }}
          />
        )}

        {/* 0.9s Cinematic Q Ultimate Letterbox, Vignette, Speedlines & Angled Cut-In Banner */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.cinematicTimer > 0.01 && (
            <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, transparent 38%, rgba(0,0,0,0.72) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  opacity: 0.65,
                  background:
                    'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.5) 0deg 1.1deg, transparent 1.1deg 7.5deg)',
                  WebkitMaskImage:
                    'radial-gradient(circle at 50% 50%, transparent 42%, black 85%)',
                  maskImage:
                    'radial-gradient(circle at 50% 50%, transparent 42%, black 85%)',
                }}
              />
              <div className="absolute top-0 inset-x-0 h-10 sm:h-14 bg-black border-b border-amber-400/60" />
              <div className="absolute bottom-0 inset-x-0 h-10 sm:h-14 bg-black border-t border-amber-400/60" />
              {hud.cinematicBannerText && (
                <div className="absolute top-12 sm:top-16 inset-x-0 flex justify-center px-4">
                  <div
                    className="-skew-x-12 px-6 sm:px-10 py-1.5 sm:py-2 bg-gradient-to-r from-amber-500 via-rose-600 to-fuchsia-600 border-2 border-white shadow-[0_0_32px_rgba(251,191,36,0.9)]"
                    style={{fontFamily: THEME.displayFont}}>
                    <span className="block skew-x-12 text-lg sm:text-3xl font-black tracking-widest text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                      {hud.cinematicBannerText}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* 2.8s DRAMATIC KO FINISHER LETTERBOX, SPEEDLINES & HERO FINISHER TITLE */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.dramaticKoTimer > 0.01 && (
            <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, transparent 42%, rgba(0,0,0,0.68) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  opacity: 0.55,
                  background:
                    'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.45) 0deg 1.1deg, transparent 1.1deg 8deg)',
                  WebkitMaskImage:
                    'radial-gradient(circle at 50% 50%, transparent 46%, black 88%)',
                  maskImage:
                    'radial-gradient(circle at 50% 50%, transparent 46%, black 88%)',
                }}
              />
              <div className="absolute top-0 inset-x-0 h-11 sm:h-16 bg-black border-b-2 border-amber-400/80" />
              <div className="absolute bottom-0 inset-x-0 h-11 sm:h-16 bg-black border-t-2 border-amber-400/80 flex items-center justify-center">
                <span
                  className="text-xs sm:text-sm font-black tracking-[0.35em] text-amber-300/90 uppercase"
                  style={{fontFamily: THEME.displayFont}}>
                  DRAMATIC FINISH
                </span>
              </div>
              {hud.dramaticKoTitle && (
                <div className="absolute top-14 sm:top-20 inset-x-0 flex justify-center px-4">
                  <div
                    className="-skew-x-12 px-6 sm:px-10 py-1.5 sm:py-2 bg-gradient-to-r from-rose-600 via-amber-500 to-fuchsia-600 border-2 border-white shadow-[0_0_36px_rgba(244,63,94,0.9)]"
                    style={{fontFamily: THEME.displayFont}}>
                    <span className="block skew-x-12 text-lg sm:text-3xl font-black tracking-widest text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                      {hud.dramaticKoTitle}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* 220ms Stark B&W High-Contrast Impact Frame + Huge Red Comic "K.O.!" */}
        {gameState.status === 'PLAYING' &&
          (hud.koGraphicTimer > 0.005 || hud.dramaticKoBwFlash > 0.005) && (
            <div
              className="absolute inset-0 pointer-events-none z-[35] flex items-center justify-center"
              style={{
                backdropFilter: 'grayscale(1) contrast(2.8)',
                WebkitBackdropFilter: 'grayscale(1) contrast(2.8)',
                backgroundColor: 'rgba(0,0,0,0.2)',
              }}>
              <div
                className="text-7xl sm:text-9xl font-black tracking-tighter text-red-600 -rotate-6 select-none"
                style={{
                  fontFamily: THEME.displayFont,
                  textShadow:
                    '0 0 32px rgba(220,38,38,0.98), 5px 5px 0 #ffffff, -5px -5px 0 #ffffff, 5px -5px 0 #ffffff, -5px 5px 0 #ffffff',
                }}>
                K.O.!
              </div>
            </div>
          )}

        {/* Deep Emerald Screen Tint (Kensai Nine-Blade Phantom Finisher!) */}
        {gameState.status === 'PLAYING' && hud.dramaticKoEmeraldTint > 0.01 && (
          <div
            className="absolute inset-0 pointer-events-none z-[28]"
            style={{
              backgroundColor: `rgba(4, 120, 87, ${Math.min(0.45, hud.dramaticKoEmeraldTint * 0.45)})`,
              boxShadow: 'inset 0 0 90px rgba(16, 185, 129, 0.72)',
            }}
          />
        )}

        {/* 120ms Stark White Impact Flash (Vector Giant Sky Fist / Kensai Nine-Blade Burst!) */}
        {gameState.status === 'PLAYING' && hud.dramaticKoWhiteFlash > 0.005 && (
          <div
            className="absolute inset-0 pointer-events-none z-[36] bg-white"
            style={{
              opacity: Math.min(1, hud.dramaticKoWhiteFlash * 10),
            }}
          />
        )}

        {/* PULSING BOTTOM-CENTER MULTI-FINISHER BANNER (< 15% Boss HP): [X] RANDOM OR [1/2/3] CHOOSE FINISHER! */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          hud.dramaticFinishReady &&
          hud.dramaticKoTimer <= 0 &&
          hud.defeatReplayPhase === 'none' && (
            <div
              className={`absolute inset-x-0 flex flex-col items-center gap-1.5 px-3 z-[25] pointer-events-none ${
                showTouchControls ? 'bottom-52' : 'bottom-24'
              }`}>
              <button
                type="button"
                onClick={() => handleTriggerDramaticFinish()}
                className="pointer-events-auto -skew-x-12 px-4 sm:px-7 py-1.5 bg-gradient-to-r from-amber-500 via-rose-600 to-fuchsia-600 border-2 border-white shadow-[0_0_32px_rgba(244,63,94,0.95)] animate-pulse active:scale-95 transition-transform"
                style={{fontFamily: THEME.displayFont}}>
                <span className="block skew-x-12 text-[11px] sm:text-base font-black tracking-widest text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                  PRESS [X] — RANDOM FINISHER &nbsp;|&nbsp; [1/2/3] CHOOSE FINISHER
                </span>
              </button>
              <div className="flex flex-wrap justify-center gap-1.5 pointer-events-auto">
                {HERO_FINISHERS[selectedHero].map((fName, fi) => (
                  <button
                    key={`fin-opt-${fi}`}
                    type="button"
                    onClick={() =>
                      handleTriggerDramaticFinish((fi + 1) as 1 | 2 | 3)
                    }
                    className="px-2.5 py-0.5 rounded-lg bg-slate-950/92 hover:bg-slate-800 border border-amber-400/80 text-[10px] font-black text-amber-200 shadow-lg">
                    [{fi + 1}] {fName}
                  </button>
                ))}
              </div>
            </div>
          )}

        {/* Photo / Showcase Mode Subtle Restore Pill */}
        {gameState.status === 'PLAYING' && photoMode && (
          <button
            type="button"
            onClick={() => setPhotoMode(false)}
            className="absolute top-2 right-2 z-30 px-2.5 py-1 rounded-full bg-slate-950/60 hover:bg-slate-900 border border-white/25 text-[11px] font-bold text-slate-200">
            Exit Photo Mode (T)
          </button>
        )}

        {/* ACTION POWER CLASH TUG-OF-WAR BAR (Top-Center!) */}
        {gameState.status === 'PLAYING' && !isOverlayVisible && hud.clashActive && (
          <div className="absolute top-4 inset-x-0 flex flex-col items-center z-30 px-4 pointer-events-none">
            <div className="w-full max-w-lg bg-slate-950/92 border-2 border-amber-400 rounded-2xl p-3 shadow-[0_0_32px_rgba(251,191,36,0.6)] text-center">
              <div
                className="text-lg sm:text-2xl font-black text-amber-300 animate-pulse tracking-wider"
                style={{fontFamily: THEME.displayFont}}>
                POWER CLASH! SPAM SPACE / LMB!
              </div>
              <div className="relative w-full h-5 bg-rose-950 rounded-full overflow-hidden border-2 border-white/70 mt-2">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300 transition-all duration-75"
                  style={{width: `${hud.clashProgress}%`}}
                />
                <div className="absolute inset-y-0 left-1/2 w-1 bg-white -ml-0.5" />
              </div>
              <div className="flex justify-between text-[11px] font-black mt-1">
                <span className="text-cyan-300">HERO ({hud.clashProgress}%)</span>
                <span className="text-amber-200">{hud.clashTimer}s</span>
                <span className="text-rose-400">BOSS</span>
              </div>
            </div>
          </div>
        )}

        {/* PERFECT PARRY! & PHASE 2 ENRAGE CENTER POPUPS */}
        {gameState.status === 'PLAYING' && !isOverlayVisible && !photoMode && (
          <div className="absolute inset-x-0 top-1/3 flex flex-col items-center gap-2 pointer-events-none z-20">
            {hud.parryPopupTimer > 0 && (
              <div
                className="px-5 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xl sm:text-3xl tracking-wider shadow-[0_0_30px_rgba(251,191,36,0.9)] border-2 border-white"
                style={{fontFamily: THEME.displayFont}}>
                PERFECT PARRY! +35% ULT
              </div>
            )}
            {hud.bossPhase2BannerTimer > 0 && (
              <div
                className="px-5 py-1.5 rounded-xl bg-rose-600/95 text-white font-black text-lg sm:text-2xl tracking-wider shadow-[0_0_28px_rgba(244,63,94,0.85)] border-2 border-amber-300"
                style={{fontFamily: THEME.displayFont}}>
                PHASE 2 ENRAGE!
              </div>
            )}
          </div>
        )}

        {/* LEFT-SIDE STYLIZED ANIME MOVE CALLOUT BANNER (1.2s on E / RMB / Q!) */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !photoMode &&
          hud.attackCalloutTimer > 0.02 &&
          hud.attackCalloutText && (
            <div
              data-testid="attack-callout-banner"
              className="absolute left-3 sm:left-6 top-24 sm:top-28 pointer-events-none z-[25]">
              <div
                className="relative overflow-hidden -skew-x-12 px-5 sm:px-7 py-2 sm:py-2.5 bg-slate-950/95 border-l-[5px] border-y-2 border-r border-white/85"
                style={{
                  borderLeftColor: hud.attackCalloutColor,
                  boxShadow: `0 0 34px ${hud.attackCalloutColor}88, inset 0 0 18px ${hud.attackCalloutColor}33`,
                  opacity: Math.min(1, hud.attackCalloutTimer * 2.8),
                  transform: `skewX(-12deg) translateX(${Math.max(0, (hud.attackCalloutTimer - 1.02) * -180)}px)`,
                }}>
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(105deg, transparent 15%, ${hud.attackCalloutColor}77 50%, #ffffff99 56%, transparent 82%)`,
                    transform: `translateX(${(1 - hud.attackCalloutTimer / 1.2) * 160 - 45}%)`,
                  }}
                />
                <div className="relative skew-x-12">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block w-2 h-2 rounded-xs"
                      style={{backgroundColor: hud.attackCalloutColor}}
                    />
                    <span className="text-[10px] sm:text-[11px] font-black tracking-[0.26em] text-slate-200 uppercase leading-none">
                      {hud.attackCalloutSub}
                    </span>
                  </div>
                  <div
                    className="text-lg sm:text-2xl font-black tracking-wider text-white leading-tight mt-1"
                    style={{
                      fontFamily: THEME.displayFont,
                      color: '#ffffff',
                      textShadow: `0 0 14px ${hud.attackCalloutColor}, 0 2px 6px rgba(0,0,0,0.95)`,
                    }}>
                    {hud.attackCalloutText}
                  </div>
                  <div
                    className="h-[3px] w-full mt-1 rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${hud.attackCalloutColor}, #ffffff 65%, transparent)`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

        {/* TOP-CENTER: MULTI-VILLAIN SQUAD HP TRACKER */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !photoMode &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          !hud.villainSigActive &&
          hud.defeatReplayPhase === 'none' &&
          !hud.clashActive &&
          hud.dramaticKoTimer <= 0 &&
          hud.tagUltTimer <= 0 &&
          hud.bossActive && (
          <div className="absolute top-2 inset-x-0 flex flex-col items-center gap-1.5 pointer-events-none z-10 px-3">
            <div className="w-full max-w-3xl flex flex-wrap justify-center gap-1.5">
              {hud.villains.map((v) => {
                const vPct = Math.max(
                  0,
                  Math.min(100, (v.hp / Math.max(1, v.maxHp)) * 100),
                );
                return (
                  <div
                    key={`vhud-${v.id}`}
                    className={`flex-1 min-w-[140px] max-w-[235px] bg-slate-950/90 border-2 rounded-xl px-2.5 py-1 shadow-xl transition-opacity ${
                      !v.alive ? 'opacity-40 grayscale' : ''
                    }`}
                    style={{
                      borderColor: v.superArmor ? '#fbbf24' : v.accentColor,
                    }}>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-black leading-none mb-1">
                      <span
                        className="truncate"
                        style={{color: v.accentColor}}>
                        {v.name}
                      </span>
                      <span className="text-[9px] text-slate-300 shrink-0">
                        {v.superArmor ? 'ARMOR!' : v.alive ? `LVL ${v.level}` : 'K.O.'}
                      </span>
                    </div>
                    <div className="relative w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-700">
                      <div
                        className="h-full transition-all duration-100"
                        style={{
                          width: `${vPct}%`,
                          background: v.superArmor
                            ? 'linear-gradient(90deg, #f59e0b, #fde047)'
                            : `linear-gradient(90deg, ${v.accentColor}, #fb7185)`,
                        }}
                      />
                      <div className="absolute inset-0 flex pointer-events-none">
                        {[0, 1, 2, 3, 4].map((seg) => (
                          <div
                            key={seg}
                            className="flex-1 border-r border-slate-950/70 last:border-r-0"
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-between text-[9px] text-slate-400 font-bold mt-0.5">
                      <span className="truncate">{v.title}</span>
                      <span className="tabular-nums text-rose-200">
                        {v.alive ? `${v.hp}/${v.maxHp}` : '0'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {hud.bannerText && (
              <div className="bg-slate-950/90 border border-amber-400 text-amber-300 px-3 py-0.5 rounded-full text-xs font-black tracking-wide">
                {hud.bannerText}
              </div>
            )}

            {!showTouchControls && !hud.pointerLocked && !hud.bannerText && hud.bossEntranceTimer <= 0 && (
              <div className="bg-slate-950/65 text-slate-200 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                Click arena to lock mouse-look · Drag also orbits · [C] Dynamic Cam · ESC Menu
              </div>
            )}
          </div>
        )}

        {/* DRAMATIC 2.5-SECOND MULTI-VILLAIN "WAVE X — SQUAD INCOMING!" BANNER */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          hud.bossEntranceTimer > 0 && (
            <div className="absolute inset-x-0 top-1/4 flex justify-center pointer-events-none z-20 px-4">
              <div className="flex items-center gap-3 bg-slate-950/94 border-y-4 border-amber-400 px-5 py-3 rounded-2xl shadow-[0_0_40px_rgba(217,70,239,0.55)] max-w-xl w-full">
                {bossPortraitUrl && (
                  <img
                    src={bossPortraitUrl}
                    alt={hud.bossName}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-amber-300 shrink-0 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black tracking-[0.2em] text-amber-300 uppercase">
                    WAVE {waveNumber} · SCALED LVL {waveNumber} SQUAD
                  </div>
                  <div
                    className="text-lg sm:text-2xl font-black text-white leading-tight"
                    style={{fontFamily: THEME.displayFont}}>
                    {hud.waveSquadBanner || `WAVE ${waveNumber} — SQUAD INCOMING!`}
                  </div>
                  <div className="text-xs text-fuchsia-200 mt-0.5">
                    Gold aura = Super-Armor windup (dodge, parry, or break with E/RMB/Q!).
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Center Reticle + Super-Leap Charge / Flight Status */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          hud.defeatReplayPhase === 'none' &&
          hud.dramaticKoTimer <= 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10">
            <div
              className="w-3 h-3 rounded-full border-2 shadow-[0_0_6px_rgba(0,0,0,0.9)]"
              style={{borderColor: activeHero.accentColor}}
            />
            {hud.leapCharge > 0.05 && (
              <div className="mt-6 w-28 h-2 bg-slate-900/90 border border-amber-400 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-white"
                  style={{width: `${Math.round(hud.leapCharge * 100)}%`}}
                />
              </div>
            )}
            {(hud.isFlying || hud.isGrappling) && (
              <div className="mt-4 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-black tracking-wider text-cyan-200 border border-cyan-400/50">
                {hud.isFlying ? '3D FLIGHT ACTIVE' : 'COIL GRAPPLE ZIP'}
              </div>
            )}
            {hud.isPowerCharging && (
              <div className="mt-4 px-2.5 py-0.5 rounded-full bg-amber-500/90 text-slate-950 text-[10px] font-black tracking-widest border border-white shadow-[0_0_16px_rgba(251,191,36,0.9)] animate-pulse">
                CHARGING POWER...
              </div>
            )}
          </div>
        )}

        {/* BOTTOM-LEFT (Desktop) / TOP-LEFT (Touch safe): Player HP, Ultimate + Gold Awakening + Partner Health Bar */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !photoMode &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          !hud.villainSigActive &&
          hud.defeatReplayPhase === 'none' &&
          hud.dramaticKoTimer <= 0 &&
          hud.tagUltTimer <= 0 && (
          <div
            className={`absolute pointer-events-none z-10 flex flex-col gap-1.5 ${
              showTouchControls
                ? 'top-16 left-2 w-44'
                : 'bottom-4 left-4 w-60 sm:w-68'
            }`}>
            <div className="bg-slate-950/88 border border-slate-700/90 rounded-xl p-2 shadow-xl space-y-1.5">
              {/* Player Health */}
              <div>
                <div className="flex justify-between text-[10px] font-black mb-0.5">
                  <span className="text-emerald-300">HERO HP</span>
                  <span className="text-white tabular-nums">
                    {hud.hp} / {hud.maxHp}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-100"
                    style={{width: `${hpPct}%`}}
                  />
                </div>
              </div>
              {/* Ultimate & Glowing Gold Awakening Gauges Side by Side */}
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <div className="flex justify-between text-[9px] font-black mb-0.5">
                    <span className="text-cyan-300 flex items-center gap-0.5">
                      <Zap size={9} /> ULT
                    </span>
                    <span className="text-cyan-100 tabular-nums">
                      {ultReady ? 'Q!' : `${hud.energy}%`}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${
                        ultReady
                          ? 'bg-gradient-to-r from-cyan-300 to-white animate-pulse'
                          : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                      }`}
                      style={{width: `${hud.energy}%`}}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[9px] font-black mb-0.5">
                    <span className="text-amber-300">AWAKEN</span>
                    <span className="text-amber-100 tabular-nums">
                      {hud.awakeningActive
                        ? `${Math.ceil(hud.awakeningRemaining)}s`
                        : awakeReady
                          ? 'R!'
                          : `${hud.awakeningGauge}%`}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-amber-500/40">
                    <div
                      className={`h-full transition-all duration-100 ${
                        hud.awakeningActive || awakeReady
                          ? 'bg-gradient-to-r from-amber-400 via-yellow-200 to-white animate-pulse'
                          : 'bg-gradient-to-r from-orange-500 to-amber-300'
                      }`}
                      style={{width: `${hud.awakeningGauge}%`}}
                    />
                  </div>
                </div>
              </div>
              {/* Wave Upgrade Badges */}
              {(upgrades.damageStacks > 0 ||
                upgrades.mobilityStacks > 0 ||
                upgrades.cooldownStacks > 0) && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {upgrades.damageStacks > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/70 text-[10px] font-black text-rose-200">
                      DMG +{upgrades.damageStacks * 25}%
                    </span>
                  )}
                  {upgrades.mobilityStacks > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/70 text-[10px] font-black text-cyan-200">
                      SPD +{upgrades.mobilityStacks * 20}%
                    </span>
                  )}
                  {upgrades.cooldownStacks > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/70 text-[10px] font-black text-emerald-200">
                      CDR ×{upgrades.cooldownStacks}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Compact Partner Ally AI Health Bar below Player HUD */}
            <div className="bg-slate-950/88 border border-cyan-500/55 rounded-xl px-2 py-1.5 shadow-xl flex items-center gap-2 pointer-events-auto">
              {heroPortraits[partnerHero] && (
                <img
                  src={heroPortraits[partnerHero]}
                  alt={partnerHeroDef.name}
                  className="w-8 h-8 rounded-lg border border-cyan-400/70 shrink-0 object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[9px] font-black leading-none mb-1">
                  <span
                    className="truncate"
                    style={{color: partnerHeroDef.accentColor}}>
                    {partnerHeroDef.name}
                  </span>
                  <span className="text-cyan-200 shrink-0 tabular-nums">
                    {hud.partnerDowned
                      ? `DOWN ${Math.ceil(hud.partnerReviveTimer)}s`
                      : hud.allyMode === 'summon' && !hud.partnerActive
                        ? hud.partnerSummonCd > 0
                          ? `CD ${Math.ceil(hud.partnerSummonCd)}s`
                          : 'PRESS [G]'
                        : hud.allyMode === 'summon'
                          ? `${Math.ceil(hud.partnerSummonRemaining)}s`
                          : `${hud.partnerHp}/${hud.partnerMaxHp}`}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.partnerDowned
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                    }`}
                    style={{
                      width: `${
                        hud.partnerDowned
                          ? Math.max(8, (1 - hud.partnerReviveTimer / 10) * 100)
                          : partnerHpPct
                      }%`,
                    }}
                  />
                </div>
                <div className="flex items-center gap-1 mt-1">
                  <button
                    type="button"
                    onClick={() => pulseAction('hotSwap')}
                    disabled={hud.partnerDowned || hud.hotSwapCd > 0}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-amber-400/60 text-[9px] font-black text-amber-200 disabled:opacity-40">
                    {hud.hotSwapCd > 0
                      ? `SWAP ${hud.hotSwapCd.toFixed(1)}s`
                      : '[B] SWITCH HERO'}
                  </button>
                  {ultReady && !hud.partnerDowned && (
                    <button
                      type="button"
                      onClick={() => pulseAction('tagUltimate')}
                      className="px-1.5 py-0.5 rounded bg-gradient-to-r from-fuchsia-500 to-amber-400 text-slate-950 text-[9px] font-black animate-pulse">
                      [H] TAG ULT!
                    </button>
                  )}
                  {hud.allyMode === 'summon' &&
                    !hud.partnerActive &&
                    hud.partnerSummonCd <= 0 && (
                      <button
                        type="button"
                        onClick={() => pulseAction('summonPartner')}
                        className="px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950 text-[9px] font-black">
                        [G] CALL
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM-CENTER (Desktop): Ability Slots (hidden in Photo Mode) */}
        {gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !photoMode &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          !hud.villainSigActive &&
          hud.defeatReplayPhase === 'none' &&
          hud.dramaticKoTimer <= 0 &&
          hud.tagUltTimer <= 0 &&
          !showTouchControls && (
            <div className="absolute bottom-3 inset-x-0 flex flex-col items-center gap-1 pointer-events-none z-10 px-4">
              <div className="flex items-center gap-2 bg-slate-950/88 border border-slate-700/80 rounded-xl px-2.5 py-1.5 shadow-xl">
                {[
                  {
                    key: 'LMB',
                    name: activeHero.primary.name,
                    cd: hud.cdPrimary,
                    badge: '',
                    hl: false,
                  },
                  {
                    key: 'E',
                    name: activeHero.skill.name,
                    cd: hud.cdSkill,
                    badge: '',
                    hl: false,
                  },
                  {
                    key: 'Q',
                    name: activeHero.ultimate.name,
                    cd: 0,
                    badge: ultReady ? 'READY!' : `${hud.energy}%`,
                    hl: ultReady,
                  },
                  {
                    key: 'Shift',
                    name: 'Dash-Dodge',
                    cd: hud.cdDash,
                    badge: '',
                    hl: false,
                  },
                  ...(selectedHero === 'titan' || selectedHero === 'kaze'
                    ? [
                        {
                          key: 'G',
                          name: 'Aura Flex',
                          cd: hud.cdSpecial,
                          badge: '',
                          hl: false,
                        },
                      ]
                    : selectedHero === 'solaris' ||
                        selectedHero === 'vector' ||
                        selectedHero === 'aether' ||
                        selectedHero === 'kensai'
                      ? [
                          {
                            key: 'RMB',
                            name: activeHero.special.name,
                            cd: hud.cdSpecial,
                            badge: '',
                            hl: false,
                          },
                          {
                            key: 'G',
                            name: 'Aura Flex',
                            cd: 0,
                            badge: '',
                            hl: false,
                          },
                        ]
                      : []),
                ].map((ab) => {
                  const isFlashing =
                    hud.lastCastKey === ab.key && hud.lastCastTimer > 0.01;
                  return (
                    <div
                      key={ab.key}
                      className={`relative overflow-hidden flex flex-col items-center justify-center min-w-[78px] px-2 py-1 rounded-lg border text-center transition-all duration-100 ${
                        isFlashing
                          ? 'scale-110 bg-gradient-to-b from-white/90 via-amber-300/85 to-amber-500/75 border-white shadow-[0_0_24px_rgba(255,255,255,0.95)]'
                          : ab.hl
                            ? 'bg-amber-500/30 border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.75)] ring-1 ring-amber-200/70 animate-pulse'
                            : ab.cd <= 0
                              ? 'bg-slate-900 border-slate-600'
                              : 'bg-slate-900/60 border-slate-800 opacity-75'
                      }`}>
                      {ab.hl && !isFlashing && (
                        <div
                          className="absolute inset-0 pointer-events-none opacity-45"
                          style={{
                            background:
                              'linear-gradient(110deg, transparent 25%, rgba(254,240,138,0.85) 50%, transparent 75%)',
                          }}
                        />
                      )}
                      <span
                        className={`relative text-[10px] font-black leading-none ${
                          isFlashing ? 'text-slate-950' : 'text-amber-300'
                        }`}>
                        {ab.key}
                      </span>
                      <span
                        className={`relative text-[10px] font-bold leading-tight mt-0.5 truncate max-w-[92px] ${
                          isFlashing ? 'text-slate-950' : 'text-slate-100'
                        }`}>
                        {ab.name}
                      </span>
                      {ab.cd > 0 && (
                        <span
                          className={`relative text-[10px] font-black tabular-nums ${
                            isFlashing ? 'text-rose-900' : 'text-rose-400'
                          }`}>
                          {ab.cd.toFixed(1)}s
                        </span>
                      )}
                      {ab.badge && (
                        <span
                          className={`relative text-[10px] font-black tabular-nums ${
                            isFlashing
                              ? 'text-slate-950'
                              : ab.hl
                                ? 'text-amber-200'
                                : 'text-cyan-300'
                          }`}>
                          {ab.badge}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="bg-slate-950/70 px-3 py-0.5 rounded-full text-[10px] text-slate-300 font-semibold">
                B / TAB Switch Hero · H Tag-Team Ult (100%) · P Weather ({weatherMode.toUpperCase()}) · F Block · Hold V Charge · X Finish · R Awaken · T Tools
              </div>
            </div>
          )}

        {/* SANDBOX / TRAINING TOOLS SLIDE-OUT PANEL (Toggle with Key T) */}
        {gameState.status === 'PLAYING' && isSandboxOpen && (
          <div className="absolute top-3 right-3 z-40 w-64 max-h-[calc(100%-24px)] overflow-y-auto bg-slate-950/94 border-2 border-cyan-400/80 rounded-2xl p-3 shadow-2xl space-y-2.5 pointer-events-auto">
            <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
              <span
                className="text-xs font-black tracking-wider text-cyan-300"
                style={{fontFamily: THEME.displayFont}}>
                SANDBOX TOOLS (T)
              </span>
              <button
                type="button"
                onClick={() => setIsSandboxOpen(false)}
                className="text-xs font-black text-slate-400 hover:text-white px-1.5">
                ✕
              </button>
            </div>

            {/* Collapse Nearest Skyscraper (Demo / Destruction Sandbox) */}
            <button
              type="button"
              onClick={() => {
                setCollapseNearestSignal((n) => n + 1);
                setIsSandboxOpen(false);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/80 text-rose-100 text-xs font-black">
              Collapse Nearest Skyscraper
            </button>

            {/* Reset City Destruction */}
            <button
              type="button"
              onClick={() => setResetCitySignal((n) => n + 1)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/70 text-amber-200 text-xs font-black">
              Reset City Destruction
            </button>

            {/* Jump to Wave 1 - 10 */}
            <div>
              <div className="text-[10px] font-black text-slate-400 mb-1 uppercase">
                Jump to Squad Wave (1–{TOTAL_CAMPAIGN_WAVES})
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => handleJumpWave(w)}
                    className={`py-1 rounded-md text-xs font-black border ${
                      waveNumber === w
                        ? 'bg-fuchsia-500 text-white border-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                    }`}>
                    W{w}
                  </button>
                ))}
              </div>
            </div>

            {/* Switch Main Hero Anytime */}
            <div>
              <div className="text-[10px] font-black text-slate-400 mb-1 uppercase">
                Main Hero (Slot 1)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {HERO_LIST.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectMainHero(h.id)}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-black border truncate ${
                      selectedHero === h.id
                        ? 'bg-amber-400 text-slate-950 border-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                    }`}>
                    {h.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Switch Partner Hero & Ally Mode */}
            <div>
              <div className="text-[10px] font-black text-cyan-300 mb-1 uppercase">
                Partner Hero (Ally AI)
              </div>
              <div className="grid grid-cols-2 gap-1 mb-1.5">
                {HERO_LIST.map((h) => (
                  <button
                    key={`p-${h.id}`}
                    type="button"
                    onClick={() => handleSelectPartnerHero(h.id)}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-black border truncate ${
                      partnerHero === h.id
                        ? 'bg-cyan-400 text-slate-950 border-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                    }`}>
                    {h.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAllyMode((m) => (m === 'always' ? 'summon' : 'always'));
                }}
                className="w-full py-1 px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-cyan-500/60 text-[10px] font-black text-cyan-200">
                ALLY MODE: {allyMode === 'always' ? 'ALWAYS ACTIVE' : 'SUMMON WITH [G]'}
              </button>
            </div>

            {/* Day / Sunset / Neon Night Lighting Toggle */}
            <div>
              <div className="text-[10px] font-black text-slate-400 mb-1 uppercase">
                City Lighting
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['day', 'sunset', 'night'] as LightingPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setLightingPreset(preset);
                    }}
                    className={`py-1 rounded-md text-[11px] font-black capitalize border ${
                      lightingPreset === preset
                        ? 'bg-cyan-400 text-slate-950 border-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                    }`}>
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Trigger 3D Victory Pose Sequence Preview / Instant Boss KO */}
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsSandboxOpen(false);
                setVictoryPoseSignal((n) => n + 1);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg border border-amber-400/80 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-xs font-black tracking-wide">
              Trigger 3D Victory Pose (KO Boss)
            </button>

            {/* Photo / Showcase Mode */}
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setPhotoMode((p) => !p);
                setIsSandboxOpen(false);
              }}
              className={`w-full py-1.5 px-2.5 rounded-lg border text-xs font-black ${
                photoMode
                  ? 'bg-emerald-500 text-slate-950 border-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-emerald-200 border-emerald-500/60'
              }`}>
              {photoMode ? 'Exit Photo Mode' : 'Photo / Showcase Mode'}
            </button>
          </div>
        )}

        {/* Two-Thumb Touch Controls Overlay (Sibling outside <Game />, gated strictly on useTouchMode) */}
        {showTouchControls &&
          gameState.status === 'PLAYING' &&
          !isOverlayVisible &&
          !hud.introActive &&
          !hud.royalIntroActive &&
          hud.defeatReplayPhase === 'none' &&
          hud.dramaticKoTimer <= 0 && (
            <div className="absolute inset-0 z-30 pointer-events-none">
              <LookDragZone
                touch={touchRef}
                className="absolute right-0 top-0 bottom-0 w-1/2"
              />
              <FloatingStick
                touch={touchRef}
                radius={getConfig('stickRadiusPx')}
                axis="xy"
                className="left-8 w-[calc(50%-40px)] max-w-[220px] h-[45%] max-h-[200px] min-h-[120px]"
                style={{
                  bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
                }}
              />
              <div
                className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
                style={{
                  bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
                }}>
                <TapButton
                  touch={touchRef}
                  name="pwr"
                  className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[48px] min-h-[48px] rounded-full border-2 font-black text-xs flex items-center justify-center shrink-0 shadow-lg ${
                    ultReady
                      ? 'border-amber-200 bg-amber-500/90 text-slate-950'
                      : 'border-cyan-200 bg-cyan-700/80 text-white'
                  }`}>
                  {ultReady ? 'ULT!' : 'SKILL'}
                </TapButton>
                <TapButton
                  touch={touchRef}
                  name="atk"
                  className="w-14 h-14 sm:w-16 sm:h-16 min-w-[48px] min-h-[48px] rounded-full border-2 border-rose-200 bg-rose-600/85 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-lg">
                  ATK
                </TapButton>
                <HoldButton
                  touch={touchRef}
                  name="jump"
                  className="w-16 h-16 sm:w-20 sm:h-20 min-w-[48px] min-h-[48px] rounded-full border-2 border-amber-200 bg-indigo-700/85 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-lg">
                  {selectedHero === 'titan'
                    ? 'LEAP'
                    : selectedHero === 'solaris'
                      ? 'FLY'
                      : 'JUMP'}
                </HoldButton>
              </div>
            </div>
          )}
      </div>

      {/* AAA LIVE 3D FIGHTING-GAME CHARACTER SELECT OVERLAY + 2.2s "VS" FACE-OFF SPLASH */}
      {gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen && (
        <CharacterSelectOverlay
          selectedHero={selectedHero}
          partnerHero={partnerHero}
          allyMode={allyMode}
          onChangeMainHero={handleSelectMainHero}
          onChangePartnerHero={handleSelectPartnerHero}
          onToggleAllyMode={() =>
            setAllyMode((m) => (m === 'always' ? 'summon' : 'always'))
          }
          onEnterBattle={initGame}
          onOpenHowToPlay={() => setIsHowToPlayOpen(true)}
          sfxMuted={sfxMuted}
          onToggleMute={() => setSfxMuted(gameAudio.toggleMute())}
          heroPortraits={heroPortraits}
          customPortraits={customPortraits}
          onUploadPortraits={handleUploadPortraits}
          stageControlRef={selectStageControlRef}
          onStageShowP2Change={setSelectShowP2}
        />
      )}

      {/* BETWEEN-WAVE 3 UPGRADE CARDS MODAL */}
      {gameState.status === 'PLAYING' && waveModal === 'upgrade' && (
        <MenuOverlay tone="victory" zIndex={45}>
          <div className="w-full max-w-xl max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950/96 border-2 border-emerald-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 shadow-2xl text-center">
            <div>
              <div className="text-xs font-black tracking-[0.2em] text-emerald-300 uppercase">
                Wave {waveNumber} Cleared · +40% HP Restored!
              </div>
              <h2
                className="text-2xl sm:text-3xl font-black text-amber-300 mt-0.5"
                style={{fontFamily: THEME.displayFont}}>
                CHOOSE YOUR UPGRADE
              </h2>
            </div>

            <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {WAVE_UPGRADES.map((up) => (
                <button
                  key={up.id}
                  type="button"
                  onClick={() => handleSelectWaveUpgrade(up.id)}
                  className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 hover:border-amber-400 transition-all text-left flex flex-col justify-between gap-2 min-h-[110px]">
                  <div>
                    <span
                      className="inline-block px-2 py-0.5 rounded text-[10px] font-black text-slate-950"
                      style={{backgroundColor: up.accent}}>
                      {up.badge}
                    </span>
                    <div className="text-sm font-black text-white mt-1.5">
                      {up.title}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                      {up.subtitle}
                    </p>
                  </div>
                  <div className="text-[11px] font-black text-amber-300 uppercase">
                    Select &amp; Start Wave {waveNumber + 1} →
                  </div>
                </button>
              ))}
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* EMERGENCY BACKUP FIGHTER MODAL (<30% HP from Wave 3 onward — 0.1x Slow-Mo!) */}
      {gameState.status === 'PLAYING' && isEmergencyBackupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-rose-950/45">
          <div
            className="absolute inset-0 pointer-events-none animate-pulse"
            style={{
              boxShadow: 'inset 0 0 110px rgba(225, 29, 72, 0.85)',
            }}
          />
          <div className="relative w-full max-w-2xl max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950/96 border-2 border-rose-500 rounded-2xl p-4 sm:p-5 gap-3 shadow-[0_0_50px_rgba(225,29,72,0.75)]">
            <div className="text-center">
              <div className="inline-block px-3 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-black tracking-[0.2em] uppercase animate-pulse">
                CRITICAL HP (&lt;30%) · TIME SLOWED TO 0.1×
              </div>
              <h2
                className="text-xl sm:text-3xl font-black text-amber-300 mt-1"
                style={{fontFamily: THEME.displayFont}}>
                CRITICAL HP! CHOOSE A BACKUP FIGHTER!
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Your reinforcement will sky-drop with a shockwave crater, knock back nearby villains, heal +20% HP, and fight beside you!
              </p>
            </div>
            <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-2">
              {HERO_LIST.filter((h) => h.id !== selectedHero).map((hero) => (
                <button
                  key={`bk-${hero.id}`}
                  type="button"
                  onClick={() => handlePickEmergencyBackup(hero.id)}
                  className="text-left rounded-xl p-2.5 bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 hover:border-amber-400 transition-all flex flex-col gap-1.5 shadow-lg">
                  <div className="flex items-center gap-2">
                    {heroPortraits[hero.id] && (
                      <img
                        src={heroPortraits[hero.id]}
                        alt={hero.name}
                        className="w-11 h-11 rounded-lg border border-white/25 shrink-0 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className="font-black text-xs sm:text-sm truncate"
                        style={{color: hero.accentColor}}>
                        {hero.name}
                      </div>
                      <div className="text-[10px] text-slate-300 truncate">
                        {hero.codename}
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] text-cyan-200 font-bold leading-snug">
                    Assist: {hero.skill.name} + Sync {hero.ultimate.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* WAVE 6 FINAL GAUNTLET VICTORY BANNER — Anchored lower-third so the live 3D posing hero stays visible! */}
      {gameState.status === 'PLAYING' && waveModal === 'victoryBanner' && (
        <div className="fixed inset-0 z-45 pointer-events-none flex flex-col justify-between items-center p-5">
          <div className="mt-2 px-5 py-2 rounded-xl bg-slate-950/85 border border-amber-400/70 flex items-center gap-2.5 text-amber-300 shadow-2xl">
            <Trophy size={24} />
            <h2
              className="text-2xl sm:text-3xl font-black tracking-wide"
              style={{fontFamily: THEME.displayFont}}>
              FINAL GAUNTLET CONQUERED!
            </h2>
          </div>
          <div className="pointer-events-auto w-full max-w-lg flex flex-col items-center bg-slate-950/90 border-2 border-amber-400 rounded-2xl p-4 gap-3 shadow-2xl text-center">
            <p className="text-xs sm:text-sm text-slate-200">
              {HERO_MAP[selectedHero].name} defeated VEXUS, TITAN-X, and RYUJIN! Score:{' '}
              <span className="font-black text-amber-300">
                {hud.score.toLocaleString()}
              </span>
            </p>
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={handleContinueEndless}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-amber-400 hover:from-fuchsia-400 hover:to-amber-300 text-slate-950 font-black text-xs sm:text-sm">
                CONTINUE ENDLESS MODE
              </button>
              <button
                type="button"
                onClick={handleSwitchHero}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-black text-xs sm:text-sm">
                SWITCH HERO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME MENU / PAUSE OVERLAY */}
      {gameState.status === 'PLAYING' && isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950/96 border-2 border-amber-400/70 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl [@media(max-height:450px)]:text-2xl font-black text-amber-300 tracking-wide"
              style={{fontFamily: THEME.displayFont}}>
              GAME MENU
            </h2>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-lg">
              <Play size={20} />
              <span>Resume</span>
            </button>
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                  );
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                <span>Try Level Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Info size={15} />
                <span>How to Play</span>
              </button>
              <button
                type="button"
                onClick={() => setSfxMuted(gameAudio.toggleMute())}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>SFX: {sfxMuted ? 'Off' : 'On'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  handleCycleWeather();
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-500/60 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <span>
                  [P] Weather:{' '}
                  {weatherMode === 'auto'
                    ? 'Auto'
                    : weatherMode === 'storm'
                      ? 'Storm'
                      : 'Clear'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  handleCycleGraphicsQuality();
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-fuchsia-400/60 text-fuchsia-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <span>[O] Graphics: {graphicsQuality.toUpperCase()}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Activity size={15} />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  setIsSandboxOpen(true);
                }}
                className="min-h-[48px] [@media(max-height:450px)]:min-h-[38px] px-3 py-2 [@media(max-height:450px)]:py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-500/60 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <span>[T] Sandbox Tools</span>
              </button>
              <button
                type="button"
                onClick={handleSwitchHero}
                className="min-h-[48px] [@media(max-height:450px)]:min-h-[38px] px-3 py-2 [@media(max-height:450px)]:py-1 rounded-xl bg-rose-900/90 hover:bg-rose-800 border border-rose-500/70 text-rose-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Home size={15} />
                <span>Switch Hero</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950 border-2 border-cyan-400/80 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 shadow-2xl">
            <h2
              className="text-2xl font-black text-cyan-300"
              style={{fontFamily: THEME.displayFont}}>
              HOW TO PLAY
            </h2>
            <div className="w-full text-xs sm:text-sm text-slate-200 space-y-2 bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div>
                <span className="font-black text-amber-300">Boss Rush:</span>{' '}
                Defeat 4 unique city villains one by one! After each KO, pick 1
                of 3 power upgrades. Conquer Wave 4 to unlock Endless Mode!
              </div>
              <div>
                <span className="font-black text-amber-300">Controls:</span>{' '}
                WASD / Stick Move · Mouse Look (click arena) or Right-Half Drag
                · Space Jump (Saitama Hold-Charge Leap, Goku 2×Space Flight,
                Naruto Double-Jump) · Shift Invulnerable Dash-Dodge · LMB 4-Hit
                Combo (Hold Space on Hit 4 for Uppercut Air Combo) · Hold V
                Charge Power · E Skill · Q Ultimate · X Dramatic Finish (below
                15% Boss HP) · RMB Blink / Grapple.
              </div>
              <div>
                <span className="font-black text-cyan-300">2-Hero Partner:</span>{' '}
                Press <strong>B</strong> to Hot-Swap control with your AI Partner
                mid-fight · Press <strong>H</strong> at 100% Ult Energy for a Dual
                Tag-Team Ultimate (1.8× DMG) · Press <strong>G</strong> in Summon
                Mode to drop your Partner from the sky for 25s!
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-base">
              Close
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* GAME OVER OVERLAY (Player Defeated) */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950/96 border-2 border-rose-500 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 shadow-2xl text-center">
            <h1
              className="text-3xl font-black text-rose-400"
              style={{fontFamily: THEME.displayFont}}>
              DEFEATED ON WAVE {waveNumber}
            </h1>
            <div className="text-sm text-slate-200">
              Score:{' '}
              <span className="text-amber-300 font-black">
                {gameState.score.toLocaleString()}
              </span>
            </div>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={initGame}
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-base flex items-center justify-center gap-2">
                <RotateCw size={18} />
                <span>RETRY WAVE {waveNumber}</span>
              </button>
              <button
                type="button"
                onClick={handleSwitchHero}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-sm flex items-center justify-center gap-2">
                <Home size={16} />
                <span>Switch Hero</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* VICTORY OVERLAY (Live 3D Posing Hero Centered Behind Lower-Third Banner) */}
      {gameState.status === 'VICTORY' && (
        <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between items-center p-6">
          <div className="mt-2 px-6 py-2 rounded-xl bg-slate-950/85 border border-emerald-400/70 shadow-2xl">
            <h1
              className="text-3xl font-black text-emerald-300 tracking-wide"
              style={{fontFamily: THEME.displayFont}}>
              {HERO_MAP[selectedHero].name} — CHAMPION!
            </h1>
          </div>
          <div className="pointer-events-auto w-full max-w-md flex flex-col items-center bg-slate-950/90 border-2 border-emerald-400 rounded-2xl p-4 gap-3 text-center shadow-2xl">
            <p className="text-xs sm:text-sm text-slate-200 italic">
              {VICTORY_POSE_PROFILES[selectedHero].quote}
            </p>
            <button
              type="button"
              autoFocus
              onClick={resetGame}
              data-testid="start-button"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-base">
              PLAY AGAIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
