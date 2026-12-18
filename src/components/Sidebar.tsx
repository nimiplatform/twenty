import {
  Building2,
  CheckSquare,
  Database,
  Monitor,
  Moon,
  Search,
  Sun,
  Target,
  Users,
} from 'lucide-react';
import type { ActiveView } from '../crm/types';
import { TwentyLogo } from './TwentyLogo';

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface SidebarProps {
  readonly workspaceName: string;
  readonly activeView: ActiveView;
  readonly counts: {
    readonly opportunities: number;
    readonly people: number;
    readonly companies: number;
    readonly tasksAndNotes: number;
  };
  readonly theme: ThemePreference;
  readonly onSelectView: (view: ActiveView) => void;
  readonly onOpenCommandPalette: () => void;
  readonly onOpenDataBackup: () => void;
  readonly onCycleTheme: () => void;
}

const NAV_ITEMS: readonly {
  readonly id: ActiveView;
  readonly label: string;
  readonly testId: string;
  readonly icon: typeof Target;
  readonly iconColor: string;
  readonly countKey: keyof SidebarProps['counts'];
}[] = [
  {
    id: 'opportunities',
    label: 'Opportunities',
    testId: 'twenty-nav-opportunities',
    icon: Target,
    iconColor: '#dc2626',
    countKey: 'opportunities',
  },
  {
    id: 'people',
    label: 'People',
    testId: 'twenty-nav-people',
    icon: Users,
    iconColor: '#2563eb',
    countKey: 'people',
  },
  {
    id: 'companies',
    label: 'Companies',
    testId: 'twenty-nav-companies',
    icon: Building2,
    iconColor: '#16a34a',
    countKey: 'companies',
  },
  {
    id: 'tasks',
    label: 'Tasks & Notes',
    testId: 'twenty-nav-tasks',
    icon: CheckSquare,
    iconColor: '#7c3aed',
    countKey: 'tasksAndNotes',
  },
];

export function Sidebar({
  workspaceName,
  activeView,
  counts,
  theme,
  onSelectView,
  onOpenCommandPalette,
  onOpenDataBackup,
  onCycleTheme,
}: SidebarProps) {
  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel =
    theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto';

  return (
    <aside
      aria-label="CRM Workspace Navigation"
      className="flex h-full w-[224px] shrink-0 flex-col bg-[var(--t-bg-tertiary)] px-2.5 py-2 select-none"
    >
      {/* Workspace Brand Row (48px aligned with page header) */}
      <div className="flex h-10 items-center justify-between px-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <TwentyLogo size={20} />
          <span className="truncate text-[13px] font-semibold text-[var(--t-font-primary)]">
            {workspaceName}
          </span>
        </div>
      </div>

      {/* Quick Search / Command Palette Trigger */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="mt-1 mb-3 flex h-8 w-full items-center justify-between rounded-md px-2 text-[12px] text-[var(--t-font-tertiary)] transition-colors hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
      >
        <span className="flex items-center gap-2">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search records</span>
        </span>
        <kbd className="rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-1 py-0.5 font-mono text-[10px] text-[var(--t-font-tertiary)]">
          ⌘K
        </kbd>
      </button>

      {/* Workspace Objects Navigation */}
      <div className="flex-1 space-y-0.5 overflow-y-auto">
        <div className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-[var(--t-font-tertiary)]">
          Workspace
        </div>
        <nav className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
                className={`flex h-8 w-full items-center justify-between rounded-md px-2 text-left text-[13px] transition-colors ${
                  active
                    ? 'bg-[var(--t-bg-quaternary)] font-medium text-[var(--t-font-primary)]'
                    : 'text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    className="h-4 w-4 shrink-0"
                    style={{ color: item.iconColor }}
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  {counts[item.countKey]}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Workspace Utilities (Local Portability + Theme) */}
      <div className="mt-2 space-y-0.5 border-t border-[var(--t-border-medium)] pt-2">
        <button
          type="button"
          data-testid="twenty-open-backup-btn"
          onClick={onOpenDataBackup}
          className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[12px] text-[var(--t-font-secondary)] transition-colors hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
        >
          <Database className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" aria-hidden="true" />
          <span>Import &amp; Backup</span>
        </button>
        <button
          type="button"
          onClick={onCycleTheme}
          title={`Appearance: ${themeLabel}`}
          className="flex h-8 w-full items-center justify-between rounded-md px-2 text-[12px] text-[var(--t-font-secondary)] transition-colors hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
        >
          <span className="flex items-center gap-2">
            <ThemeIcon className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" aria-hidden="true" />
            <span>Appearance</span>
          </span>
          <span className="text-[11px] text-[var(--t-font-tertiary)]">{themeLabel}</span>
        </button>
      </div>
    </aside>
  );
}
