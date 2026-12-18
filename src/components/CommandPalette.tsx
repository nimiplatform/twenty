import { Building2, CheckSquare, Search, Target, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatCurrency, getPersonFullName } from '../crm/metrics';
import {
  STAGE_MAP,
  type ActiveView,
  type SelectedRecord,
  type TwentyWorkspace,
} from '../crm/types';

export interface CommandPaletteProps {
  readonly open: boolean;
  readonly workspace: TwentyWorkspace;
  readonly onClose: () => void;
  readonly onNavigateView: (view: ActiveView) => void;
  readonly onSelectRecord: (record: SelectedRecord) => void;
}

export function CommandPalette({
  open,
  workspace,
  onClose,
  onNavigateView,
  onSelectRecord,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const opps = workspace.opportunities
      .filter((o) => !q || o.name.toLowerCase().includes(q))
      .slice(0, 5);
    const people = workspace.people
      .filter(
        (p) =>
          !q ||
          getPersonFullName(p).toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q),
      )
      .slice(0, 5);
    const companies = workspace.companies
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.domain.toLowerCase().includes(q),
      )
      .slice(0, 5);
    const tasks = workspace.tasks
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .slice(0, 4);
    return { opps, people, companies, tasks };
  }, [query, workspace]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--t-border-light)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--t-font-tertiary)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any opportunity, person, company, or task..."
            className="flex-1 bg-transparent text-[13px] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--t-border-medium)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--t-font-tertiary)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] space-y-3 overflow-y-auto p-2 text-[12px]">
          {results.opps.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
                Opportunities
              </div>
              {results.opps.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    onNavigateView('opportunities');
                    onSelectRecord({ kind: 'opportunity', id: o.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-[var(--t-bg-hover)]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Target className="h-3.5 w-3.5 text-[#dc2626]" />
                    <span>{o.name}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--t-font-tertiary)]">
                    {formatCurrency(o.amount)} · {STAGE_MAP[o.stage].label}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.people.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
                People
              </div>
              {results.people.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onNavigateView('people');
                    onSelectRecord({ kind: 'person', id: p.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-[var(--t-bg-hover)]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <User className="h-3.5 w-3.5 text-[#2563eb]" />
                    <span>{getPersonFullName(p)}</span>
                  </span>
                  <span className="text-[11px] text-[var(--t-font-tertiary)]">
                    {p.jobTitle || p.email}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.companies.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
                Companies
              </div>
              {results.companies.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onNavigateView('companies');
                    onSelectRecord({ kind: 'company', id: c.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-[var(--t-bg-hover)]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Building2 className="h-3.5 w-3.5 text-[#16a34a]" />
                    <span>{c.name}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--t-font-tertiary)]">
                    {c.domain}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.tasks.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
                Tasks
              </div>
              {results.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onNavigateView('tasks');
                    onSelectRecord({ kind: 'task', id: t.id });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-[var(--t-bg-hover)]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <CheckSquare className="h-3.5 w-3.5 text-[#7c3aed]" />
                    <span>{t.title}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--t-font-tertiary)]">
                    Due {t.dueAt}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.opps.length === 0 &&
            results.people.length === 0 &&
            results.companies.length === 0 &&
            results.tasks.length === 0 && (
              <div className="py-6 text-center text-[var(--t-font-tertiary)]">
                No matching records for &ldquo;{query}&rdquo;.
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
