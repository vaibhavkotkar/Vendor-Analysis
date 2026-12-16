import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ShellLayout } from './components/ShellLayout';
import { OverviewPage } from './pages/OverviewPage';
import { ensureDateDataLoaded, ensureDetailDataLoaded, hasDateRange, subscribeDetailReady } from './data/dataService';
import type { VideoPresentation } from './utils/presentationEngine';
import { DEFAULT_FILTERS, type GlobalFilters, type NavTab, type ThemeMode, type ViewMode } from './types/analytics';

const SpendPage = lazy(() => import('./pages/SpendPage').then((m) => ({ default: m.SpendPage })));
const VendorsPage = lazy(() => import('./pages/VendorsPage').then((m) => ({ default: m.VendorsPage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const RiskPage = lazy(() => import('./pages/RiskPage').then((m) => ({ default: m.RiskPage })));
const AdvancedAnalyticsPage = lazy(() =>
  import('./pages/AdvancedAnalyticsPage').then((m) => ({ default: m.AdvancedAnalyticsPage })),
);
const BrdPage = lazy(() => import('./pages/BrdPage').then((m) => ({ default: m.BrdPage })));
const BrdBriefPage = lazy(() => import('./pages/BrdBriefPage').then((m) => ({ default: m.BrdBriefPage })));
const DataDetailsPage = lazy(() =>
  import('./pages/DataDetailsPage').then((m) => ({ default: m.DataDetailsPage })),
);
const PresentationPlayer = lazy(() =>
  import('./components/PresentationPlayer').then((m) => ({ default: m.PresentationPlayer })),
);
const AssistantWidget = lazy(() =>
  import('./components/AssistantWidget').then((m) => ({ default: m.AssistantWidget })),
);

const PageLoader = () => (
  <div className="surface-card rounded-2xl p-8 text-center text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
    Loading analytical view...
  </div>
);

export function App() {
  const [theme, setTheme] = useState<ThemeMode>('mix');
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'mobile' : 'desktop',
  );
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_FILTERS);
  const [, setDataTick] = useState(0);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'chat' | 'voice'>('chat');
  const [activePresentation, setActivePresentation] = useState<VideoPresentation | null>(null);
  const [presentationVoiceURI, setPresentationVoiceURI] = useState<string | undefined>(undefined);
  const [presentingBanner, setPresentingBanner] = useState<{
    title: string;
    subtitle: string;
    sceneNum: number;
    totalScenes: number;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeDetailReady(() => setDataTick((t) => t + 1));
    ensureDetailDataLoaded();
    return unsub;
  }, []);

  useEffect(() => {
    if (hasDateRange(filters)) {
      ensureDateDataLoaded();
    }
  }, [filters.dateFrom, filters.dateTo]);

  const openVoiceAgent = () => {
    setAssistantMode('voice');
    setAssistantOpen(true);
  };

  const handleStartPresentation = (pres: VideoPresentation, voiceURI?: string) => {
    setPresentationVoiceURI(voiceURI);
    setActivePresentation(pres);
  };

  const handleStartVideoDemo = async () => {
    await ensureDetailDataLoaded();
    const { buildVideoPresentation } = await import('./utils/presentationEngine');
    handleStartPresentation(buildVideoPresentation('Give me executive KPI summary'));
  };

  const handleApplyScene = (
    tab: NavTab,
    nextFilters: GlobalFilters,
    meta?: { title: string; subtitle: string; sceneNum: number; totalScenes: number },
  ) => {
    setActiveTab(tab);
    setFilters(nextFilters);
    if (meta) setPresentingBanner(meta);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <ShellLayout
      theme={theme}
      setTheme={setTheme}
      viewMode={viewMode}
      setViewMode={setViewMode}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      filters={filters}
      setFilters={setFilters}
      onOpenVoice={openVoiceAgent}
      onStartVideoDemo={handleStartVideoDemo}
      presentingBanner={activePresentation ? presentingBanner : null}
    >
      {activeTab === 'overview' && <OverviewPage filters={filters} onNavigate={setActiveTab} />}
      <Suspense fallback={<PageLoader />}>
        {activeTab === 'spend' && <SpendPage filters={filters} />}
        {activeTab === 'vendors' && <VendorsPage filters={filters} />}
        {activeTab === 'finance' && <FinancePage filters={filters} />}
        {activeTab === 'risk' && <RiskPage filters={filters} />}
        {activeTab === 'analytics' && <AdvancedAnalyticsPage filters={filters} />}
        {activeTab === 'brd' && <BrdPage />}
        {activeTab === 'brd-brief' && <BrdBriefPage onNavigate={setActiveTab} />}
        {activeTab === 'data' && <DataDetailsPage />}
      </Suspense>

      {/* Interactive AI Video Presentation Player with Live Filter & Page Automation */}
      {activePresentation && (
        <Suspense fallback={null}>
          <PresentationPlayer
            presentation={activePresentation}
            isMobileView={viewMode === 'mobile'}
            onClose={() => {
              setActivePresentation(null);
              setPresentingBanner(null);
            }}
            onApplyScene={handleApplyScene}
            voiceURI={presentationVoiceURI}
          />
        </Suspense>
      )}

      {/* Persistent Bottom-Right Chat & Voice Agent Popup on Every Page */}
      <Suspense fallback={null}>
        <AssistantWidget
          isOpen={assistantOpen}
          setIsOpen={setAssistantOpen}
          mode={assistantMode}
          setMode={setAssistantMode}
          filters={filters}
          isMobileView={viewMode === 'mobile'}
          onNavigate={(tab) => setActiveTab(tab)}
          onStartPresentation={handleStartPresentation}
        />
      </Suspense>
    </ShellLayout>
  );
}

export default App;
