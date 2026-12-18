import {
  Building2,
  CheckSquare,
  Plus,
  Search,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiCrmDrawer } from './components/AiCrmDrawer';
import { CommandPalette } from './components/CommandPalette';
import { CompaniesView } from './components/CompaniesView';
import { CreateRecordModal } from './components/CreateRecordModal';
import { DataBackupModal } from './components/DataBackupModal';
import { OpportunitiesView } from './components/OpportunitiesView';
import { PeopleView } from './components/PeopleView';
import { RecordDetailDrawer } from './components/RecordDetailDrawer';
import { Sidebar, type ThemePreference } from './components/Sidebar';
import { TasksNotesView } from './components/TasksNotesView';
import {
  computePipelineMetrics,
  formatCompactCurrency,
  getStageProbability,
  transitionOpportunityStage,
} from './crm/metrics';
import { loadWorkspace, resetWorkspace, saveWorkspace } from './crm/storage';
import {
  createCrmId,
  type ActiveView,
  type Company,
  type CrmNote,
  type CrmTask,
  type Opportunity,
  type OpportunityStage,
  type Person,
  type RecordKind,
  type SelectedRecord,
  type TaskPriority,
  type TwentyWorkspace,
} from './crm/types';
import {
  applyExtractedCrmRecords,
  type ExtractedCrmBundle,
} from './nimi/crm-analyst';
import { attachTwentyCrmProvider } from './nimi/crm-provider';
import { startPassiveNimiLifecycleObserver } from './nimi/runtime';

const THEME_STORAGE_KEY = 'twenty.nimi.theme.v1';

function loadThemePreference(): ThemePreference {
  if (typeof window === 'undefined' || !window.localStorage) return 'auto';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'auto'
    ? stored
    : 'auto';
}

export function App() {
  const [workspace, setWorkspace] = useState<TwentyWorkspace>(() => loadWorkspace());
  const [activeView, setActiveView] = useState<ActiveView>('opportunities');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<SelectedRecord | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [createModal, setCreateModal] = useState<{
    readonly open: boolean;
    readonly kind: RecordKind;
    readonly initialStage?: OpportunityStage;
  }>({ open: false, kind: 'opportunity' });
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());

  const workspaceRef = useRef<TwentyWorkspace>(workspace);
  workspaceRef.current = workspace;

  // Persist workspace to localStorage
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  // Apply theme preference cleanly (surface_tone: auto by default)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (theme === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Passive Nimi lifecycle observer + cross-app CRM integration provider.
  // Never calls requireNimiRuntime() on startup and NEVER clears local workspace on disconnect.
  useEffect(() => {
    const stopLifecycle = startPassiveNimiLifecycleObserver();
    const stopProvider = attachTwentyCrmProvider({
      readWorkspace: () => workspaceRef.current,
    });
    return () => {
      stopLifecycle();
      stopProvider();
    };
  }, []);

  // Global ⌘K / Ctrl+K shortcut for Twenty command palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pipelineMetrics = useMemo(
    () => computePipelineMetrics(workspace.opportunities),
    [workspace.opportunities],
  );

  const handleMoveStage = useCallback(
    (opportunityId: string, nextStage: OpportunityStage) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        opportunities: transitionOpportunityStage(
          prev.opportunities,
          opportunityId,
          nextStage,
          nowIso,
        ),
        updatedAt: nowIso,
      }));
    },
    [],
  );

  const handleUpdateOpportunity = useCallback(
    (id: string, patch: Partial<Opportunity>) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === id ? { ...o, ...patch, lastActivityAt: nowIso, updatedAt: nowIso } : o,
        ),
        updatedAt: nowIso,
      }));
    },
    [],
  );

  const handleUpdatePerson = useCallback((id: string, patch: Partial<Person>) => {
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: nowIso } : p,
      ),
      updatedAt: nowIso,
    }));
  }, []);

  const handleUpdateCompany = useCallback((id: string, patch: Partial<Company>) => {
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      companies: prev.companies.map((c) =>
        c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c,
      ),
      updatedAt: nowIso,
    }));
  }, []);

  const handleUpdateTask = useCallback((id: string, patch: Partial<CrmTask>) => {
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: nowIso } : t,
      ),
      updatedAt: nowIso,
    }));
  }, []);

  const handleToggleTaskStatus = useCallback((taskId: string) => {
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: t.status === 'done' ? 'todo' : 'done', updatedAt: nowIso }
          : t,
      ),
      updatedAt: nowIso,
    }));
  }, []);

  const handleAddTask = useCallback(
    (input: {
      readonly title: string;
      readonly priority: TaskPriority;
      readonly dueAt: string;
      readonly companyId: string | null;
      readonly personId: string | null;
      readonly opportunityId: string | null;
    }) => {
      const nowIso = new Date().toISOString();
      const newTask: CrmTask = {
        id: createCrmId('tsk'),
        title: input.title,
        body: '',
        status: 'todo',
        priority: input.priority,
        dueAt: input.dueAt,
        assignee: 'Alex Rivera',
        companyId: input.companyId,
        personId: input.personId,
        opportunityId: input.opportunityId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setWorkspace((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
        updatedAt: nowIso,
      }));
    },
    [],
  );

  const handleAddNote = useCallback(
    (input: {
      readonly title: string;
      readonly body: string;
      readonly companyId: string | null;
      readonly personId: string | null;
      readonly opportunityId: string | null;
    }) => {
      const nowIso = new Date().toISOString();
      const newNote: CrmNote = {
        id: createCrmId('not'),
        title: input.title,
        body: input.body,
        author: 'Alex Rivera',
        companyId: input.companyId,
        personId: input.personId,
        opportunityId: input.opportunityId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setWorkspace((prev) => ({
        ...prev,
        notes: [newNote, ...prev.notes],
        updatedAt: nowIso,
      }));
    },
    [],
  );

  const handleDeleteNote = useCallback((noteId: string) => {
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
      updatedAt: nowIso,
    }));
  }, []);

  const handleDeleteRecord = useCallback((record: SelectedRecord) => {
    const nowIso = new Date().toISOString();
    setSelectedRecord(null);
    setWorkspace((prev) => {
      if (record.kind === 'opportunity') {
        return {
          ...prev,
          opportunities: prev.opportunities.filter((o) => o.id !== record.id),
          updatedAt: nowIso,
        };
      }
      if (record.kind === 'person') {
        return {
          ...prev,
          people: prev.people.filter((p) => p.id !== record.id),
          opportunities: prev.opportunities.map((o) =>
            o.pointOfContactId === record.id ? { ...o, pointOfContactId: null } : o,
          ),
          updatedAt: nowIso,
        };
      }
      if (record.kind === 'company') {
        return {
          ...prev,
          companies: prev.companies.filter((c) => c.id !== record.id),
          people: prev.people.map((p) =>
            p.companyId === record.id ? { ...p, companyId: null } : p,
          ),
          opportunities: prev.opportunities.map((o) =>
            o.companyId === record.id ? { ...o, companyId: null } : o,
          ),
          updatedAt: nowIso,
        };
      }
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== record.id),
        updatedAt: nowIso,
      };
    });
  }, []);

  const handleSaveExtracted = useCallback((bundle: ExtractedCrmBundle) => {
    const applied = applyExtractedCrmRecords(workspaceRef.current, bundle);
    setWorkspace(applied.workspace);
    return {
      summary: applied.summary,
      opportunityId: applied.opportunityId,
    };
  }, []);

  const currentCreateKind: RecordKind =
    activeView === 'opportunities'
      ? 'opportunity'
      : activeView === 'people'
        ? 'person'
        : activeView === 'companies'
          ? 'company'
          : 'task';

  const headerMeta =
    activeView === 'opportunities'
      ? { label: 'Opportunities', icon: Target, color: '#dc2626', cta: 'New opportunity' }
      : activeView === 'people'
        ? { label: 'People', icon: Users, color: '#2563eb', cta: 'New person' }
        : activeView === 'companies'
          ? { label: 'Companies', icon: Building2, color: '#16a34a', cta: 'New company' }
          : { label: 'Tasks & Notes', icon: CheckSquare, color: '#7c3aed', cta: 'New task' };

  const HeaderIcon = headerMeta.icon;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--t-bg-tertiary)] text-[var(--t-font-primary)]">
      {/* Left Navigation Sidebar */}
      <Sidebar
        workspaceName={workspace.workspaceName}
        activeView={activeView}
        counts={{
          opportunities: workspace.opportunities.length,
          people: workspace.people.length,
          companies: workspace.companies.length,
          tasksAndNotes: workspace.tasks.length + workspace.notes.length,
        }}
        theme={theme}
        onSelectView={(view) => {
          setActiveView(view);
          setSearchQuery('');
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenDataBackup={() => setBackupOpen(true)}
        onCycleTheme={() =>
          setTheme((prev) =>
            prev === 'auto' ? 'light' : prev === 'light' ? 'dark' : 'auto',
          )
        }
      />

      {/* Framed Main Workspace Surface (Authentic Twenty Pane on Gray Frame) */}
      <main className="flex min-w-0 flex-1 py-2 pr-2">
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)]">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* 48px Page Header */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--t-border-light)] px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <HeaderIcon
                  className="h-4 w-4 shrink-0"
                  style={{ color: headerMeta.color }}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <h1 className="truncate text-[14px] font-semibold text-[var(--t-font-primary)]">
                  {headerMeta.label}
                </h1>

                <span className="hidden h-4 w-px bg-[var(--t-border-medium)] sm:inline-block" />

                {/* Compact Pipeline Summary Counters */}
                <div className="hidden items-center gap-2 text-[11px] text-[var(--t-font-secondary)] sm:flex">
                  <span
                    data-testid="twenty-deal-count"
                    className="rounded-full bg-[var(--t-bg-secondary)] px-2 py-0.5 font-medium"
                  >
                    {pipelineMetrics.openCount} open / {pipelineMetrics.totalCount} deals
                  </span>
                  <span
                    data-testid="twenty-pipeline-value"
                    title={`Open Pipeline: ${formatCompactCurrency(pipelineMetrics.totalOpenValue)} · Weighted Forecast: ${formatCompactCurrency(pipelineMetrics.weightedForecast)}`}
                    className="rounded-full bg-[var(--t-accent-soft)] px-2 py-0.5 font-mono font-medium text-[var(--t-accent)]"
                  >
                    Weighted {formatCompactCurrency(pipelineMetrics.weightedForecast)}
                  </span>
                </div>
              </div>

              {/* Right Command Controls */}
              <div className="flex shrink-0 items-center gap-2">
                <div className="relative hidden md:block">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--t-font-tertiary)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Filter ${headerMeta.label.toLowerCase()}...`}
                    aria-label={`Filter ${headerMeta.label}`}
                    className="h-7 w-44 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] pr-2.5 pl-8 text-[12px] placeholder:text-[var(--t-font-light)] focus:border-[var(--t-accent)] focus:outline-none lg:w-56"
                  />
                </div>

                <button
                  type="button"
                  data-testid="twenty-open-ai-btn"
                  onClick={() => setAiDrawerOpen(true)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2.5 text-[12px] font-medium text-[var(--t-font-primary)] transition-colors hover:border-[var(--t-accent-border)] hover:bg-[var(--t-accent-soft)] hover:text-[var(--t-accent)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--t-accent)]" aria-hidden="true" />
                  <span>AI Assistant</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCreateModal({
                      open: true,
                      kind: currentCreateKind,
                      initialStage: 'incoming',
                    })
                  }
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--t-accent)] px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-[var(--t-accent-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{headerMeta.cta}</span>
                </button>
              </div>
            </header>

            {/* Active View Body */}
            <div className="min-h-0 flex-1 overflow-hidden">
              {activeView === 'opportunities' && (
                <OpportunitiesView
                  opportunities={workspace.opportunities}
                  companies={workspace.companies}
                  people={workspace.people}
                  searchQuery={searchQuery}
                  onSelectOpportunity={(id) =>
                    setSelectedRecord({ kind: 'opportunity', id })
                  }
                  onMoveStage={handleMoveStage}
                  onQuickAddInStage={(stage) =>
                    setCreateModal({
                      open: true,
                      kind: 'opportunity',
                      initialStage: stage,
                    })
                  }
                />
              )}

              {activeView === 'people' && (
                <PeopleView
                  people={workspace.people}
                  companies={workspace.companies}
                  opportunities={workspace.opportunities}
                  searchQuery={searchQuery}
                  onSelectPerson={(id) => setSelectedRecord({ kind: 'person', id })}
                  onSelectCompany={(id) => setSelectedRecord({ kind: 'company', id })}
                />
              )}

              {activeView === 'companies' && (
                <CompaniesView
                  companies={workspace.companies}
                  people={workspace.people}
                  opportunities={workspace.opportunities}
                  searchQuery={searchQuery}
                  onSelectCompany={(id) => setSelectedRecord({ kind: 'company', id })}
                />
              )}

              {activeView === 'tasks' && (
                <TasksNotesView
                  tasks={workspace.tasks}
                  notes={workspace.notes}
                  companies={workspace.companies}
                  people={workspace.people}
                  opportunities={workspace.opportunities}
                  searchQuery={searchQuery}
                  onToggleTaskStatus={handleToggleTaskStatus}
                  onSelectRecord={setSelectedRecord}
                  onAddTask={handleAddTask}
                  onAddNote={handleAddNote}
                  onDeleteNote={handleDeleteNote}
                />
              )}
            </div>
          </div>

          {/* Right-Hand Record Detail Slide-Over */}
          <RecordDetailDrawer
            selected={selectedRecord}
            workspace={workspace}
            onClose={() => setSelectedRecord(null)}
            onSelectRecord={setSelectedRecord}
            onUpdateOpportunity={handleUpdateOpportunity}
            onUpdatePerson={handleUpdatePerson}
            onUpdateCompany={handleUpdateCompany}
            onUpdateTask={handleUpdateTask}
            onAddLinkedNote={handleAddNote}
            onAddLinkedTask={handleAddTask}
            onToggleTaskStatus={handleToggleTaskStatus}
            onDeleteRecord={handleDeleteRecord}
          />
        </div>
      </main>

      {/* On-Demand AI CRM Assistant Drawer (<nimi-model-pill> mounted ONLY here) */}
      <AiCrmDrawer
        open={aiDrawerOpen}
        workspace={workspace}
        onClose={() => setAiDrawerOpen(false)}
        onSaveExtracted={handleSaveExtracted}
        onInspectOpportunity={(id) => {
          setActiveView('opportunities');
          setSelectedRecord({ kind: 'opportunity', id });
        }}
      />

      {/* Create Record Modal */}
      <CreateRecordModal
        open={createModal.open}
        kind={createModal.kind}
        initialStage={createModal.initialStage}
        companies={workspace.companies}
        people={workspace.people}
        onClose={() => setCreateModal((prev) => ({ ...prev, open: false }))}
        onCreateOpportunity={(input) => {
          const nowIso = new Date().toISOString();
          const created: Opportunity = {
            id: createCrmId('opp'),
            name: input.name,
            amount: input.amount,
            currency: 'USD',
            stage: input.stage,
            probability: getStageProbability(input.stage),
            closeDate: input.closeDate,
            companyId: input.companyId,
            pointOfContactId: input.pointOfContactId,
            owner: 'Alex Rivera',
            nextStep: input.nextStep,
            lastActivityAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setWorkspace((prev) => ({
            ...prev,
            opportunities: [created, ...prev.opportunities],
            updatedAt: nowIso,
          }));
          setSelectedRecord({ kind: 'opportunity', id: created.id });
        }}
        onCreatePerson={(input) => {
          const nowIso = new Date().toISOString();
          const created: Person = {
            id: createCrmId('per'),
            firstName: input.firstName,
            lastName: input.lastName,
            email: input.email,
            phone: '',
            jobTitle: input.jobTitle,
            city: input.city,
            companyId: input.companyId,
            tags: input.tags,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setWorkspace((prev) => ({
            ...prev,
            people: [created, ...prev.people],
            updatedAt: nowIso,
          }));
          setSelectedRecord({ kind: 'person', id: created.id });
        }}
        onCreateCompany={(input) => {
          const nowIso = new Date().toISOString();
          const created: Company = {
            id: createCrmId('cmp'),
            name: input.name,
            domain: input.domain,
            arr: input.arr,
            employees: input.employees,
            city: input.city,
            industry: input.industry,
            icp: input.icp,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setWorkspace((prev) => ({
            ...prev,
            companies: [created, ...prev.companies],
            updatedAt: nowIso,
          }));
          setSelectedRecord({ kind: 'company', id: created.id });
        }}
        onCreateTask={handleAddTask}
      />

      {/* Import, Export & Local JSON Backup Modal */}
      <DataBackupModal
        open={backupOpen}
        workspace={workspace}
        onClose={() => setBackupOpen(false)}
        onReplaceWorkspace={(next) => {
          setSelectedRecord(null);
          setWorkspace(next);
        }}
        onResetStarter={() => {
          setSelectedRecord(null);
          setWorkspace(resetWorkspace());
        }}
      />

      {/* Keyboard-first Command Palette (⌘K) */}
      <CommandPalette
        open={commandOpen}
        workspace={workspace}
        onClose={() => setCommandOpen(false)}
        onNavigateView={setActiveView}
        onSelectRecord={setSelectedRecord}
      />
    </div>
  );
}
