import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquareText,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  ArrowUpRight,
  PhoneCall,
  Square,
  SlidersHorizontal,
  Film,
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { answerDataQuestion, type AssistantAnswer } from '../utils/aiQueryEngine';
import { ensureDateDataLoaded, ensureDetailDataLoaded, formatFilterSummaryParts, hasActiveFilters, hasDateRange } from '../data/dataService';
import { buildVideoPresentation, type VideoPresentation } from '../utils/presentationEngine';
import {
  HAS_LOCAL_SPEECH_BACKEND,
  INDIAN_NEURAL_VOICES,
  getBestLocalVoices,
  isIndianVoice,
  pickPreferredIndianVoice,
  playTone,
  speakTextReliably,
  stopAllSpeech,
} from '../utils/speechEngine';
import {
  startLocalMicRecording,
  transcribeWithLocalWhisper,
  type LocalMicSession,
} from '../utils/localRecorder';
import type { GlobalFilters, NavTab } from '../types/analytics';

type PreferredFormat = 'ask' | 'chat' | 'voice' | 'presentation';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  queryForVideo?: string;
  pendingFormatForQuery?: string;
  chosenFormat?: 'chat' | 'voice' | 'presentation' | 'all';
  answer?: AssistantAnswer;
  timestamp: string;
}

interface AssistantWidgetProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  mode: 'chat' | 'voice';
  setMode: (mode: 'chat' | 'voice') => void;
  filters: GlobalFilters;
  isMobileView?: boolean;
  onNavigate: (tab: NavTab) => void;
  onStartPresentation: (pres: VideoPresentation, voiceURI?: string) => void;
}

const SUGGESTED_QUESTIONS = [
  'Compare North, South, East and West regions',
  'How does monsoon affect delivery delays?',
  'Which projects have high budget burn or delays?',
  'What is our total PPV leakage and emergency spend?',
  'Show MSME overdue invoices and retention held',
  'Who are the blacklisted or FR-08 vendors?',
  'Show top inflated BOQ materials & 2027 forecast',
  'List all 16 KPIs and critical targets',
  'Show Q3 2025 Cement spend and OTIF',
  'Brief the BRD requirements & saving levers',
  'Tell me about PRJ-001',
];

function renderRichText(text: string) {
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={j}>{part}</span>;
        })}
      </p>
    );
  });
}

export const AssistantWidget: React.FC<AssistantWidgetProps> = ({
  isOpen,
  setIsOpen,
  mode,
  setMode,
  filters,
  isMobileView = false,
  onNavigate,
  onStartPresentation,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const welcome = answerDataQuestion('help');
    return [
      {
        id: 'welcome',
        role: 'assistant',
        text: welcome.text,
        answer: { metrics: welcome.metrics, suggestedTab: welcome.suggestedTab, text: welcome.text, speechText: welcome.speechText },
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  });

  const [input, setInput] = useState('');
  const [voiceInputText, setVoiceInputText] = useState('');
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>('ask');
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [autoSpeakChat, setAutoSpeakChat] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.05);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(
    HAS_LOCAL_SPEECH_BACKEND ? INDIAN_NEURAL_VOICES[0].id : '',
  );
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [lastVoiceExchange, setLastVoiceExchange] = useState<{ q: string; answer: AssistantAnswer } | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const micSessionRef = useRef<LocalMicSession | null>(null);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen, mode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = getBestLocalVoices();
      if (list.length > 0) {
        setVoices(list);
        if (!HAS_LOCAL_SPEECH_BACKEND && !selectedVoiceURI) {
          const pref = pickPreferredIndianVoice(list);
          if (pref) setSelectedVoiceURI(pref.voiceURI);
        }
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [selectedVoiceURI]);

  const stopSpeaking = () => {
    stopAllSpeech();
    setIsSpeaking(false);
  };

  const speakAnswer = (text: string, resumeListeningAfter = false) => {
    speakTextReliably(text, {
      rate: speechRate,
      voiceURI: selectedVoiceURI,
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false);
        if (resumeListeningAfter && handsFreeRef.current && modeRef.current === 'voice') {
          setTimeout(() => startListening(), 400);
        }
      },
      onError: (err) => {
        setIsSpeaking(false);
        setVoiceError(err);
      },
    });
  };

  const launchVideoForQuestion = async (questionText: string) => {
    cancelListening();
    stopSpeaking();
    setIsOpen(false);
    await ensureDetailDataLoaded();
    const pres = buildVideoPresentation(questionText, filters);
    onStartPresentation(pres, selectedVoiceURI);
  };

  const fulfillMessageFormat = async (
    messageId: string,
    queryText: string,
    format: 'chat' | 'voice' | 'presentation' | 'all',
  ) => {
    await ensureDetailDataLoaded();
    if (/\b202[4-6]-\d{2}-\d{2}\b/.test(queryText) || hasDateRange(filters)) {
      await ensureDateDataLoaded();
    }
    const answer = answerDataQuestion(queryText, filters);

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        if (format === 'presentation') {
          return {
            ...m,
            pendingFormatForQuery: undefined,
            chosenFormat: format,
            text: `Launching **Video Presentation** with live filter walkthrough for: *“${queryText}”*...\n\n${answer.text}`,
            queryForVideo: queryText,
            answer,
          };
        }
        return {
          ...m,
          pendingFormatForQuery: undefined,
          chosenFormat: format,
          text: answer.text,
          queryForVideo: queryText,
          answer,
        };
      }),
    );

    if (format === 'voice') {
      setLastVoiceExchange({ q: queryText, answer });
      speakAnswer(answer.speechText, false);
    } else if (format === 'presentation' || format === 'all') {
      launchVideoForQuestion(queryText);
    } else if (format === 'chat' && autoSpeakChat) {
      speakAnswer(answer.speechText, false);
    }
  };

  const handleQuery = async (queryText: string, fromVoice = false) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    await ensureDetailDataLoaded();
    if (/\b202[4-6]-\d{2}-\d{2}\b/.test(trimmed) || hasDateRange(filters)) {
      await ensureDateDataLoaded();
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsgId = `${Date.now()}-u`;
    const botMsgId = `${Date.now()}-a`;

    // Voice Agent tab speaks directly unless user switched to presentation
    if (fromVoice && modeRef.current === 'voice') {
      const answer = answerDataQuestion(trimmed, filters);
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: trimmed, timestamp: now },
        { id: botMsgId, role: 'assistant', text: answer.text, queryForVideo: trimmed, answer, chosenFormat: 'voice', timestamp: now },
      ]);
      setLastVoiceExchange({ q: trimmed, answer });
      playTone('done');
      if (preferredFormat === 'presentation') {
        launchVideoForQuestion(trimmed);
      } else {
        speakAnswer(answer.speechText, true);
      }
      return;
    }

    // In Chat mode: if preferredFormat === 'ask', ALWAYS ask the user first (Voice, Chat, or Presentation)!
    if (preferredFormat === 'ask') {
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: trimmed, timestamp: now },
        {
          id: botMsgId,
          role: 'assistant',
          text: `How would you like the explanation for **“${trimmed}”**?`,
          pendingFormatForQuery: trimmed,
          timestamp: now,
        },
      ]);
      return;
    }

    const answer = answerDataQuestion(trimmed, filters);
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', text: trimmed, timestamp: now },
      {
        id: botMsgId,
        role: 'assistant',
        text: answer.text,
        queryForVideo: trimmed,
        answer,
        chosenFormat: preferredFormat,
        timestamp: now,
      },
    ]);

    if (preferredFormat === 'voice') {
      speakAnswer(answer.speechText, false);
    } else if (preferredFormat === 'presentation') {
      launchVideoForQuestion(trimmed);
    } else if (autoSpeakChat) {
      speakAnswer(answer.speechText, false);
    }
  };

  const processRecordedAudio = async (audio16k: Float32Array) => {
    if (audio16k.length < 3200) {
      setVoiceError('Recording too short — hold or speak clearly for at least 1 second.');
      return;
    }
    setIsTranscribing(true);
    setVoiceError(null);
    try {
      const transcript = await transcribeWithLocalWhisper(audio16k);
      if (!transcript || transcript === '[BLANK_AUDIO]') {
        setVoiceError('Could not hear clear words. Tap the mic and speak clearly near your microphone.');
        return;
      }
      if (modeRef.current === 'voice') {
        handleQuery(transcript, true);
      } else {
        setInput(transcript);
        handleQuery(transcript, false);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Local Whisper transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const cancelListening = () => {
    if (micSessionRef.current) {
      micSessionRef.current.cancel();
      micSessionRef.current = null;
    }
    setIsListening(false);
    setMicLevel(0);
  };

  const stopAndTranscribe = async () => {
    if (!micSessionRef.current) return;
    const session = micSessionRef.current;
    micSessionRef.current = null;
    setIsListening(false);
    setMicLevel(0);
    const audio16k = await session.stop();
    await processRecordedAudio(audio16k);
  };

  const startListening = async () => {
    setVoiceError(null);
    if (isListening || isTranscribing) return;

    stopSpeaking();
    playTone('start');

    // On static GitHub Pages (no local Node /api/stt server), use browser SpeechRecognition over HTTPS
    if (!HAS_LOCAL_SPEECH_BACKEND) {
      const SpeechRecCtor = (
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
      ) as (new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: ((ev: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
      }) | undefined;

      if (!SpeechRecCtor) {
        setVoiceError('Browser microphone recognition is unavailable here. Type your question or tap any preset below.');
        return;
      }

      const rec = new SpeechRecCtor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-IN';
      let heard = '';
      rec.onresult = (ev) => {
        for (let i = 0; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) heard += ev.results[i][0].transcript + ' ';
        }
      };
      rec.onerror = (ev) => {
        setIsListening(false);
        setVoiceError(`Mic unavailable (${ev.error}). Use the text box or spoken presets below.`);
      };
      rec.onend = () => {
        setIsListening(false);
        const clean = heard.trim();
        if (clean) handleQuery(clean, modeRef.current === 'voice');
      };
      try {
        rec.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
        setVoiceError('Could not start browser microphone.');
      }
      return;
    }

    try {
      const session = await startLocalMicRecording({
        onLevel: (lvl) => setMicLevel(lvl),
        onAutoSilence: async (audio16k) => {
          micSessionRef.current = null;
          setIsListening(false);
          setMicLevel(0);
          await processRecordedAudio(audio16k);
        },
      });
      micSessionRef.current = session;
      setIsListening(true);
    } catch (err) {
      playTone('error');
      const msg = err instanceof Error ? err.message : 'Microphone access failed.';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setVoiceError('Microphone permission denied. Please click Allow in the browser address bar.');
      } else {
        setVoiceError(msg);
      }
    }
  };

  return (
    <div className={`fixed z-50 flex flex-col items-end gap-3 ${isMobileView ? 'bottom-16 right-3' : 'bottom-5 right-5'}`}>
      {/* Expanded Popup Panel */}
      {isOpen && (
        <div
          className={`${
            isMobileView
              ? 'w-[calc(100vw-1.5rem)] max-w-[395px] h-[520px] max-h-[72vh]'
              : 'w-[calc(100vw-2.2rem)] sm:w-[440px] h-[620px] max-h-[85vh]'
          } rounded-3xl shadow-2xl border flex flex-col overflow-hidden backdrop-blur-xl`}
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {/* Popup Header */}
          <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
                <Sparkles className="h-4 w-4 text-slate-950" />
              </div>
              <div>
                <div className="font-display font-bold text-sm leading-tight">BuildIQ AI • Voice, Chat & Video</div>
                <div className="text-[10px] text-sky-300 truncate max-w-[300px]">
                  {hasActiveFilters(filters)
                    ? `Active Slice: ${formatFilterSummaryParts(filters).slice(0, 2).join(' • ')}`
                    : `77,102 rows • ${HAS_LOCAL_SPEECH_BACKEND ? 'Local Whisper Mic Ready' : 'GitHub Web App Mode'}`}
                </div>
              </div>
            </div>

            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close Assistant"
              className="p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Tabs + Answer Format Preference */}
          <div className="shrink-0 px-3 pt-2.5 pb-2 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setMode('chat');
                  cancelListening();
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  mode === 'chat' ? 'bg-sky-500 text-white' : 'surface-elevated'
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" /> Chat
              </button>
              <button
                onClick={() => setMode('voice')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  mode === 'voice' ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white' : 'surface-elevated'
                }`}
              >
                <PhoneCall className="h-3.5 w-3.5" /> Voice Agent
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Answer delivery format"
                value={preferredFormat}
                onChange={(e) => setPreferredFormat(e.target.value as PreferredFormat)}
                className="text-[11px] font-semibold px-2 py-1.5 rounded-xl border outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="ask">Format: Ask Me First</option>
                <option value="chat">Format: Chat Only</option>
                <option value="voice">Format: Voice Audio</option>
                <option value="presentation">Format: Video Presentation</option>
              </select>

              {mode === 'chat' ? (
                <button
                  onClick={() => {
                    if (autoSpeakChat) stopSpeaking();
                    setAutoSpeakChat(!autoSpeakChat);
                  }}
                  title="Read chat answers aloud"
                  className={`p-1.5 rounded-lg text-xs border cursor-pointer ${
                    autoSpeakChat ? 'bg-sky-500/15 text-sky-500 border-sky-500/30' : 'surface-elevated'
                  }`}
                >
                  {autoSpeakChat ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                </button>
              ) : (
                <button
                  onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                  title="Audio & Mic settings"
                  className="p-1.5 rounded-lg surface-elevated cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* CHAT MODE */}
          {mode === 'chat' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3">
                {messages.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-sky-500 text-white rounded-br-sm'
                          : 'surface-elevated rounded-bl-sm'
                      }`}
                    >
                      {renderRichText(m.text)}

                      {/* Interactive "Choose Your Format" Prompt when user enters a question */}
                      {m.pendingFormatForQuery && (
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            onClick={() => fulfillMessageFormat(m.id, m.pendingFormatForQuery!, 'chat')}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-sky-500 text-white font-semibold text-[11px] hover:bg-sky-600 transition cursor-pointer shadow-sm"
                          >
                            <MessageSquareText className="h-3.5 w-3.5" /> Chat Answer
                          </button>
                          <button
                            onClick={() => fulfillMessageFormat(m.id, m.pendingFormatForQuery!, 'voice')}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-emerald-500 text-white font-semibold text-[11px] hover:bg-emerald-600 transition cursor-pointer shadow-sm"
                          >
                            <Volume2 className="h-3.5 w-3.5" /> Voice Audio
                          </button>
                          <button
                            onClick={() => fulfillMessageFormat(m.id, m.pendingFormatForQuery!, 'presentation')}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white font-semibold text-[11px] hover:opacity-95 transition cursor-pointer shadow-sm"
                          >
                            <Film className="h-3.5 w-3.5" /> Presentation
                          </button>
                          <button
                            onClick={() => fulfillMessageFormat(m.id, m.pendingFormatForQuery!, 'all')}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-semibold text-[11px] hover:border-sky-500 transition cursor-pointer"
                            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
                          >
                            <Layers className="h-3.5 w-3.5 text-sky-500" /> All 3 Formats
                          </button>
                        </div>
                      )}

                      {m.answer?.metrics && m.answer.metrics.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                          {m.answer.metrics.map((met) => (
                            <div key={met.label} className="rounded-xl px-2.5 py-1.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{met.label}</div>
                              <div
                                className={`font-mono-num font-bold text-xs ${
                                  met.tone === 'bad'
                                    ? 'text-rose-500'
                                    : met.tone === 'good'
                                      ? 'text-emerald-500'
                                      : met.tone === 'warn'
                                        ? 'text-amber-500'
                                        : ''
                                }`}
                              >
                                {met.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {m.answer?.table && (
                        <div className="mt-2.5 overflow-x-auto rounded-xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                          <table className="w-full text-[11px]">
                            <thead>
                              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                                {m.answer.table.headers.map((h) => (
                                  <th key={h} className="px-2 py-1.5 text-left font-semibold">{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {m.answer.table.rows.map((r, ri) => (
                                <tr key={ri} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                                  {r.map((cell, ci) => (
                                    <td key={ci} className="px-2 py-1">{cell}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {m.answer && (
                        <div className="mt-2.5 pt-2 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                          <button
                            onClick={() => launchVideoForQuestion(m.queryForVideo || m.text)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 text-[11px] font-semibold cursor-pointer"
                          >
                            <Film className="h-3 w-3" /> Presentation
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => speakAnswer(m.answer!.speechText, false)}
                              className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
                              title="Listen to this explanation"
                            >
                              <Volume2 className="h-3 w-3" /> Voice
                            </button>
                            {m.answer.suggestedTab && (
                              <button
                                onClick={() => onNavigate(m.answer!.suggestedTab!.tab)}
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-500 hover:underline cursor-pointer"
                              >
                                {m.answer.suggestedTab.label} <ArrowUpRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] mt-0.5 px-1" style={{ color: 'var(--text-muted)' }}>{m.timestamp}</span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Scrollable Quick Suggestions Bar */}
              <div className="shrink-0 px-2 pb-2 flex items-center gap-1 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => suggestionsRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
                  aria-label="Scroll suggestions left"
                  className="p-1 rounded-lg surface-elevated hover:opacity-80 shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <div
                  ref={suggestionsRef}
                  className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto scroll-smooth pb-0.5"
                >
                  {SUGGESTED_QUESTIONS.map((sq) => (
                    <button
                      key={sq}
                      onClick={() => handleQuery(sq)}
                      className="shrink-0 whitespace-nowrap text-[11px] px-2.5 py-1 rounded-full surface-elevated hover:border-sky-500/50 transition cursor-pointer"
                    >
                      {sq}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => suggestionsRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
                  aria-label="Scroll suggestions right"
                  className="p-1 rounded-lg surface-elevated hover:opacity-80 shrink-0 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleQuery(input);
                  setInput('');
                }}
                className="shrink-0 p-3 border-t flex items-center gap-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => (isListening ? stopAndTranscribe() : startListening())}
                  title={isListening ? 'Tap to finish speaking' : 'Speak question (Local Whisper Mic)'}
                  className={`p-2 rounded-xl transition cursor-pointer ${
                    isListening ? 'bg-rose-500 text-white animate-pulse' : isTranscribing ? 'bg-amber-500 text-white' : 'surface-elevated'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={isListening ? 'Listening... tap mic when done' : isTranscribing ? 'Transcribing locally...' : 'Ask anything — choose Voice, Chat or Video...'}
                  className="flex-1 text-xs px-3 py-2 rounded-xl border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="p-2 rounded-xl bg-sky-500 text-white hover:bg-sky-600 transition cursor-pointer"
                  aria-label="Send question"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            /* VOICE / AUDIO AGENT MODE */
            <div className="flex-1 min-h-0 flex flex-col justify-between p-4 overflow-y-auto overscroll-contain">
              {showVoiceSettings && (
                <div className="surface-elevated rounded-2xl p-3 mb-3 space-y-2 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Speaker Voice</label>
                    <select
                      value={selectedVoiceURI}
                      onChange={(e) => setSelectedVoiceURI(e.target.value)}
                      className="w-full rounded-lg px-2 py-1.5 border outline-none"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      {HAS_LOCAL_SPEECH_BACKEND &&
                        INDIAN_NEURAL_VOICES.map((nv) => (
                          <option key={nv.id} value={nv.id}>
                            {nv.label}
                          </option>
                        ))}
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {isIndianVoice(v) ? '🇮🇳 ' : ''}{v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Speed: {speechRate.toFixed(2)}x</span>
                    <input
                      type="range"
                      min={0.85}
                      max={1.35}
                      step={0.05}
                      value={speechRate}
                      onChange={(e) => setSpeechRate(Number(e.target.value))}
                      className="flex-1 accent-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => speakAnswer('Audio check successful. BuildIQ local voice agent is ready to explain your construction data.')}
                      className="px-2.5 py-1 rounded-lg bg-sky-500 text-white font-semibold cursor-pointer"
                    >
                      Test Audio
                    </button>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} className="accent-sky-500" />
                    <span>Hands-free continuous loop (auto-listen after audio reply)</span>
                  </label>
                </div>
              )}

              {/* Central Voice Orb & Real Mic Level Meter */}
              <div className="flex-1 flex flex-col items-center justify-center text-center py-2">
                <button
                  onClick={() => {
                    if (isListening) stopAndTranscribe();
                    else if (isSpeaking) stopSpeaking();
                    else startListening();
                  }}
                  disabled={isTranscribing}
                  className={`h-24 w-24 rounded-full flex items-center justify-center text-white shadow-xl transition-transform hover:scale-105 cursor-pointer mb-3 ${
                    isListening
                      ? 'bg-gradient-to-br from-rose-500 to-amber-500 ring-8 ring-rose-500/20'
                      : isTranscribing
                        ? 'bg-gradient-to-br from-amber-500 to-orange-500 ring-8 ring-amber-500/20 animate-pulse'
                        : isSpeaking
                          ? 'bg-gradient-to-br from-emerald-500 to-sky-500 ring-8 ring-emerald-500/20'
                          : 'bg-gradient-to-br from-sky-500 to-indigo-600 ring-8 ring-sky-500/15'
                  }`}
                >
                  {isListening ? <AudioLines className="h-9 w-9 animate-pulse" /> : isSpeaking ? <Volume2 className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
                </button>

                {/* Real-time Mic / Speech Equalizer Bars */}
                <div className="flex items-end justify-center gap-1 h-7 mb-2">
                  {[0.4, 0.7, 1, 0.85, 1, 0.65, 0.45].map((mult, idx) => {
                    const dynamicHeight = isListening
                      ? Math.max(6, Math.round((micLevel || 20) * 0.24 * mult))
                      : isSpeaking || isTranscribing
                        ? 22
                        : 6;
                    return (
                      <span
                        key={idx}
                        className={`w-1.5 rounded-full transition-all duration-100 ${
                          isListening ? 'bg-rose-500' : isTranscribing ? 'voice-bar bg-amber-500' : isSpeaking ? 'voice-bar bg-emerald-500' : 'bg-slate-400/40'
                        }`}
                        style={{ height: `${dynamicHeight}px`, animationDelay: `${idx * 0.1}s` }}
                      />
                    );
                  })}
                </div>

                <div className="text-sm font-display font-bold">
                  {isListening
                    ? 'Listening (Local Whisper Mic)... Tap to Send'
                    : isTranscribing
                      ? 'Transcribing your voice locally...'
                      : isSpeaking
                        ? 'Speaking detailed explanation...'
                        : 'Tap Microphone to Ask by Voice'}
                </div>
                <p className="text-xs mt-1 max-w-xs" style={{ color: 'var(--text-muted)' }}>
                  {isListening
                    ? 'Auto-stops when you finish speaking — zero cloud speech dependency.'
                    : 'Powered by local on-device Whisper speech recognition & Web Audio.'}
                </p>

                {voiceError && (
                  <div className="mt-2.5 text-[11px] px-3 py-2 rounded-xl bg-rose-500/15 text-rose-500 border border-rose-500/30 text-left">
                    {voiceError}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => speakAnswer('Hello! BuildIQ local audio agent is working. Total purchase order spend is 1,754.02 crore rupees across 60 projects.')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold surface-elevated cursor-pointer"
                  >
                    <Volume2 className="h-3 w-3 text-sky-500" /> Test Speaker
                  </button>
                  {isSpeaking && (
                    <button
                      onClick={stopSpeaking}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-500 cursor-pointer"
                    >
                      <Square className="h-3 w-3" /> Stop Audio
                    </button>
                  )}
                </div>

                {lastVoiceExchange && (
                  <div className="mt-3 w-full text-left surface-elevated rounded-2xl p-3 text-xs max-h-36 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-semibold text-sky-500 truncate">“{lastVoiceExchange.q}”</span>
                      <button
                        onClick={() => launchVideoForQuestion(lastVoiceExchange.q)}
                        className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-amber-500 hover:underline cursor-pointer"
                      >
                        <Film className="h-3 w-3" /> Watch Video
                      </button>
                    </div>
                    {renderRichText(lastVoiceExchange.answer.text)}
                  </div>
                )}
              </div>

              {/* Direct text-to-voice + Quick Spoken Presets */}
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!voiceInputText.trim()) return;
                    handleQuery(voiceInputText, true);
                    setVoiceInputText('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={voiceInputText}
                    onChange={(e) => setVoiceInputText(e.target.value)}
                    placeholder="Or type question for instant spoken explanation..."
                    className="flex-1 text-xs px-2.5 py-1.5 rounded-xl border outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <button type="submit" className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-semibold cursor-pointer">
                    Speak
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Give me executive KPI summary',
                    'How does monsoon impact delays?',
                    'Explain MSME overdue status',
                    'Show PPV and Tier-4 leakage',
                  ].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => handleQuery(preset, true)}
                      className="text-[11px] px-2.5 py-1 rounded-full surface-elevated hover:border-sky-500/50 transition cursor-pointer"
                    >
                      🔊 {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom-Right Launcher Pill */}
      <div className="flex items-center gap-2">
        {!isOpen && (
          <button
            onClick={() => {
              setMode('voice');
              setIsOpen(true);
            }}
            className="h-12 px-4 rounded-full shadow-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white font-semibold text-xs flex items-center gap-2 hover:scale-105 transition cursor-pointer"
            title="Open Audio Voice Agent"
          >
            <Mic className="h-4 w-4" />
            <span className="hidden sm:inline">Voice Agent</span>
          </button>
        )}

        <button
          onClick={() => setIsOpen(!isOpen)}
          className="h-13 px-5 rounded-full shadow-2xl bg-gradient-to-r from-sky-500 via-cyan-500 to-indigo-600 text-white font-bold text-xs flex items-center gap-2.5 hover:scale-105 transition cursor-pointer"
          aria-label="Toggle AI Dashboard Chat"
        >
          {isOpen ? <X className="h-5 w-5" /> : <MessageSquareText className="h-5 w-5" />}
          <span>{isOpen ? 'Close Assistant' : 'Ask BuildIQ AI'}</span>
        </button>
      </div>
    </div>
  );
};
