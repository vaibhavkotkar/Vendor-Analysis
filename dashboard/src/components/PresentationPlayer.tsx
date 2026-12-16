import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  X,
  Film,
  GripHorizontal,
  Hand,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Move,
} from 'lucide-react';
import type { VideoPresentation } from '../utils/presentationEngine';
import type { GlobalFilters, NavTab } from '../types/analytics';
import {
  HAS_LOCAL_SPEECH_BACKEND,
  INDIAN_NEURAL_VOICES,
  getBestLocalVoices,
  isIndianVoice,
  pickPreferredIndianVoice,
  speakTextReliably,
  stopAllSpeech,
} from '../utils/speechEngine';

interface PresentationPlayerProps {
  presentation: VideoPresentation | null;
  isMobileView?: boolean;
  onClose: () => void;
  onApplyScene: (
    tab: NavTab,
    filters: GlobalFilters,
    meta?: { title: string; subtitle: string; sceneNum: number; totalScenes: number },
  ) => void;
  voiceURI?: string;
}

type SnapCorner = 'br' | 'bl' | 'tr' | 'tl';

export const PresentationPlayer: React.FC<PresentationPlayerProps> = ({
  presentation,
  isMobileView = false,
  onClose,
  onApplyScene,
  voiceURI,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [manualMode, setManualMode] = useState(false);
  const [compactBar, setCompactBar] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.25>(1);
  const [expanded, setExpanded] = useState(false);
  const [snapCorner, setSnapCorner] = useState<SnapCorner>('br');
  const [sceneProgressPct, setSceneProgressPct] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(
    voiceURI || (HAS_LOCAL_SPEECH_BACKEND ? INDIAN_NEURAL_VOICES[0].id : ''),
  );

  // Free drag coordinates (null = snapped to snapCorner)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ pointerId: null, startX: 0, startY: 0, origX: 0, origY: 0 });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const advanceRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const list = getBestLocalVoices();
      if (list.length > 0) {
        setVoices(list);
        if (!HAS_LOCAL_SPEECH_BACKEND && !voiceURI && !selectedVoiceURI) {
          const indian = pickPreferredIndianVoice(list);
          if (indian) setSelectedVoiceURI(indian.voiceURI);
        }
      }
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [voiceURI, selectedVoiceURI]);

  useEffect(() => {
    if (voiceURI) setSelectedVoiceURI(voiceURI);
  }, [voiceURI]);

  useEffect(() => {
    if (presentation) {
      setSceneIdx(0);
      setIsPlaying(true);
      setSceneProgressPct(0);
    }
    return () => {
      stopAllSpeech();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [presentation]);

  // Keyboard shortcuts for manual presentation (Left/Right arrows, Space)
  useEffect(() => {
    if (!presentation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stopAllSpeech();
        setSceneIdx((i) => Math.min(presentation.scenes.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stopAllSpeech();
        setSceneIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentation]);

  const clampPos = (x: number, y: number) => {
    const rect = cardRef.current?.getBoundingClientRect();
    const w = rect?.width ?? 410;
    const h = rect?.height ?? 220;
    return {
      x: Math.max(8, Math.min(window.innerWidth - Math.min(w, window.innerWidth - 16) - 8, x)),
      y: Math.max(8, Math.min(window.innerHeight - Math.min(h, window.innerHeight - 16) - 8, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (expanded) return;
    if ((e.target as HTMLElement).closest('button, select, input, a')) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setDragPos(clampPos(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.pointerId !== e.pointerId) return;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const snapToCorner = (corner: SnapCorner) => {
    setExpanded(false);
    setDragPos(null);
    setSnapCorner(corner);
  };

  const currentScene = presentation?.scenes[sceneIdx];
  const totalScenes = presentation?.scenes.length ?? 0;

  advanceRef.current = () => {
    if (!presentation || manualMode) return;
    if (sceneIdx < presentation.scenes.length - 1) {
      setSceneIdx((i) => i + 1);
      setSceneProgressPct(0);
    } else {
      setIsPlaying(false);
      setSceneProgressPct(100);
    }
  };

  useEffect(() => {
    if (!presentation || !currentScene) return;

    onApplyScene(currentScene.tab, currentScene.filters, {
      title: currentScene.title,
      subtitle: currentScene.subtitle,
      sceneNum: sceneIdx + 1,
      totalScenes: presentation.scenes.length,
    });
    setSceneProgressPct(0);

    if (timerRef.current) clearInterval(timerRef.current);

    if (!isPlaying) {
      stopAllSpeech();
      return;
    }

    const totalMs = (currentScene.durationSec * 1000) / speed;
    const startAt = Date.now();

    if (!manualMode) {
      timerRef.current = setInterval(() => {
        const elapsed = Date.now() - startAt;
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        setSceneProgressPct(pct);
        if (pct >= 100 && isMuted) {
          if (timerRef.current) clearInterval(timerRef.current);
          advanceRef.current();
        }
      }, 100);
    } else {
      setSceneProgressPct(100);
    }

    if (!isMuted) {
      speakTextReliably(currentScene.narration, {
        rate: speed === 1.25 ? 1.22 : 1.0,
        voiceURI: selectedVoiceURI || voiceURI,
        preferIndianAccent: true,
        onEnd: () => {
          if (timerRef.current) clearInterval(timerRef.current);
          setSceneProgressPct(100);
          if (!manualMode) {
            setTimeout(() => {
              advanceRef.current();
            }, 450);
          }
        },
        onError: () => {
          // fallback cleanly
        },
      });
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [presentation, sceneIdx, isPlaying, isMuted, speed, selectedVoiceURI, voiceURI, manualMode]);

  if (!presentation || !currentScene) return null;

  const filterChips = [
    { k: 'Page', v: currentScene.tab.toUpperCase() },
    { k: 'Year', v: currentScene.filters.year === 'ALL' ? 'All' : currentScene.filters.year },
    ...(currentScene.filters.quarter !== 'ALL' ? [{ k: 'Qtr', v: currentScene.filters.quarter }] : []),
    ...(currentScene.filters.month !== 'ALL' ? [{ k: 'Mo', v: currentScene.filters.month }] : []),
    ...(currentScene.filters.dateFrom || currentScene.filters.dateTo
      ? [{ k: 'Dates', v: `${currentScene.filters.dateFrom || '2024-01-01'}..${currentScene.filters.dateTo || '2026-12-31'}` }]
      : []),
    ...(currentScene.filters.region !== 'ALL' ? [{ k: 'Region', v: currentScene.filters.region }] : []),
    ...(currentScene.filters.category !== 'ALL' ? [{ k: 'Category', v: currentScene.filters.category }] : []),
    ...(currentScene.filters.tier !== 'ALL' ? [{ k: 'Tier', v: currentScene.filters.tier }] : []),
  ];

  const cornerClass =
    snapCorner === 'br'
      ? isMobileView
        ? 'bottom-20 right-3'
        : 'bottom-20 right-5'
      : snapCorner === 'bl'
        ? isMobileView
          ? 'bottom-20 left-3'
          : 'bottom-5 left-5 lg:left-68'
        : snapCorner === 'tr'
          ? 'top-16 right-3 sm:right-5'
          : isMobileView
            ? 'top-16 left-3'
            : 'top-16 left-5 lg:left-68';

  const cardWidthClass = expanded
    ? 'w-full max-w-4xl max-h-full'
    : isMobileView
      ? 'w-[calc(100vw-1.5rem)] max-w-[395px]'
      : compactBar
        ? 'w-[calc(100vw-2rem)] sm:w-[370px]'
        : 'w-[calc(100vw-2rem)] sm:w-[420px]';

  return (
    <div
      ref={cardRef}
      style={dragPos && !expanded ? { left: `${dragPos.x}px`, top: `${dragPos.y}px` } : undefined}
      className={`fixed z-40 ${
        expanded ? 'inset-4 sm:inset-8 flex items-center justify-center' : dragPos ? '' : cornerClass
      }`}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden flex flex-col ${cardWidthClass} ${
          expanded ? '' : isDragging ? 'cursor-grabbing ring-2 ring-sky-400/70' : 'cursor-grab'
        }`}
        style={{
          backgroundColor: 'rgba(11, 18, 34, 0.94)',
          borderColor: 'rgba(56, 189, 248, 0.45)',
          color: '#f8fafc',
          touchAction: 'none',
        }}
      >
        {/* Draggable Top Presentation Bar */}
        <div
          className="px-3.5 py-2.5 bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 border-b border-white/10 flex items-center justify-between gap-2 select-none"
          title={expanded ? undefined : 'Drag anywhere on this window to move it'}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!expanded && (
              <span className="p-1 rounded-md bg-white/10 text-sky-300 shrink-0" title="Drag to move">
                <GripHorizontal className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="h-6 w-6 rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shrink-0">
              <Film className="h-3 w-3 text-white" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-display font-bold truncate flex items-center gap-1.5">
                <span className="truncate">{presentation.title}</span>
              </div>
              <div className="text-[10px] text-sky-300 truncate">
                Slide {sceneIdx + 1}/{totalScenes} • Drag anywhere <Move className="h-2.5 w-2.5 inline opacity-75" />
              </div>
            </div>
          </div>

          {/* Corner Quick-Move Buttons + Collapse/Expand/Close */}
          <div className="flex items-center gap-0.5 shrink-0">
            {!expanded && (
              <div className="hidden sm:flex items-center gap-0.5 mr-1 bg-white/5 rounded-lg p-0.5 border border-white/10" title="Quick move to corner">
                {(
                  [
                    { id: 'tl', label: '↖' },
                    { id: 'tr', label: '↗' },
                    { id: 'bl', label: '↙' },
                    { id: 'br', label: '↘' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => snapToCorner(c.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      !dragPos && snapCorner === c.id ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                    title={`Move to ${c.id.toUpperCase()} corner`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setExpanded(false);
                setCompactBar(!compactBar);
              }}
              title={compactBar ? 'Show Slide Notes' : 'Minimize to Slim Bar'}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {compactBar ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => {
                setCompactBar(false);
                setExpanded(!expanded);
              }}
              title={expanded ? 'Compact Movable Card' : 'Expand Theater View'}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => {
                stopAllSpeech();
                onClose();
              }}
              title="Close Presentation"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Compact Scene Content (hidden in Slim Bar mode) */}
        {!compactBar && (
          <div className={`px-3.5 py-3 space-y-2.5 ${expanded ? 'flex-1 overflow-y-auto p-6' : ''}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                {currentScene.title}
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                {filterChips.map((fc) => (
                  <span
                    key={fc.k}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 text-sky-200 font-medium"
                  >
                    {fc.k}: <strong className="text-white">{fc.v}</strong>
                  </span>
                ))}
              </div>
            </div>

            <p className={`${expanded ? 'text-base' : 'text-xs'} leading-relaxed text-slate-100 max-h-24 overflow-y-auto select-text`}>
              {currentScene.narration}
            </p>

            <div className="grid grid-cols-3 gap-1.5">
              {currentScene.highlightMetrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg px-2 py-1.5 bg-white/5 border border-white/10 text-center"
                >
                  <div className="text-[9px] text-slate-400 truncate">{m.label}</div>
                  <div
                    className={`font-mono-num font-extrabold text-xs mt-0.5 truncate ${
                      m.tone === 'bad'
                        ? 'text-rose-400'
                        : m.tone === 'good'
                          ? 'text-emerald-400'
                          : m.tone === 'warn'
                            ? 'text-amber-400'
                            : 'text-sky-300'
                    }`}
                  >
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Timeline & Controls */}
        <div className="px-3.5 py-2 bg-slate-950/80 border-t border-white/10 space-y-2">
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${totalScenes}, minmax(0, 1fr))` }}>
            {presentation.scenes.map((s, idx) => {
              const fill = idx < sceneIdx ? 100 : idx === sceneIdx ? sceneProgressPct : 0;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    stopAllSpeech();
                    setSceneIdx(idx);
                    setIsPlaying(true);
                  }}
                  title={s.title}
                  className="h-1.5 rounded-full bg-white/15 overflow-hidden cursor-pointer text-left"
                >
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-amber-400 transition-all duration-150"
                    style={{ width: `${fill}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-1.5 text-[11px] flex-wrap">
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  stopAllSpeech();
                  setSceneIdx((i) => Math.max(0, i - 1));
                  setIsPlaying(true);
                }}
                disabled={sceneIdx === 0}
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                title="Previous Slide (Left Arrow)"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => {
                  if (sceneIdx === totalScenes - 1 && sceneProgressPct >= 100 && !isPlaying && !manualMode) {
                    setSceneIdx(0);
                    setSceneProgressPct(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying(!isPlaying);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold cursor-pointer"
                title="Play / Pause Narration (Space)"
              >
                {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{isPlaying ? 'Pause' : 'Speak'}</span>
              </button>

              <button
                onClick={() => {
                  stopAllSpeech();
                  setSceneIdx((i) => Math.min(totalScenes - 1, i + 1));
                  setIsPlaying(true);
                }}
                disabled={sceneIdx === totalScenes - 1}
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                title="Next Slide (Right Arrow)"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => {
                  stopAllSpeech();
                  setSceneIdx(0);
                  setSceneProgressPct(0);
                  setIsPlaying(true);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                title="Restart Presentation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => setManualMode((m) => !m)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                  manualMode
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-white/10 border-white/15 text-slate-200'
                }`}
                title="Auto-Advance vs Manual Slide Control"
              >
                {manualMode ? <Hand className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                <span>{manualMode ? 'Manual' : 'Auto'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              {!compactBar && (
                <select
                  aria-label="Presentation Narrator Voice"
                  value={selectedVoiceURI}
                  onChange={(e) => setSelectedVoiceURI(e.target.value)}
                  className="max-w-[125px] px-1.5 py-1 rounded-lg bg-white/10 text-slate-100 border border-white/15 text-[10px] outline-none cursor-pointer"
                  title="Select Indian English or alternate voice"
                >
                  {HAS_LOCAL_SPEECH_BACKEND &&
                    INDIAN_NEURAL_VOICES.map((nv) => (
                      <option key={nv.id} value={nv.id} className="bg-slate-900 text-white">
                        {nv.label}
                      </option>
                    ))}
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI} className="bg-slate-900 text-white">
                      {isIndianVoice(v) ? '🇮🇳 ' : ''}{v.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => setSpeed((s) => (s === 1 ? 1.25 : 1))}
                className="px-1.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-mono-num text-[10px] font-semibold cursor-pointer"
              >
                {speed}x
              </button>
              <button
                onClick={() => {
                  if (!isMuted) stopAllSpeech();
                  setIsMuted(!isMuted);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
