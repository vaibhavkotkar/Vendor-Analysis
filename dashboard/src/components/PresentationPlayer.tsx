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
  SlidersHorizontal,
  GripHorizontal,
  Hand,
  Sparkles,
  ChevronDown,
  ChevronUp,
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
  onClose: () => void;
  onApplyScene: (
    tab: NavTab,
    filters: GlobalFilters,
    meta?: { title: string; subtitle: string; sceneNum: number; totalScenes: number },
  ) => void;
  voiceURI?: string;
}

export const PresentationPlayer: React.FC<PresentationPlayerProps> = ({
  presentation,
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
  const [sceneProgressPct, setSceneProgressPct] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(
    voiceURI || (HAS_LOCAL_SPEECH_BACKEND ? INDIAN_NEURAL_VOICES[0].id : ''),
  );

  // Movable / draggable coordinates (null = default docked position)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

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

  // Reset to scene 0 whenever a new presentation loads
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

  // Global mouse/touch drag listeners
  useEffect(() => {
    const clampPos = (x: number, y: number) => {
      const rect = cardRef.current?.getBoundingClientRect();
      const w = rect?.width ?? 420;
      const h = rect?.height ?? 180;
      return {
        x: Math.max(8, Math.min(window.innerWidth - Math.min(w, window.innerWidth - 16) - 8, x)),
        y: Math.max(8, Math.min(window.innerHeight - Math.min(h, window.innerHeight - 16) - 8, y)),
      };
    };

    const onMove = (clientX: number, clientY: number) => {
      if (!dragStateRef.current.dragging) return;
      const dx = clientX - dragStateRef.current.startX;
      const dy = clientY - dragStateRef.current.startY;
      setDragPos(clampPos(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
    };

    const handleMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const stopDrag = () => {
      dragStateRef.current.dragging = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', stopDrag);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', stopDrag);
    };
  }, []);

  const beginDrag = (clientX: number, clientY: number) => {
    if (expanded) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStateRef.current = {
      dragging: true,
      startX: clientX,
      startY: clientY,
      origX: rect.left,
      origY: rect.top,
    };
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

  // Apply dashboard tab + filters and play narration + timer for each scene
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
          // If audio fails, fall back cleanly to timed progression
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
    { k: 'Year', v: currentScene.filters.year === 'ALL' ? 'All (24–26)' : currentScene.filters.year },
    ...(currentScene.filters.region !== 'ALL' ? [{ k: 'Region', v: currentScene.filters.region }] : []),
    ...(currentScene.filters.category !== 'ALL' ? [{ k: 'Category', v: currentScene.filters.category }] : []),
    ...(currentScene.filters.tier !== 'ALL' ? [{ k: 'Tier', v: currentScene.filters.tier }] : []),
  ];

  const containerStyle: React.CSSProperties = expanded
    ? {}
    : dragPos
      ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, width: compactBar ? 'min(92vw, 540px)' : 'min(92vw, 880px)' }
      : {};

  return (
    <div
      ref={cardRef}
      style={containerStyle}
      className={`fixed z-40 ${
        expanded
          ? 'inset-4 sm:inset-8 flex items-center justify-center'
          : dragPos
            ? ''
            : 'bottom-20 left-4 right-4 lg:left-68 lg:right-6'
      }`}
    >
      <div
        className={`rounded-3xl border shadow-2xl backdrop-blur-xl overflow-hidden flex flex-col ${
          expanded ? 'w-full max-w-4xl max-h-full' : dragPos ? 'w-full' : compactBar ? 'w-full max-w-xl mx-auto' : 'w-full max-w-5xl mx-auto'
        }`}
        style={{
          backgroundColor: 'rgba(11, 18, 34, 0.95)',
          borderColor: 'rgba(56, 189, 248, 0.5)',
          color: '#f8fafc',
        }}
      >
        {/* Draggable Top Presentation Bar */}
        <div
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button, select')) return;
            beginDrag(e.clientX, e.clientY);
          }}
          onTouchStart={(e) => {
            if ((e.target as HTMLElement).closest('button, select')) return;
            if (e.touches[0]) beginDrag(e.touches[0].clientX, e.touches[0].clientY);
          }}
          className={`px-4 py-2.5 bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 select-none ${
            expanded ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
          title={expanded ? undefined : 'Drag anywhere to move presentation bar'}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {!expanded && (
              <span className="p-1 rounded-lg bg-white/10 text-sky-300 shrink-0" title="Drag to move">
                <GripHorizontal className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="h-7 w-7 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shrink-0">
              <Film className="h-3.5 w-3.5 text-white" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-display font-bold truncate">{presentation.title}</div>
              <div className="text-[11px] text-sky-300 truncate">
                Slide {sceneIdx + 1}/{totalScenes}: {currentScene.subtitle}
              </div>
            </div>
          </div>

          {/* Active Automated Filter Chips */}
          {!compactBar && (
            <div className="hidden md:flex items-center gap-1.5 flex-wrap">
              <SlidersHorizontal className="h-3 w-3 text-amber-400" />
              {filterChips.map((fc) => (
                <span
                  key={fc.k}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 font-medium"
                >
                  {fc.k}: <strong className="text-white">{fc.v}</strong>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1">
            {dragPos && !expanded && (
              <button
                onClick={() => setDragPos(null)}
                title="Reset bar position"
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
              >
                Dock
              </button>
            )}
            <button
              onClick={() => {
                setExpanded(false);
                setCompactBar(!compactBar);
              }}
              title={compactBar ? 'Show Explanation & Metrics' : 'Minimize to Compact Presenter Bar'}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {compactBar ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                setCompactBar(false);
                setExpanded(!expanded);
              }}
              title={expanded ? 'Compact Video Dock' : 'Expand Theater View'}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                stopAllSpeech();
                onClose();
              }}
              title="Close Video Presentation"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scene Stage: Spotlight Metrics + Teleprompter Captions (hidden when compactBar) */}
        {!compactBar && (
          <div className={`px-5 py-3.5 space-y-3 ${expanded ? 'flex-1 overflow-y-auto py-6' : ''}`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-1">
                  {currentScene.title}
                </div>
                <p className={`${expanded ? 'text-base' : 'text-xs sm:text-sm'} leading-relaxed text-slate-100`}>
                  {currentScene.narration}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 shrink-0">
                {currentScene.highlightMetrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl px-3 py-2 bg-white/5 border border-white/10 text-center min-w-[96px]"
                  >
                    <div className="text-[10px] text-slate-400 truncate">{m.label}</div>
                    <div
                      className={`font-mono-num font-extrabold text-xs sm:text-sm mt-0.5 ${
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

            <div className="flex md:hidden items-center gap-1.5 flex-wrap">
              {filterChips.map((fc) => (
                <span key={fc.k} className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200">
                  {fc.k}: {fc.v}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Timeline & Presentation Controls */}
        <div className="px-4 py-2.5 bg-slate-950/75 border-t border-white/10 space-y-2">
          {/* Segmented Slide Timeline */}
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${totalScenes}, minmax(0, 1fr))` }}>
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

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <div className="flex items-center gap-1.5">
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
                <SkipBack className="h-4 w-4" />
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold cursor-pointer"
                title="Play / Pause Narration (Space)"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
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
                <SkipForward className="h-4 w-4" />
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
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  manualMode
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-white/10 border-white/15 text-slate-200'
                }`}
                title="Switch between Auto-Advance Slides and Manual Presenter Control (Arrow Keys)"
              >
                {manualMode ? <Hand className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                <span>{manualMode ? 'Manual Slides' : 'Auto Slides'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Presentation Narrator Voice"
                value={selectedVoiceURI}
                onChange={(e) => setSelectedVoiceURI(e.target.value)}
                className="max-w-[190px] px-2 py-1 rounded-lg bg-white/10 text-slate-100 border border-white/15 text-[11px] outline-none cursor-pointer"
                title="Select Indian English or alternate narrator voice"
              >
                {HAS_LOCAL_SPEECH_BACKEND &&
                  INDIAN_NEURAL_VOICES.map((nv) => (
                    <option key={nv.id} value={nv.id} className="bg-slate-900 text-white">
                      {nv.label}
                    </option>
                  ))}
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI} className="bg-slate-900 text-white">
                    {isIndianVoice(v) ? '🇮🇳 ' : ''}{v.name} ({v.lang})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setSpeed((s) => (s === 1 ? 1.25 : 1))}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-mono-num text-[11px] font-semibold cursor-pointer"
              >
                {speed}x
              </button>
              <button
                onClick={() => {
                  if (!isMuted) stopAllSpeech();
                  setIsMuted(!isMuted);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
              >
                {isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-400" />}
                <span>{isMuted ? 'Muted' : 'Audio On'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
