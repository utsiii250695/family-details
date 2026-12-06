import React from 'react';
import {
  LayoutDashboard,
  Users,
  Shield,
  PiggyBank,
  Landmark,
  Building2,
  HeartPulse,
  FileBadge2,
  KeyRound,
  PhoneCall,
  ScrollText,
  AlertTriangle,
  Settings,
  ShieldCheck,
  Smartphone,
  FileScan,
  Archive,
  X,
} from 'lucide-react';
import { isRunningStandalone } from '../pwaInstall';

export type NavTab =
  | 'overview'
  | 'members'
  | 'insurance'
  | 'fds'
  | 'banking'
  | 'properties'
  | 'health'
  | 'documents'
  | 'lockers'
  | 'contacts'
  | 'wills'
  | 'alerts'
  | 'sync'
  | 'archive';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  openAlertsCount: number;
  archivedCount: number;
  mode: 'live' | 'local';
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenInstallApp: () => void;
  onOpenScanner: () => void;
}

const NAV_GROUPS: {
  label: string;
  items: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: 'Command Center',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'members', label: 'Family Members', icon: Users },
      { id: 'alerts', label: 'Alerts & Audit', icon: AlertTriangle },
    ],
  },
  {
    label: 'Wealth & Policies',
    items: [
      { id: 'insurance', label: 'Life Insurance & YoY', icon: Shield },
      { id: 'fds', label: 'Fixed Deposits', icon: PiggyBank },
      { id: 'banking', label: 'Banking, PPF & Demat', icon: Landmark },
      { id: 'properties', label: 'Properties', icon: Building2 },
    ],
  },
  {
    label: 'Family & Essentials',
    items: [
      { id: 'health', label: 'Mediclaim & Health', icon: HeartPulse },
      { id: 'documents', label: 'IDs & Cards', icon: FileBadge2 },
      { id: 'lockers', label: 'Lockers & Utilities', icon: KeyRound },
      { id: 'contacts', label: 'Contacts', icon: PhoneCall },
      { id: 'wills', label: 'Wills & Estate', icon: ScrollText },
    ],
  },
  {
    label: 'Database',
    items: [
      { id: 'sync', label: 'Google Sheet Sync', icon: Settings },
      { id: 'archive', label: 'Archive Data', icon: Archive },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  openAlertsCount,
  archivedCount,
  mode,
  mobileOpen,
  onCloseMobile,
  onOpenInstallApp,
  onOpenScanner,
}) => {
  const standalone = isRunningStandalone();
  const navContent = (
    <div className="h-full flex flex-col bg-slate-900 text-slate-300 w-64 shrink-0 border-r border-slate-800">
      {/* Logo */}
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white leading-tight">Family Vault</div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {mode === 'live' ? 'Live Google Sheet' : 'Local Preview'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/50'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'alerts' && openAlertsCount > 0 && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {openAlertsCount}
                      </span>
                    )}
                    {item.id === 'archive' && archivedCount > 0 && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {archivedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Status & Actions */}
      <div className="p-4 border-t border-slate-800 space-y-2.5 text-[11px] text-slate-400">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenScanner();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
        >
          <FileScan className="w-3.5 h-3.5" />
          Fetch from PDF / JPG
        </button>
        {!standalone && (
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenInstallApp();
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Install App on Device
          </button>
        )}
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              mode === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span>{mode === 'live' ? 'Connected to Google Sheets' : 'Offline JSON Preview'}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};
