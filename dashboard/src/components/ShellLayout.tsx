import React from 'react';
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
} from 'lucide-react';
import {
  DEFAULT_FILTERS,
  type GlobalFilters,
  type MonthFilter,
  type NavTab,
  type QuarterFilter,
  type ThemeMode,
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
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  onOpenVoice: () => void;
  onStartVideoDemo: () => void;
  presentingBanner?: { title: string; subtitle: string; sceneNum: number; totalScenes: number } | null;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Executive Command', sub: '16 BRD KPIs & Baseline', icon: LayoutDashboard },
  { id: 'spend', label: 'Spend & PPV Leakage', sub: 'Pareto & Rate Cards', icon: TrendingUp },
  { id: 'vendors', label: 'Vendor Scorecard', sub: '250 Suppliers & QA', icon: Award },
  { id: 'finance', label: 'AP Cash Flow & MSME', sub: 'Ageing, Retention & 3-Way', icon: Wallet },
  { id: 'risk', label: 'Projects, Monsoon & EHS', sub: '60 Sites & FR-08 Alerts', icon: ShieldAlert },
  { id: 'analytics', label: 'Advanced AI Studio', sub: 'ML Delay, What-If & Prices', icon: Sparkles },
  { id: 'brd', label: 'BRD & Roadmap', sub: 'FR-01–08 & 2027–29 Plan', icon: FileCheck2 },
  { id: 'brd-brief', label: 'BRD Brief', sub: 'Full Document Summary', icon: BookOpen },
  { id: 'data', label: 'Data Details', sub: '6-Table Schema & Dictionary', icon: Table2 },
];

export const ShellLayout: React.FC<ShellLayoutProps> = ({
  theme,
  setTheme,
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

  return (
    <div className={`${themeClass} app-shell flex flex-col lg:flex-row transition-colors duration-200`}>
      {/* Left Navigation Sidebar */}
      <aside
        className="w-full lg:w-64 shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--sidebar-text)',
        }}
      >
        {/* Brand Header */}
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

        {/* Navigation Links */}
        <nav className="p-2.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all shrink-0 lg:shrink cursor-pointer relative"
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

        {/* Dataset Control Totals Footer */}
        <div className="hidden lg:block p-4 m-3 rounded-xl border" style={{ borderColor: 'var(--border-subtle)', background: 'rgba(148,163,184,0.06)' }}>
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

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header
          className="sticky top-0 z-30 backdrop-blur-md border-b px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-topbar)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--topbar-text)',
          }}
        >
          {/* Global Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold mr-1" style={{ color: 'var(--topbar-muted)' }}>
              <Filter className="h-3.5 w-3.5" /> Slice:
            </span>

            <select
              aria-label="Filter by Year"
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value as GlobalFilters['year'] }))}
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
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
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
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
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <option value="ALL">All Months</option>
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <div
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 border text-xs"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
              title="Custom Date Range Filter (2024-01-01 to 2026-12-31)"
            >
              <span className="text-[11px] font-semibold opacity-70">Date:</span>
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
                className="bg-transparent text-xs font-mono-num outline-none cursor-pointer w-[112px]"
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
                className="bg-transparent text-xs font-mono-num outline-none cursor-pointer w-[112px]"
                style={{ colorScheme: theme === 'white' ? 'light' : 'dark' }}
              />
            </div>

            <select
              aria-label="Filter by Region"
              value={filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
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
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer max-w-[190px]"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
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
              className="text-xs font-medium rounded-lg px-2.5 py-1.5 border outline-none cursor-pointer"
              style={{
                backgroundColor: theme === 'white' ? '#f8fafc' : '#131d31',
                color: 'var(--topbar-text)',
                borderColor: 'var(--border-strong)',
              }}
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
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 font-medium cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>

          {/* Theme Switcher (Dark / White / Mix) + Quick Voice & Video Trigger */}
          <div className="flex items-center gap-2">
            <button
              onClick={onStartVideoDemo}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow hover:opacity-95 transition cursor-pointer"
              title="Play AI Video Presentation with Automated Filter Walkthrough"
            >
              <Film className="h-3.5 w-3.5" />
              Video Brief
            </button>
            <button
              onClick={onOpenVoice}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow hover:opacity-95 transition cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
              Speak with AI
            </button>

            <div
              className="inline-flex items-center p-1 rounded-xl border"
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
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-sky-500 text-white shadow-sm'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Live Manual/Auto Presentation Spotlight Banner on Dashboard */}
        {presentingBanner && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-2xl px-4 py-2.5 bg-gradient-to-r from-sky-500/15 via-indigo-500/15 to-amber-500/15 border border-sky-400/40 flex flex-wrap items-center justify-between gap-2 text-xs presenter-spotlight">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping" />
              <span className="font-display font-bold text-sky-500">
                LIVE PRESENTATION • Slide {presentingBanner.sceneNum}/{presentingBanner.totalScenes}
              </span>
              <span className="font-semibold">{presentingBanner.title}</span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {presentingBanner.subtitle} • Use ◀ / ▶ or drag the presentation bar anywhere
            </span>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 pb-24 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
