import {
  Building2,
  Calendar,
  CheckCircle2,
  Circle,
  FileText,
  Plus,
  Target,
  Trash2,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getPersonFullName } from '../crm/metrics';
import type {
  Company,
  CrmNote,
  CrmTask,
  Opportunity,
  Person,
  SelectedRecord,
  TaskPriority,
  TaskStatus,
} from '../crm/types';

export interface TasksNotesViewProps {
  readonly tasks: readonly CrmTask[];
  readonly notes: readonly CrmNote[];
  readonly companies: readonly Company[];
  readonly people: readonly Person[];
  readonly opportunities: readonly Opportunity[];
  readonly searchQuery: string;
  readonly onToggleTaskStatus: (taskId: string) => void;
  readonly onSelectRecord: (record: SelectedRecord) => void;
  readonly onAddTask: (input: {
    readonly title: string;
    readonly priority: TaskPriority;
    readonly dueAt: string;
    readonly companyId: string | null;
    readonly personId: string | null;
    readonly opportunityId: string | null;
  }) => void;
  readonly onAddNote: (input: {
    readonly title: string;
    readonly body: string;
    readonly companyId: string | null;
    readonly personId: string | null;
    readonly opportunityId: string | null;
  }) => void;
  readonly onDeleteNote: (noteId: string) => void;
}

const PRIORITY_STYLE: Record<TaskPriority, { bg: string; text: string; label: string }> = {
  high: { bg: 'var(--t-tag-red-bg)', text: 'var(--t-tag-red-text)', label: 'High' },
  medium: { bg: 'var(--t-tag-amber-bg)', text: 'var(--t-tag-amber-text)', label: 'Medium' },
  low: { bg: 'var(--t-tag-gray-bg)', text: 'var(--t-tag-gray-text)', label: 'Low' },
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};

export function TasksNotesView({
  tasks,
  notes,
  companies,
  people,
  opportunities,
  searchQuery,
  onToggleTaskStatus,
  onSelectRecord,
  onAddTask,
  onAddNote,
  onDeleteNote,
}: TasksNotesViewProps) {
  const [subTab, setSubTab] = useState<'tasks' | 'notes'>('tasks');
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | 'done'>('all');

  // Inline quick task composer
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueAt, setTaskDueAt] = useState(() =>
    new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
  );
  const [taskOppId, setTaskOppId] = useState<string>('');

  // Inline quick note composer
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteOppId, setNoteOppId] = useState<string>('');

  const companyById = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies],
  );
  const personById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people],
  );
  const oppById = useMemo(
    () => new Map(opportunities.map((o) => [o.id, o])),
    [opportunities],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter === 'open' && task.status === 'done') return false;
      if (statusFilter === 'done' && task.status !== 'done') return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.body.toLowerCase().includes(q) ||
        (task.companyId && companyById.get(task.companyId)?.name.toLowerCase().includes(q)) ||
        (task.opportunityId && oppById.get(task.opportunityId)?.name.toLowerCase().includes(q))
      );
    });
  }, [tasks, statusFilter, searchQuery, companyById, oppById]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((note) => {
      return (
        note.title.toLowerCase().includes(q) ||
        note.body.toLowerCase().includes(q) ||
        (note.companyId && companyById.get(note.companyId)?.name.toLowerCase().includes(q)) ||
        (note.opportunityId && oppById.get(note.opportunityId)?.name.toLowerCase().includes(q))
      );
    });
  }, [notes, searchQuery, companyById, oppById]);

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const opp = taskOppId ? oppById.get(taskOppId) : undefined;
    onAddTask({
      title: taskTitle.trim(),
      priority: taskPriority,
      dueAt: taskDueAt,
      opportunityId: opp?.id ?? null,
      companyId: opp?.companyId ?? null,
      personId: opp?.pointOfContactId ?? null,
    });
    setTaskTitle('');
  };

  const handleQuickAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    const opp = noteOppId ? oppById.get(noteOppId) : undefined;
    onAddNote({
      title: noteTitle.trim() || 'CRM Note',
      body: noteBody.trim(),
      opportunityId: opp?.id ?? null,
      companyId: opp?.companyId ?? null,
      personId: opp?.pointOfContactId ?? null,
    });
    setNoteTitle('');
    setNoteBody('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Sub-navigation bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-5 py-2">
        <div className="inline-flex rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`rounded px-3 py-1 text-[12px] font-medium transition-colors ${
              subTab === 'tasks'
                ? 'bg-[var(--t-bg-quaternary)] text-[var(--t-font-primary)]'
                : 'text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            Tasks ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={`rounded px-3 py-1 text-[12px] font-medium transition-colors ${
              subTab === 'notes'
                ? 'bg-[var(--t-bg-quaternary)] text-[var(--t-font-primary)]'
                : 'text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            Notes ({notes.length})
          </button>
        </div>

        {subTab === 'tasks' && (
          <div className="flex items-center gap-1">
            {(['all', 'open', 'done'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                  statusFilter === f
                    ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)]'
                    : 'text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'tasks' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-5">
          {/* Quick Add Task Bar */}
          <form
            onSubmit={handleQuickAddTask}
            className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-2.5"
          >
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a follow-up task..."
              aria-label="New task title"
              className="min-w-[200px] flex-1 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2.5 py-1.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
            />
            <select
              aria-label="Link task to opportunity"
              value={taskOppId}
              onChange={(e) => setTaskOppId(e.target.value)}
              className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2 py-1.5 text-[12px]"
            >
              <option value="">No linked deal</option>
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Task priority"
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
              className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2 py-1.5 text-[12px]"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <input
              type="date"
              aria-label="Task due date"
              value={taskDueAt}
              onChange={(e) => setTaskDueAt(e.target.value)}
              className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2 py-1.5 font-mono text-[12px]"
            />
            <button
              type="submit"
              disabled={!taskTitle.trim()}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--t-accent)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Task</span>
            </button>
          </form>

          {/* Task List */}
          <div className="divide-y divide-[var(--t-border-light)] rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)]">
            {filteredTasks.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-[var(--t-font-tertiary)]">
                No tasks match this filter.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const company = task.companyId ? companyById.get(task.companyId) : undefined;
                const person = task.personId ? personById.get(task.personId) : undefined;
                const opp = task.opportunityId ? oppById.get(task.opportunityId) : undefined;
                const pStyle = PRIORITY_STYLE[task.priority];
                const isDone = task.status === 'done';

                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--t-bg-hover)]"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTaskStatus(task.id)}
                      aria-label={isDone ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
                      className="mt-0.5 shrink-0 text-[var(--t-font-tertiary)] hover:text-[var(--t-accent)]"
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--t-success)]" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>

                    <div
                      className="min-w-0 flex-1 cursor-pointer"
                      onClick={() => onSelectRecord({ kind: 'task', id: task.id })}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[13px] font-medium ${
                            isDone
                              ? 'text-[var(--t-font-tertiary)] line-through'
                              : 'text-[var(--t-font-primary)]'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: pStyle.bg, color: pStyle.text }}
                        >
                          {pStyle.label}
                        </span>
                        <span className="rounded bg-[var(--t-bg-secondary)] px-1.5 py-0.5 text-[10px] text-[var(--t-font-tertiary)]">
                          {STATUS_LABEL[task.status]}
                        </span>
                      </div>

                      {task.body && (
                        <p className="mt-1 text-[12px] text-[var(--t-font-secondary)]">
                          {task.body}
                        </p>
                      )}

                      <div
                        className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {task.dueAt && (
                          <span className="inline-flex items-center gap-1 font-mono text-[var(--t-font-tertiary)]">
                            <Calendar className="h-3 w-3" />
                            Due {task.dueAt}
                          </span>
                        )}
                        {opp && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'opportunity', id: opp.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 py-0.5 text-[var(--t-font-secondary)] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                          >
                            <Target className="h-3 w-3 text-[#dc2626]" />
                            {opp.name}
                          </button>
                        )}
                        {company && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'company', id: company.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 py-0.5 text-[var(--t-font-secondary)] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                          >
                            <Building2 className="h-3 w-3 text-[#16a34a]" />
                            {company.name}
                          </button>
                        )}
                        {person && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'person', id: person.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 py-0.5 text-[var(--t-font-secondary)] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                          >
                            <User className="h-3 w-3 text-[#2563eb]" />
                            {getPersonFullName(person)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-5">
          {/* Quick Add Note Composer */}
          <form
            onSubmit={handleQuickAddNote}
            className="mb-4 space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title (e.g. Security architecture call)"
                className="min-w-[200px] flex-1 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2.5 py-1.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
              />
              <select
                aria-label="Link note to opportunity"
                value={noteOppId}
                onChange={(e) => setNoteOppId(e.target.value)}
                className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2 py-1.5 text-[12px]"
              >
                <option value="">No linked deal</option>
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Write meeting notes, next steps, or customer context..."
              className="w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!noteTitle.trim() && !noteBody.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--t-accent)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Note</span>
              </button>
            </div>
          </form>

          {/* Notes Grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredNotes.length === 0 ? (
              <div className="col-span-full rounded-lg border border-[var(--t-border-medium)] px-4 py-8 text-center text-[12px] text-[var(--t-font-tertiary)]">
                No notes yet.
              </div>
            ) : (
              filteredNotes.map((note) => {
                const company = note.companyId ? companyById.get(note.companyId) : undefined;
                const person = note.personId ? personById.get(note.personId) : undefined;
                const opp = note.opportunityId ? oppById.get(note.opportunityId) : undefined;

                return (
                  <article
                    key={note.id}
                    className="flex flex-col justify-between rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" />
                          <h3 className="text-[13px] font-semibold text-[var(--t-font-primary)]">
                            {note.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label={`Delete note ${note.title}`}
                          className="rounded p-1 text-[var(--t-font-light)] hover:bg-[var(--t-danger-soft)] hover:text-[var(--t-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--t-font-secondary)]">
                        {note.body}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--t-border-light)] pt-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {opp && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'opportunity', id: opp.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-1.5 py-0.5 text-[var(--t-font-secondary)] hover:text-[var(--t-accent)]"
                          >
                            <Target className="h-3 w-3 text-[#dc2626]" />
                            {opp.name}
                          </button>
                        )}
                        {company && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'company', id: company.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-1.5 py-0.5 text-[var(--t-font-secondary)] hover:text-[var(--t-accent)]"
                          >
                            <Building2 className="h-3 w-3 text-[#16a34a]" />
                            {company.name}
                          </button>
                        )}
                        {person && (
                          <button
                            type="button"
                            onClick={() => onSelectRecord({ kind: 'person', id: person.id })}
                            className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-1.5 py-0.5 text-[var(--t-font-secondary)] hover:text-[var(--t-accent)]"
                          >
                            <User className="h-3 w-3 text-[#2563eb]" />
                            {getPersonFullName(person)}
                          </button>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-[var(--t-font-tertiary)]">
                        {note.createdAt.slice(0, 10)}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
