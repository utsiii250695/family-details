import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Shield,
  HeartPulse,
  LayoutGrid,
  PiggyBank,
  Landmark,
  Building2,
  FileBadge2,
  KeyRound,
  PhoneCall,
  ScrollText,
  AlertTriangle,
  Settings,
  Smartphone,
  FileScan,
  Archive,
  X,
} from 'lucide-react';
import { NavTab } from './Sidebar';
import { isRunningStandalone } from '../pwaInstall';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  openAlertsCount: number;
  archivedCount: number;
  onOpenInstallApp: () => void;
  onOpenScanner: () => void;
}

const PRIMARY_TABS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'members', label: 'Family', icon: Users },
  { id: 'insurance', label: 'Policies', icon: Shield },
  { id: 'health', label: 'Health', icon: HeartPulse },
];

const MORE_TABS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
  { id: 'fds', label: 'Fixed Deposits', icon: PiggyBank, color: 'bg-emerald-50 text-emerald-700' },
  { id: 'banking', label: 'Banking & PPF', icon: Landmark, color: 'bg-sky-50 text-sky-700' },
  { id: 'properties', label: 'Properties', icon: Building2, color: 'bg-indigo-50 text-indigo-700' },
  { id: 'documents', label: 'IDs & Cards', icon: FileBadge2, color: 'bg-violet-50 text-violet-700' },
  { id: 'lockers', label: 'Lockers & Gas', icon: KeyRound, color: 'bg-amber-50 text-amber-700' },
  { id: 'contacts', label: 'Contacts', icon: PhoneCall, color: 'bg-teal-50 text-teal-700' },
  { id: 'wills', label: 'Wills & Estate', icon: ScrollText, color: 'bg-indigo-50 text-indigo-700' },
  { id: 'alerts', label: 'Alerts & Audit', icon: AlertTriangle, color: 'bg-rose-50 text-rose-700' },
  { id: 'sync', label: 'Sheet Sync', icon: Settings, color: 'bg-slate-100 text-slate-700' },
  { id: 'archive', label: 'Archive Data', icon: Archive, color: 'bg-slate-100 text-slate-600' },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelect,
  openAlertsCount,
  archivedCount,
  onOpenInstallApp,
  onOpenScanner,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const standalone = isRunningStandalone();
  const isMoreActive = MORE_TABS.some((t) => t.id === activeTab);

  const handleSelect = (tab: NavTab) => {
    onSelect(tab);
    setMoreOpen(false);
  };

  return (
    <>
      {/* Slide-Up "More" Bottom Sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMoreOpen(false)}
          />
          <div className="relative z-10 bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 px-5 pt-4 pb-safe">
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-3" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">All Vault Sections</h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pb-3">
              {MORE_TABS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{item.label}</div>
                      {item.id === 'alerts' && openAlertsCount > 0 && (
                        <div className="text-[10px] font-semibold text-rose-600">
                          {openAlertsCount} open
                        </div>
                      )}
                      {item.id === 'archive' && archivedCount > 0 && (
                        <div className="text-[10px] font-medium text-slate-400">
                          {archivedCount} archived
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenScanner();
              }}
              className="w-full mb-2.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileScan className="w-4 h-4" />
              Fetch Data from PDF / JPG
            </button>
            {!standalone && (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenInstallApp();
                }}
                className="w-full mb-3 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                Install Family Vault App
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fixed Bottom Tab Bar (Mobile Only) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-5 h-15">
          {PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              isMoreActive || moreOpen ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <div className="relative">
              <LayoutGrid className={`w-5 h-5 ${isMoreActive || moreOpen ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              {openAlertsCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {openAlertsCount}
                </span>
              )}
            </div>
            <span className={`text-[10px] ${isMoreActive || moreOpen ? 'font-bold' : 'font-medium'}`}>More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
