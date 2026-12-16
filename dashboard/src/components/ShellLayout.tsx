import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  TrendingUp,
  Award,
  Wallet,
  ShieldAlert,
  Sparkles,
  FileCheck2,
  Moon,
  Sun,
  Contrast,
  Filter,
  RotateCcw,
  Building2,
  Database,
  Film,
  Table2,
  BookOpen,
  Monitor,
  Smartphone,
  Menu,
  X,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  DEFAULT_FILTERS,
  type GlobalFilters,
  type MonthFilter,
  type NavTab,
  type QuarterFilter,
  type ThemeMode,
  type ViewMode,
} from '../types/analytics';
import { DATA, formatCr, hasActiveFilters, monthToQuarter } from '../data/dataService';

const MONTH_OPTIONS: { value: MonthFilter; label: string }[] = [
  { value: '01', label: 'Jan (Q1)' },
  { value: '02', label: 'Feb (Q1)' },
  { value: '03', label: 'Mar (Q1)' },
  { value: '04', label: 'Apr (Q2)' },
  { value: '05', label: 'May (Q2)' },
  { value: '06', label: 'Jun (Q2 Monsoon)' },
  { value: '07', label: 'Jul (Q3 Monsoon)' },
  { value: '08', label: 'Aug (Q3 Monsoon)' },
  { value: '09', label: 'Sep (Q3 Monsoon)' },
  { value: '10', label: 'Oct (Q4)' },
  { value: '11', label: 'Nov (Q4)' },
  { value: '12', label: 'Dec (Q4)' },
];

interface ShellLayoutProps {
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  onOpenVoice: () => void;
  onStartVideoDemo: () => void;
  presentingBanner?: { title: string; subtitle: string; sceneNum: number; totalScenes: number } | null;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Executive Command', shortLabel: 'Overview', sub: '16 BRD KPIs & Baseline', icon: LayoutDashboard },
  { id: 'spend', label: 'Spend & PPV Leakage', shortLabel: 'Spend', sub: 'Pareto & Rate Cards', icon: TrendingUp },
  { id: 'vendors', label: 'Vendor Scorecard', shortLabel: 'Vendors', sub: '250 Suppliers & QA', icon: Award },
  { id: 'finance', label: 'AP Cash Flow & MSME', shortLabel: 'Finance', sub: 'Ageing, Retention & 3-Way', icon: Wallet },
  { id: 'risk', label: 'Projects, Monsoon & EHS', shortLabel: 'Risk', sub: '60 Sites & FR-08 Alerts', icon: ShieldAlert },
  { id: 'analytics', label: 'Advanced AI Studio', shortLabel: 'AI Studio', sub: 'ML Delay, What-If & Prices', icon: Sparkles },
  { id: 'brd', label: 'BRD & Roadmap', shortLabel: 'Roadmap', sub: 'FR-01–08 & 2027–29 Plan', icon: FileCheck2 },
  { id: 'brd-brief', label: 'BRD Brief', shortLabel: 'BRD Brief', sub: 'Full Document Summary', icon: BookOpen },
  { id: 'data', label: 'Data Details', shortLabel: 'Data', sub: '6-Table Schema & Dictionary', icon: Table2 },
];

function countActiveFilters(f: GlobalFilters): number {
  let c = 0;
  if (f.year !== 'ALL') c++;
  if (f.quarter !== 'ALL') c++;
  if (f.month !== 'ALL') c++;
  if (f.dateFrom || f.dateTo) c++;
  if (f.region !== 'ALL') c++;
  if (f.category !== 'ALL') c++;
  if (f.tier !== 'ALL') c++;
  return c;
}

export const ShellLayout: React.FC<ShellLayoutProps> = ({
  theme,
  setTheme,
  viewMode,
  setViewMode,
  activeTab,
  setActiveTab,
  filters,
  setFilters,
  onOpenVoice,
  onStartVideoDemo,
  presentingBanner,
  children,
}) => {
  const themeClass = theme === 'dark' ? 'theme-dark' : theme === 'white' ? 'theme-white' : 'theme-mix';
  const ct = DATA.controlTotals;
  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const onResize = () => setIsSmallScreen(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const useMobileLayout = viewMode === 'mobile' || isSmallScreen;
  const useDesktopPhoneFrame = viewMode === 'mobile' && !isSmallScreen;
  const activeFilterCount = countActiveFilters(filters);

  const selectStyle = {
    backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
    color: 'var(--topbar-text)',
    borderColor: 'var(--border-strong)',
  };

  const renderFiltersControls = (compact = false) => (
    <div className={compact ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap items-center gap-2'}>
      {!compact && (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold mr-1" style={{ color: 'var(--topbar-muted)' }}>
          <Filter className="h-3.5 w-3.5" /> Slice:
        </span>
      )}

      <select
        aria-label="Filter by Year"
        value={filters.year}
        onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value as GlobalFilters['year'] }))}
        className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer w-full sm:w-auto"
        style={selectStyle}
      >
        <option value="ALL">All Years (2024–2026)</option>
        <option value="2024">2024</option>
        <option value="2025">2025</option>
        <option value="2026">2026</option>
      </select>

      <select
        aria-label="Filter by Quarter"
        value={filters.quarter}
        onChange={(e) => {
          const q = e.target.value as QuarterFilter;
          setFilters((f) => ({
            ...f,
            quarter: q,
            month: q !== 'ALL' && f.month !== 'ALL' && monthToQuarter(f.month) !== q ? 'ALL' : f.month,
          }));
        }}
        className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer w-full sm:w-auto"
        style={selectStyle}
      >
        <option value="ALL">All Quarters</option>
        <option value="Q1">Q1 (Jan–Mar)</option>
        <option value="Q2">Q2 (Apr–Jun)</option>
        <option value="Q3">Q3 (Jul–Sep)</option>
        <option value="Q4">Q4 (Oct–Dec)</option>
      </select>

      <select
        aria-label="Filter by Month"
        value={filters.month}
        onChange={(e) => {
          const m = e.target.value as MonthFilter;
          setFilters((f) => ({
            ...f,
            month: m,
            quarter: m !== 'ALL' && f.quarter !== 'ALL' && monthToQuarter(m) !== f.quarter ? 'ALL' : f.quarter,
          }));
        }}
        className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer w-full sm:w-auto"
        style={selectStyle}
      >
        <option value="ALL">All Months</option>
        {MONTH_OPTIONS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>

      <div
        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 border text-xs ${compact ? 'col-span-2 justify-between' : ''}`}
        style={selectStyle}
        title="Custom Date Range Filter (2024-01-01 to 2026-12-31)"
      >
        <span className="text-[11px] font-semibold opacity-70 shrink-0">Date:</span>
        <input
          type="date"
          aria-label="From Date"
          min="2024-01-01"
          max={filters.dateTo || '2026-12-31'}
          value={filters.dateFrom}
          onChange={(e) => {
            const val = e.target.value;
            setFilters((f) => ({
              ...f,
              dateFrom: val,
              year: val && f.year !== 'ALL' && val.slice(0, 4) !== f.year ? 'ALL' : f.year,
            }));
          }}
          className="bg-transparent text-xs font-mono-num outline-none cursor-pointer w-[112px] min-w-0"
          style={{ colorScheme: theme === 'white' ? 'light' : 'dark' }}
        />
        <span className="opacity-50">–</span>
        <input
          type="date"
          aria-label="To Date"
          min={filters.dateFrom || '2024-01-01'}
          max="2026-12-31"
          value={filters.dateTo}
          onChange={(e) => {
            const val = e.target.value;
            setFilters((f) => ({
              ...f,
              dateTo: val,
              year: val && f.year !== 'ALL' && val.slice(0, 4) !== f.year ? 'ALL' : f.year,
            }));
          }}
          className="bg-transparent text-xs font-mono-num outline-none cursor-pointer w-[112px] min-w-0"
          style={{ colorScheme: theme === 'white' ? 'light' : 'dark' }}
        />
      </div>

      <select
        aria-label="Filter by Region"
        value={filters.region}
        onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
        className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer w-full sm:w-auto"
        style={selectStyle}
      >
        <option value="ALL">All Regions</option>
        {DATA.regions.map((r) => (
          <option key={r.region} value={r.region}>
            {r.region} Region
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by Category"
        value={filters.category}
        onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
        className={`text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer ${compact ? 'w-full' : 'max-w-[190px]'}`}
        style={selectStyle}
      >
        <option value="ALL">All 12 BOQ Categories</option>
        {DATA.categories.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by Vendor Tier"
        value={filters.tier}
        onChange={(e) => setFilters((f) => ({ ...f, tier: e.target.value }))}
        className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer w-full sm:w-auto"
        style={selectStyle}
      >
        <option value="ALL">All Vendor Tiers</option>
        {DATA.tiers.map((t) => (
          <option key={t.tier} value={t.tier}>
            {t.tier}
          </option>
        ))}
      </select>

      {hasActiveFilters(filters) && (
        <button
          onClick={() => setFilters(DEFAULT_FILTERS)}
          className={`inline-flex items-center justify-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 font-medium cursor-pointer ${compact ? 'col-span-2' : ''}`}
        >
          <RotateCcw className="h-3 w-3" /> Reset All Filters
        </button>
      )}
    </div>
  );

  const renderViewSwitcher = (compact = false) => (
    <div
      className="inline-flex items-center p-0.5 rounded-xl border shrink-0"
      style={{
        backgroundColor: theme === 'white' ? '#f1f5f9' : 'rgba(15,23,42,0.7)',
        borderColor: 'var(--border-strong)',
      }}
      role="group"
      aria-label="Viewport Mode Switcher"
    >
      <button
        onClick={() => setViewMode('desktop')}
        title="Desktop View"
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
          viewMode === 'desktop' ? 'bg-sky-500 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
        }`}
      >
        <Monitor className="h-3.5 w-3.5" />
        {!compact && <span>Desktop</span>}
      </button>
      <button
        onClick={() => setViewMode('mobile')}
        title="Mobile View"
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
          viewMode === 'mobile' ? 'bg-sky-500 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5" />
        {!compact && <span>Mobile</span>}
      </button>
    </div>
  );

  const renderThemeSwitcher = (compact = false) => (
    <div
      className="inline-flex items-center p-0.5 rounded-xl border shrink-0"
      style={{
        backgroundColor: theme === 'white' ? '#f1f5f9' : 'rgba(15,23,42,0.7)',
        borderColor: 'var(--border-strong)',
      }}
      role="group"
      aria-label="Theme Switcher"
    >
      {(
        [
          { id: 'dark', label: 'Dark', icon: Moon },
          { id: 'white', label: 'White', icon: Sun },
          { id: 'mix', label: 'Mix', icon: Contrast },
        ] as const
      ).map((t) => {
        const Icon = t.icon;
        const active = theme === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTheme(t.id)}
            title={`${t.label} Theme`}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
              active ? 'bg-sky-500 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {!compact && <span>{t.label}</span>}
          </button>
        );
      })}
    </div>
  );

  const shellContent = (
    <div className={`${themeClass} app-shell flex ${useMobileLayout ? 'flex-col' : 'flex-col lg:flex-row'} transition-colors duration-200 overflow-x-hidden`}>
      {/* DESKTOP SIDEBAR (only when NOT in mobile layout) */}
      {!useMobileLayout && (
        <aside
          className="w-64 shrink-0 flex flex-col border-r"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--sidebar-text)',
          }}
        >
          <div className="px-4 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500 via-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-sky-500/20">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display font-extrabold tracking-tight text-sm leading-tight">
                  BuildIQ<span className="text-amber-400">.</span>Procure
                </div>
                <div className="text-[10px] font-medium tracking-wide uppercase" style={{ color: 'var(--sidebar-muted)' }}>
                  BRD-PROC-2026-01
                </div>
              </div>
            </div>
          </div>

          <nav className="p-2.5 flex flex-col gap-1 flex-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer relative"
                  style={{
                    background: active ? 'var(--sidebar-active-bg)' : 'transparent',
                    color: active ? 'var(--sidebar-active-text)' : 'var(--sidebar-text)',
                    borderLeft: active ? '3px solid var(--accent-primary)' : '3px solid transparent',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-tight truncate">{item.label}</div>
                    <div className="text-[10px] truncate opacity-65">{item.sub}</div>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="p-4 m-3 rounded-xl border" style={{ borderColor: 'var(--border-subtle)', background: 'rgba(148,163,184,0.06)' }}>
            <div className="flex items-center gap-2 text-xs font-semibold mb-2">
              <Database className="h-3.5 w-3.5 text-sky-400" />
              <span>Reconciled Star Schema</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <div style={{ color: 'var(--sidebar-muted)' }}>Total Rows</div>
                <div className="font-mono-num font-semibold">{ct.recordsTotal.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div style={{ color: 'var(--sidebar-muted)' }}>PO Spend</div>
                <div className="font-mono-num font-semibold">{formatCr(ct.poSpendCr)}</div>
              </div>
              <div>
                <div style={{ color: 'var(--sidebar-muted)' }}>Projects / Vendors</div>
                <div className="font-mono-num font-semibold">{ct.projectCount} / {ct.vendorCount}</div>
              </div>
              <div>
                <div style={{ color: 'var(--sidebar-muted)' }}>Window</div>
                <div className="font-mono-num font-semibold">2024–2026</div>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOP HEADER (Desktop vs Mobile Adaptive) */}
        {!useMobileLayout ? (
          <header
            className="sticky top-0 z-30 backdrop-blur-md border-b px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-topbar)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--topbar-text)',
            }}
          >
            {renderFiltersControls(false)}

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={onStartVideoDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow hover:opacity-95 transition cursor-pointer"
                title="Play AI Video Presentation with Automated Filter Walkthrough"
              >
                <Film className="h-3.5 w-3.5" />
                Video Brief
              </button>
              <button
                onClick={onOpenVoice}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow hover:opacity-95 transition cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
                Speak with AI
              </button>
              {renderViewSwitcher(false)}
              {renderThemeSwitcher(false)}
            </div>
          </header>
        ) : (
          <header
            className="sticky top-0 z-30 backdrop-blur-md border-b px-3 py-2.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-topbar)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--topbar-text)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Open Navigation Menu"
                  className="p-2 rounded-xl border cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'rgba(148,163,184,0.08)' }}
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-sm leading-tight truncate">
                    BuildIQ<span className="text-amber-400">.</span>Procure
                  </div>
                  <div className="text-[10px] truncate opacity-75">
                    {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                    activeFilterCount > 0 ? 'bg-sky-500/20 text-sky-400 border-sky-500/40' : ''
                  }`}
                  style={activeFilterCount === 0 ? { borderColor: 'var(--border-strong)' } : undefined}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{activeFilterCount > 0 ? `(${activeFilterCount})` : 'Filter'}</span>
                  {mobileFiltersOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
                {renderViewSwitcher(true)}
                {renderThemeSwitcher(true)}
              </div>
            </div>

            {/* Expandable Mobile Filters Sheet */}
            {mobileFiltersOpen && (
              <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                {renderFiltersControls(true)}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={onStartVideoDemo}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-rose-500 text-white cursor-pointer"
                  >
                    <Film className="h-3.5 w-3.5" /> Video Brief
                  </button>
                  <button
                    onClick={onOpenVoice}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-500 to-indigo-500 text-white cursor-pointer"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" /> Speak AI
                  </button>
                </div>
              </div>
            )}
          </header>
        )}

        {/* SLIDE-OVER MOBILE NAVIGATION DRAWER */}
        {useMobileLayout && mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div
              className="relative z-10 w-72 max-w-[85vw] h-full flex flex-col border-r overflow-y-auto"
              style={{
                backgroundColor: 'var(--bg-sidebar)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--sidebar-text)',
              }}
            >
              <div className="px-4 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-sm">BuildIQ.Procure</div>
                    <div className="text-[10px] opacity-70">All 9 Dashboard Views</div>
                  </div>
                </div>
                <button
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close Menu"
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="p-2.5 flex flex-col gap-1 flex-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileDrawerOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition cursor-pointer"
                      style={{
                        background: active ? 'var(--sidebar-active-bg)' : 'transparent',
                        color: active ? 'var(--sidebar-active-text)' : 'var(--sidebar-text)',
                        borderLeft: active ? '3px solid var(--accent-primary)' : '3px solid transparent',
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{item.label}</div>
                        <div className="text-[10px] opacity-65 truncate">{item.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </nav>

              <div className="p-3 m-3 rounded-xl border text-[11px] space-y-1.5" style={{ borderColor: 'var(--border-subtle)', background: 'rgba(148,163,184,0.06)' }}>
                <div className="font-semibold flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-sky-400" /> Star Schema Baseline
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--sidebar-muted)' }}>Rows / Spend:</span>
                  <span className="font-mono-num font-bold">{ct.recordsTotal.toLocaleString('en-IN')} / {formatCr(ct.poSpendCr)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Live Manual/Auto Presentation Spotlight Banner on Dashboard */}
        {presentingBanner && (
          <div className="mx-3 sm:mx-6 mt-3 rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-sky-500/15 via-indigo-500/15 to-amber-500/15 border border-sky-400/40 flex flex-wrap items-center justify-between gap-2 text-xs presenter-spotlight">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping" />
              <span className="font-display font-bold text-sky-500">
                LIVE • Slide {presentingBanner.sceneNum}/{presentingBanner.totalScenes}
              </span>
              <span className="font-semibold">{presentingBanner.title}</span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {presentingBanner.subtitle}
            </span>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-3 sm:p-6 pb-24 max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        {/* MOBILE BOTTOM NAVIGATION BAR */}
        {useMobileLayout && (
          <nav
            className="sticky bottom-0 z-30 border-t px-1 py-1.5 grid grid-cols-5 gap-0.5 backdrop-blur-md"
            style={{
              backgroundColor: 'var(--bg-topbar)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--topbar-text)',
            }}
            aria-label="Mobile Bottom Navigation"
          >
            {[
              NAV_ITEMS[0],
              NAV_ITEMS[1],
              NAV_ITEMS[2],
              NAV_ITEMS[3],
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                    active ? 'text-sky-400 bg-sky-500/15' : 'opacity-75'
                  }`}
                >
                  <Icon className="h-4 w-4 mb-0.5" />
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              );
            })}
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                !['overview', 'spend', 'vendors', 'finance'].includes(activeTab) ? 'text-sky-400 bg-sky-500/15' : 'opacity-75'
              }`}
            >
              <Menu className="h-4 w-4 mb-0.5" />
              <span>More</span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );

  if (useDesktopPhoneFrame) {
    return (
      <div className="mobile-frame-outer">
        <div className="mobile-frame">{shellContent}</div>
      </div>
    );
  }

  return shellContent;
};
