import React, { useState } from 'react';
import { ShellLayout } from './components/ShellLayout';
import { OverviewPage } from './pages/OverviewPage';
import { SpendPage } from './pages/SpendPage';
import { VendorsPage } from './pages/VendorsPage';
import { FinancePage } from './pages/FinancePage';
import { RiskPage } from './pages/RiskPage';
import { AdvancedAnalyticsPage } from './pages/AdvancedAnalyticsPage';
import { BrdPage } from './pages/BrdPage';
import { AssistantWidget } from './components/AssistantWidget';
import { PresentationPlayer } from './components/PresentationPlayer';
import { buildVideoPresentation, type VideoPresentation } from './utils/presentationEngine';
import type { GlobalFilters, NavTab, ThemeMode } from './types/analytics';

export function App() {
  const [theme, setTheme] = useState<ThemeMode>('mix');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [filters, setFilters] = useState<GlobalFilters>({
    year: 'ALL',
    region: 'ALL',
    category: 'ALL',
    tier: 'ALL',
  });

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'chat' | 'voice'>('chat');
  const [activePresentation, setActivePresentation] = useState<VideoPresentation | null>(null);
  const [presentationVoiceURI, setPresentationVoiceURI] = useState<string | undefined>(undefined);

  const openVoiceAgent = () => {
    setAssistantMode('voice');
    setAssistantOpen(true);
  };

  const handleStartPresentation = (pres: VideoPresentation, voiceURI?: string) => {
    setPresentationVoiceURI(voiceURI);
    setActivePresentation(pres);
  };

  const handleApplyScene = (tab: NavTab, nextFilters: GlobalFilters) => {
    setActiveTab(tab);
    setFilters(nextFilters);
  };

  return (
    <ShellLayout
      theme={theme}
      setTheme={setTheme}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      filters={filters}
      setFilters={setFilters}
      onOpenVoice={openVoiceAgent}
      onStartVideoDemo={() => handleStartPresentation(buildVideoPresentation('Give me executive KPI summary'))}
    >
      {activeTab === 'overview' && <OverviewPage filters={filters} onNavigate={setActiveTab} />}
      {activeTab === 'spend' && <SpendPage filters={filters} />}
      {activeTab === 'vendors' && <VendorsPage filters={filters} />}
      {activeTab === 'finance' && <FinancePage filters={filters} />}
      {activeTab === 'risk' && <RiskPage filters={filters} />}
      {activeTab === 'analytics' && <AdvancedAnalyticsPage filters={filters} />}
      {activeTab === 'brd' && <BrdPage />}

      {/* Interactive AI Video Presentation Player with Live Filter & Page Automation */}
      <PresentationPlayer
        presentation={activePresentation}
        onClose={() => setActivePresentation(null)}
        onApplyScene={handleApplyScene}
        voiceURI={presentationVoiceURI}
      />

      {/* Persistent Bottom-Right Chat & Voice Agent Popup on Every Page */}
      <AssistantWidget
        isOpen={assistantOpen}
        setIsOpen={setAssistantOpen}
        mode={assistantMode}
        setMode={setAssistantMode}
        onNavigate={(tab) => setActiveTab(tab)}
        onStartPresentation={handleStartPresentation}
      />
    </ShellLayout>
  );
}

export default App;
