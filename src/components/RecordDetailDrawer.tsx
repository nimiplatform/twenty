import {
  Building2,
  CheckCircle2,
  Circle,
  FileText,
  PanelRightClose,
  Plus,
  Target,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  computeWeightedOpportunityValue,
  formatCurrency,
  getOpportunityProbability,
  getPersonFullName,
} from '../crm/metrics';
import {
  OPPORTUNITY_STAGES,
  STAGE_MAP,
  type Company,
  type CrmNote,
  type CrmTask,
  type Opportunity,
  type OpportunityStage,
  type Person,
  type SelectedRecord,
  type TaskPriority,
  type TaskStatus,
  type TwentyWorkspace,
} from '../crm/types';

export interface RecordDetailDrawerProps {
  readonly selected: SelectedRecord | null;
  readonly workspace: TwentyWorkspace;
  readonly onClose: () => void;
  readonly onSelectRecord: (record: SelectedRecord) => void;
  readonly onUpdateOpportunity: (id: string, patch: Partial<Opportunity>) => void;
  readonly onUpdatePerson: (id: string, patch: Partial<Person>) => void;
  readonly onUpdateCompany: (id: string, patch: Partial<Company>) => void;
  readonly onUpdateTask: (id: string, patch: Partial<CrmTask>) => void;
  readonly onAddLinkedNote: (input: {
    readonly title: string;
    readonly body: string;
    readonly companyId: string | null;
    readonly personId: string | null;
    readonly opportunityId: string | null;
  }) => void;
  readonly onAddLinkedTask: (input: {
    readonly title: string;
    readonly priority: TaskPriority;
    readonly dueAt: string;
    readonly companyId: string | null;
    readonly personId: string | null;
    readonly opportunityId: string | null;
  }) => void;
  readonly onToggleTaskStatus: (taskId: string) => void;
  readonly onDeleteRecord: (record: SelectedRecord) => void;
}

export function RecordDetailDrawer({
  selected,
  workspace,
  onClose,
  onSelectRecord,
  onUpdateOpportunity,
  onUpdatePerson,
  onUpdateCompany,
  onUpdateTask,
  onAddLinkedNote,
  onAddLinkedTask,
  onToggleTaskStatus,
  onDeleteRecord,
}: RecordDetailDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'fields' | 'notes' | 'tasks'>('fields');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  useEffect(() => {
    setDrawerTab('fields');
    setNewNoteTitle('');
    setNewNoteBody('');
    setNewTaskTitle('');
  }, [selected?.kind, selected?.id]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.activeElement?.tagName.toUpperCase() === 'NIMI-SHELL') return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, onClose]);

  if (!selected) return null;

  const opp =
    selected.kind === 'opportunity'
      ? workspace.opportunities.find((o) => o.id === selected.id)
      : undefined;
  const person =
    selected.kind === 'person'
      ? workspace.people.find((p) => p.id === selected.id)
      : undefined;
  const company =
    selected.kind === 'company'
      ? workspace.companies.find((c) => c.id === selected.id)
      : undefined;
  const task =
    selected.kind === 'task'
      ? workspace.tasks.find((t) => t.id === selected.id)
      : undefined;

  if (!opp && !person && !company && !task) return null;

  const title = opp
    ? opp.name
    : person
      ? getPersonFullName(person)
      : company
        ? company.name
        : task!.title;

  const kindLabel =
    selected.kind === 'opportunity'
      ? 'Opportunity'
      : selected.kind === 'person'
        ? 'Person'
        : selected.kind === 'company'
          ? 'Company'
          : 'Task';

  // Linked notes & tasks for the active entity
  const relationIds = {
    companyId: opp?.companyId ?? person?.companyId ?? company?.id ?? task?.companyId ?? null,
    personId: opp?.pointOfContactId ?? person?.id ?? task?.personId ?? null,
    opportunityId: opp?.id ?? task?.opportunityId ?? null,
  };

  const linkedNotes: readonly CrmNote[] = workspace.notes.filter((note) => {
    if (selected.kind === 'opportunity') return note.opportunityId === selected.id;
    if (selected.kind === 'person') return note.personId === selected.id;
    if (selected.kind === 'company') return note.companyId === selected.id;
    return (
      (task?.opportunityId && note.opportunityId === task.opportunityId) ||
      (task?.companyId && note.companyId === task.companyId)
    );
  });

  const linkedTasks: readonly CrmTask[] = workspace.tasks.filter((t) => {
    if (selected.kind === 'opportunity') return t.opportunityId === selected.id;
    if (selected.kind === 'person') return t.personId === selected.id;
    if (selected.kind === 'company') return t.companyId === selected.id;
    return t.id === selected.id;
  });

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
    onAddLinkedNote({
      title: newNoteTitle.trim() || `Note on ${title}`,
      body: newNoteBody.trim(),
      ...relationIds,
    });
    setNewNoteTitle('');
    setNewNoteBody('');
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddLinkedTask({
      title: newTaskTitle.trim(),
      priority: 'medium',
      dueAt: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
      ...relationIds,
    });
    setNewTaskTitle('');
  };

  return (
    <aside
      role="dialog"
      aria-label={`${kindLabel} details: ${title}`}
      data-testid="twenty-record-drawer"
      className="flex h-full w-full max-w-[440px] shrink-0 flex-col border-l border-[var(--t-border-medium)] bg-[var(--t-bg-primary)]"
    >
      {/* Top 48px Header (Twenty Side Panel Pattern: collapse button on left) */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--t-border-light)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record detail panel"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
          >
            <PanelRightClose className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
            {kindLabel}
          </span>
          <span className="text-[var(--t-font-light)]">/</span>
          <h2 className="truncate text-[13px] font-semibold text-[var(--t-font-primary)]">
            {title}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onDeleteRecord(selected)}
          aria-label={`Delete ${kindLabel.toLowerCase()}`}
          title={`Delete ${kindLabel.toLowerCase()}`}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--t-font-tertiary)] hover:bg-[var(--t-danger-soft)] hover:text-[var(--t-danger)]"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex shrink-0 border-b border-[var(--t-border-light)] px-4">
        {(
          [
            { id: 'fields', label: 'Fields & Relations' },
            { id: 'notes', label: `Notes (${linkedNotes.length})` },
            ...(selected.kind !== 'task'
              ? [{ id: 'tasks' as const, label: `Tasks (${linkedTasks.length})` }]
              : []),
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDrawerTab(tab.id)}
            className={`border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
              drawerTab === tab.id
                ? 'border-[var(--t-accent)] text-[var(--t-font-primary)]'
                : 'border-transparent text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Drawer Content */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {drawerTab === 'fields' && opp && (
          <div className="space-y-4">
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Opportunity Name
                </span>
                <input
                  type="text"
                  value={opp.name}
                  onChange={(e) => onUpdateOpportunity(opp.id, { name: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[13px] font-medium focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Amount (USD)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={opp.amount}
                    onChange={(e) =>
                      onUpdateOpportunity(opp.id, {
                        amount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[13px] focus:border-[var(--t-accent)] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Stage
                  </span>
                  <select
                    value={opp.stage}
                    onChange={(e) => {
                      const nextStage = e.target.value as OpportunityStage;
                      onUpdateOpportunity(opp.id, {
                        stage: nextStage,
                        probability: STAGE_MAP[nextStage].probability,
                      });
                    }}
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                  >
                    {OPPORTUNITY_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({Math.round(s.probability * 100)}%)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                    Target Close Date
                  </span>
                  <input
                    type="date"
                    value={opp.closeDate}
                    onChange={(e) =>
                      onUpdateOpportunity(opp.id, { closeDate: e.target.value })
                    }
                    className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                  />
                </label>

                <div className="rounded-md border border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-2.5 py-1.5">
                  <div className="text-[10px] font-medium text-[var(--t-font-tertiary)]">
                    Weighted Value ({Math.round(getOpportunityProbability(opp) * 100)}%)
                  </div>
                  <div className="font-mono text-[13px] font-semibold text-[var(--t-accent)]">
                    {formatCurrency(computeWeightedOpportunityValue(opp))}
                  </div>
                </div>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Company
                </span>
                <select
                  value={opp.companyId ?? ''}
                  onChange={(e) =>
                    onUpdateOpportunity(opp.id, {
                      companyId: e.target.value || null,
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {workspace.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Point of Contact
                </span>
                <select
                  value={opp.pointOfContactId ?? ''}
                  onChange={(e) =>
                    onUpdateOpportunity(opp.id, {
                      pointOfContactId: e.target.value || null,
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {workspace.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPersonFullName(p)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Next Step
                </span>
                <textarea
                  rows={2}
                  value={opp.nextStep}
                  onChange={(e) =>
                    onUpdateOpportunity(opp.id, { nextStep: e.target.value })
                  }
                  className="w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
            </div>

            {/* Related Records Jump Chips */}
            <div className="border-t border-[var(--t-border-light)] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                Related Records
              </div>
              <div className="flex flex-wrap gap-2">
                {opp.companyId &&
                  workspace.companies.find((c) => c.id === opp.companyId) && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectRecord({ kind: 'company', id: opp.companyId! })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 py-1 text-[12px] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#16a34a]" />
                      <span>
                        {workspace.companies.find((c) => c.id === opp.companyId)?.name}
                      </span>
                    </button>
                  )}
                {opp.pointOfContactId &&
                  workspace.people.find((p) => p.id === opp.pointOfContactId) && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectRecord({ kind: 'person', id: opp.pointOfContactId! })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 py-1 text-[12px] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                    >
                      <User className="h-3.5 w-3.5 text-[#2563eb]" />
                      <span>
                        {getPersonFullName(
                          workspace.people.find((p) => p.id === opp.pointOfContactId)!,
                        )}
                      </span>
                    </button>
                  )}
              </div>
            </div>
          </div>
        )}

        {drawerTab === 'fields' && person && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  First Name
                </span>
                <input
                  type="text"
                  value={person.firstName}
                  onChange={(e) => onUpdatePerson(person.id, { firstName: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[13px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Last Name
                </span>
                <input
                  type="text"
                  value={person.lastName}
                  onChange={(e) => onUpdatePerson(person.id, { lastName: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[13px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Email
              </span>
              <input
                type="email"
                value={person.email}
                onChange={(e) => onUpdatePerson(person.id, { email: e.target.value })}
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Role / Job Title
                </span>
                <input
                  type="text"
                  value={person.jobTitle}
                  onChange={(e) => onUpdatePerson(person.id, { jobTitle: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  City
                </span>
                <input
                  type="text"
                  value={person.city}
                  onChange={(e) => onUpdatePerson(person.id, { city: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Company
              </span>
              <select
                value={person.companyId ?? ''}
                onChange={(e) =>
                  onUpdatePerson(person.id, { companyId: e.target.value || null })
                }
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              >
                <option value="">Independent</option>
                {workspace.companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Tags (comma-separated)
              </span>
              <input
                type="text"
                value={person.tags.join(', ')}
                onChange={(e) =>
                  onUpdatePerson(person.id, {
                    tags: e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  })
                }
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
            </label>

            {/* Linked Opportunities */}
            <div className="border-t border-[var(--t-border-light)] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                Linked Opportunities
              </div>
              <div className="space-y-1.5">
                {workspace.opportunities
                  .filter((o) => o.pointOfContactId === person.id)
                  .map((linkedOpp) => (
                    <button
                      key={linkedOpp.id}
                      type="button"
                      onClick={() =>
                        onSelectRecord({ kind: 'opportunity', id: linkedOpp.id })
                      }
                      className="flex w-full items-center justify-between rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 py-2 text-left text-[12px] hover:border-[var(--t-accent-border)]"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <Target className="h-3.5 w-3.5 text-[#dc2626]" />
                        {linkedOpp.name}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--t-font-secondary)]">
                        {formatCurrency(linkedOpp.amount)}
                      </span>
                    </button>
                  ))}
                {workspace.opportunities.filter((o) => o.pointOfContactId === person.id)
                  .length === 0 && (
                  <p className="text-[12px] text-[var(--t-font-tertiary)]">
                    No opportunities linked yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {drawerTab === 'fields' && company && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Company Name
              </span>
              <input
                type="text"
                value={company.name}
                onChange={(e) => onUpdateCompany(company.id, { name: e.target.value })}
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[13px] font-medium focus:border-[var(--t-accent)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Domain
                </span>
                <input
                  type="text"
                  value={company.domain}
                  onChange={(e) => onUpdateCompany(company.id, { domain: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  ARR (USD)
                </span>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={company.arr}
                  onChange={(e) =>
                    onUpdateCompany(company.id, {
                      arr: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Employees
                </span>
                <input
                  type="number"
                  min={0}
                  value={company.employees}
                  onChange={(e) =>
                    onUpdateCompany(company.id, {
                      employees: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 font-mono text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  City
                </span>
                <input
                  type="text"
                  value={company.city}
                  onChange={(e) => onUpdateCompany(company.id, { city: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </label>
            </div>

            {/* Linked People */}
            <div className="border-t border-[var(--t-border-light)] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                People ({workspace.people.filter((p) => p.companyId === company.id).length})
              </div>
              <div className="space-y-1.5">
                {workspace.people
                  .filter((p) => p.companyId === company.id)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectRecord({ kind: 'person', id: p.id })}
                      className="flex w-full items-center justify-between rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 py-2 text-left text-[12px] hover:border-[var(--t-accent-border)]"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <User className="h-3.5 w-3.5 text-[#2563eb]" />
                        {getPersonFullName(p)}
                      </span>
                      <span className="text-[11px] text-[var(--t-font-tertiary)]">
                        {p.jobTitle}
                      </span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Linked Opportunities */}
            <div className="border-t border-[var(--t-border-light)] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                Opportunities (
                {workspace.opportunities.filter((o) => o.companyId === company.id).length})
              </div>
              <div className="space-y-1.5">
                {workspace.opportunities
                  .filter((o) => o.companyId === company.id)
                  .map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onSelectRecord({ kind: 'opportunity', id: o.id })}
                      className="flex w-full items-center justify-between rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 py-2 text-left text-[12px] hover:border-[var(--t-accent-border)]"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <Target className="h-3.5 w-3.5 text-[#dc2626]" />
                        {o.name}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--t-font-secondary)]">
                        {formatCurrency(o.amount)} · {STAGE_MAP[o.stage].label}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}

        {drawerTab === 'fields' && task && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Task Title
              </span>
              <input
                type="text"
                value={task.title}
                onChange={(e) => onUpdateTask(task.id, { title: e.target.value })}
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[13px] font-medium focus:border-[var(--t-accent)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Status
                </span>
                <select
                  value={task.status}
                  onChange={(e) =>
                    onUpdateTask(task.id, { status: e.target.value as TaskStatus })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px]"
                >
                  <option value="todo">To do</option>
                  <option value="in_progress">In progress</option>
                  <option value="done">Done</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Priority
                </span>
                <select
                  value={task.priority}
                  onChange={(e) =>
                    onUpdateTask(task.id, { priority: e.target.value as TaskPriority })
                  }
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 text-[12px]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                  Due Date
                </span>
                <input
                  type="date"
                  value={task.dueAt}
                  onChange={(e) => onUpdateTask(task.id, { dueAt: e.target.value })}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 font-mono text-[11px]"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[var(--t-font-tertiary)]">
                Details
              </span>
              <textarea
                rows={4}
                value={task.body}
                onChange={(e) => onUpdateTask(task.id, { body: e.target.value })}
                className="w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
            </label>
          </div>
        )}

        {drawerTab === 'notes' && (
          <div className="space-y-4">
            <form
              onSubmit={handleSaveNote}
              className="space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3"
            >
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
              <textarea
                rows={3}
                value={newNoteBody}
                onChange={(e) => setNewNoteBody(e.target.value)}
                placeholder="Capture call notes or key decisions..."
                className="w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!newNoteTitle.trim() && !newNoteBody.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--t-accent)] px-3 py-1 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Note</span>
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {linkedNotes.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[var(--t-font-tertiary)]">
                  No timeline notes on this record yet.
                </p>
              ) : (
                linkedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--t-font-primary)]">
                        <FileText className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" />
                        {n.title}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--t-font-tertiary)]">
                        {n.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--t-font-secondary)]">
                      {n.body}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {drawerTab === 'tasks' && (
          <div className="space-y-4">
            <form onSubmit={handleSaveTask} className="flex gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="New follow-up task..."
                className="h-8 flex-1 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--t-accent)] px-3 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>

            <div className="space-y-1.5">
              {linkedTasks.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[var(--t-font-tertiary)]">
                  No tasks linked to this record.
                </p>
              ) : (
                linkedTasks.map((t) => {
                  const done = t.status === 'done';
                  return (
                    <div
                      key={t.id}
                      className="flex items-start gap-2.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTaskStatus(t.id)}
                        className="mt-0.5 text-[var(--t-font-tertiary)] hover:text-[var(--t-accent)]"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--t-success)]" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[12px] font-medium ${
                            done
                              ? 'text-[var(--t-font-tertiary)] line-through'
                              : 'text-[var(--t-font-primary)]'
                          }`}
                        >
                          {t.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[var(--t-font-tertiary)]">
                          Due {t.dueAt} · {t.priority}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
