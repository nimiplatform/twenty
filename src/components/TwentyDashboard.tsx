import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckSquare,
  FileText,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { formatMicrosAmount, TwentyApiClient, TwentyApiError } from '../crm/api';
import type { TwentyConnectionInfo, TwentyLiveSnapshot } from '../crm/types';
import { TwentyLogo } from './TwentyLogo';

type CrmTab = 'companies' | 'people' | 'opportunities' | 'notes' | 'tasks';

interface TwentyDashboardProps {
  readonly connection: TwentyConnectionInfo;
  readonly snapshot: TwentyLiveSnapshot | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly transientNotice: string | null;
  readonly noteDraftTitle: string;
  readonly noteDraftBody: string;
  readonly onNoteDraftTitleChange: (value: string) => void;
  readonly onNoteDraftBodyChange: (value: string) => void;
  readonly onRefresh: () => Promise<void>;
  readonly onOpenAi: () => void;
  readonly onDisconnect: () => Promise<void>;
}

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export function TwentyDashboard({
  connection,
  snapshot,
  loading,
  error,
  transientNotice,
  noteDraftTitle,
  noteDraftBody,
  onNoteDraftTitleChange,
  onNoteDraftBodyChange,
  onRefresh,
  onOpenAi,
  onDisconnect,
}: TwentyDashboardProps) {
  const client = useMemo(
    () => new TwentyApiClient({ proxyBaseUrl: connection.proxyBaseUrl }),
    [connection.proxyBaseUrl],
  );

  const [tab, setTab] = useState<CrmTab>('companies');
  const [query, setQuery] = useState('');
  const [logMode, setLogMode] = useState<'none' | 'note' | 'task'>('none');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueAt, setTaskDueAt] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationSuccess, setMutationSuccess] = useState<string | null>(null);

  const companyNameById = useMemo(
    () => new Map((snapshot?.companies ?? []).map((c) => [c.id, c.name])),
    [snapshot?.companies],
  );

  const needle = query.trim().toLowerCase();

  const filteredCompanies = useMemo(
    () =>
      (snapshot?.companies ?? []).filter(
        (c) =>
          !needle ||
          c.name.toLowerCase().includes(needle) ||
          c.domainUrl.toLowerCase().includes(needle) ||
          c.city.toLowerCase().includes(needle),
      ),
    [snapshot?.companies, needle],
  );

  const filteredPeople = useMemo(
    () =>
      (snapshot?.people ?? []).filter(
        (p) =>
          !needle ||
          p.fullName.toLowerCase().includes(needle) ||
          p.primaryEmail.toLowerCase().includes(needle) ||
          p.jobTitle.toLowerCase().includes(needle),
      ),
    [snapshot?.people, needle],
  );

  const filteredOpportunities = useMemo(
    () =>
      (snapshot?.opportunities ?? []).filter(
        (o) =>
          !needle ||
          o.name.toLowerCase().includes(needle) ||
          o.stage.toLowerCase().includes(needle),
      ),
    [snapshot?.opportunities, needle],
  );

  const filteredNotes = useMemo(
    () =>
      (snapshot?.notes ?? []).filter(
        (n) =>
          !needle ||
          n.title.toLowerCase().includes(needle) ||
          n.bodyMarkdown.toLowerCase().includes(needle),
      ),
    [snapshot?.notes, needle],
  );

  const filteredTasks = useMemo(
    () =>
      (snapshot?.tasks ?? []).filter(
        (t) =>
          !needle ||
          t.title.toLowerCase().includes(needle) ||
          t.status.toLowerCase().includes(needle),
      ),
    [snapshot?.tasks, needle],
  );

  const handleLogNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!noteDraftTitle.trim() || !confirmed) return;
    setBusy(true);
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const created = await client.createNote(
        { title: noteDraftTitle, markdown: noteDraftBody },
        true,
      );
      onNoteDraftTitleChange('');
      onNoteDraftBodyChange('');
      setConfirmed(false);
      setLogMode('none');
      setMutationSuccess(`Logged note "${created.title}" on Twenty CRM.`);
      await onRefresh();
    } catch (err) {
      setMutationError(
        err instanceof TwentyApiError
          ? `Twenty API error (${err.statusCode}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to log note.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!taskTitle.trim() || !confirmed) return;
    setBusy(true);
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const created = await client.createTask(
        { title: taskTitle, dueAt: taskDueAt || null },
        true,
      );
      setTaskTitle('');
      setTaskDueAt('');
      setConfirmed(false);
      setLogMode('none');
      setMutationSuccess(`Created task "${created.title}" on Twenty CRM.`);
      await onRefresh();
    } catch (err) {
      setMutationError(
        err instanceof TwentyApiError
          ? `Twenty API error (${err.statusCode}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to create task.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCycleTaskStatus = async (taskId: string, currentStatus: string) => {
    const idx = TASK_STATUSES.indexOf(currentStatus as (typeof TASK_STATUSES)[number]);
    const nextStatus = TASK_STATUSES[(idx + 1) % TASK_STATUSES.length]!;
    setBusy(true);
    setMutationError(null);
    try {
      await client.updateTaskStatus(taskId, nextStatus, true);
      setMutationSuccess(`Updated task status to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      style={{ backgroundColor: 'var(--t-bg-tertiary)', color: 'var(--t-font-primary)' }}
    >
      <header
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
        style={{ backgroundColor: 'var(--t-bg-primary)', borderColor: 'var(--t-border-medium)' }}
      >
        <div className="flex items-center gap-3">
          <TwentyLogo size={28} />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">{connection.label}</span>
              {connection.sessionOnly ? (
                <span
                  className="rounded px-2 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--t-warning-soft)',
                    color: 'var(--t-warning)',
                  }}
                >
                  Session-only key
                </span>
              ) : null}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--t-font-tertiary)' }}>
              {connection.serverOrigin} · In-memory PII protection active
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50"
            style={{ borderColor: 'var(--t-border-strong)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmed(false);
              setLogMode((m) => (m === 'note' ? 'none' : 'note'));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--t-border-strong)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Log Note
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmed(false);
              setLogMode((m) => (m === 'task' ? 'none' : 'task'));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--t-accent)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Log Task
          </button>
          <button
            type="button"
            onClick={onOpenAi}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--t-accent-soft)',
              borderColor: 'var(--t-accent-border)',
              color: 'var(--t-accent)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI CRM Brief
          </button>
          <button
            type="button"
            onClick={() => void onDisconnect()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--t-border-strong)', color: 'var(--t-danger)' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Disconnect
          </button>
        </div>
      </header>

      {transientNotice ? (
        <div
          className="border-b px-5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--t-warning-soft)',
            borderColor: 'var(--t-warning)',
          }}
        >
          {transientNotice}
        </div>
      ) : null}

      {error || mutationError ? (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--t-danger-soft)',
            borderColor: 'var(--t-danger)',
            color: 'var(--t-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{mutationError ?? error}</span>
        </div>
      ) : null}

      {mutationSuccess ? (
        <div
          className="border-b px-5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--t-success-soft)',
            borderColor: 'var(--t-success)',
            color: 'var(--t-success)',
          }}
        >
          {mutationSuccess}
        </div>
      ) : null}

      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5"
        style={{ backgroundColor: 'var(--t-bg-secondary)', borderColor: 'var(--t-border-light)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'companies', label: `Companies (${snapshot?.companies.length ?? 0})`, icon: Building2 },
              { id: 'people', label: `People (${snapshot?.people.length ?? 0})`, icon: Users },
              { id: 'opportunities', label: `Deals (${snapshot?.opportunities.length ?? 0})`, icon: Briefcase },
              { id: 'notes', label: `Notes (${snapshot?.notes.length ?? 0})`, icon: FileText },
              { id: 'tasks', label: `Tasks (${snapshot?.tasks.length ?? 0})`, icon: CheckSquare },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                style={
                  active
                    ? { backgroundColor: 'var(--t-accent-soft)', color: 'var(--t-accent)' }
                    : { color: 'var(--t-font-secondary)' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5"
            style={{ color: 'var(--t-font-tertiary)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search live CRM..."
            className="rounded-lg border py-1.5 pr-3 pl-8 text-xs outline-none"
            style={{
              backgroundColor: 'var(--t-bg-primary)',
              borderColor: 'var(--t-border-strong)',
            }}
          />
        </div>
      </div>

      {logMode === 'note' ? (
        <form
          onSubmit={(e) => void handleLogNote(e)}
          className="border-b px-5 py-4"
          style={{ backgroundColor: 'var(--t-bg-primary)', borderColor: 'var(--t-border-medium)' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Log Real CRM Note (POST /rest/notes)</span>
            <button type="button" onClick={() => setLogMode('none')} className="text-xs">
              Cancel
            </button>
          </div>
          <div className="space-y-2">
            <input
              type="text"
              required
              value={noteDraftTitle}
              onChange={(e) => onNoteDraftTitleChange(e.target.value)}
              placeholder="Note title"
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--t-border-strong)' }}
            />
            <textarea
              rows={2}
              value={noteDraftBody}
              onChange={(e) => onNoteDraftBodyChange(e.target.value)}
              placeholder="Call summary or meeting notes (Markdown)..."
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--t-border-strong)' }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Confirm saving note to {connection.serverOrigin}
              </label>
              <button
                type="submit"
                disabled={busy || !confirmed || !noteDraftTitle.trim()}
                className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--t-accent)' }}
              >
                {busy ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {logMode === 'task' ? (
        <form
          onSubmit={(e) => void handleLogTask(e)}
          className="border-b px-5 py-4"
          style={{ backgroundColor: 'var(--t-bg-primary)', borderColor: 'var(--t-border-medium)' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Log Real CRM Task (POST /rest/tasks)</span>
            <button type="button" onClick={() => setLogMode('none')} className="text-xs">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Follow-up task title"
              className="rounded-lg border px-3 py-1.5 text-xs outline-none sm:col-span-2"
              style={{ borderColor: 'var(--t-border-strong)' }}
            />
            <input
              type="date"
              value={taskDueAt}
              onChange={(e) => setTaskDueAt(e.target.value)}
              className="rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--t-border-strong)' }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Confirm creating task on {connection.serverOrigin}
            </label>
            <button
              type="submit"
              disabled={busy || !confirmed || !taskTitle.trim()}
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--t-accent)' }}
            >
              {busy ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      ) : null}

      <main className="min-h-0 flex-1 overflow-y-auto p-5">
        {tab === 'companies' ? (
          <div className="space-y-2">
            {filteredCompanies.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--t-bg-primary)',
                  borderColor: 'var(--t-border-medium)',
                }}
              >
                <div>
                  <div className="text-sm font-semibold">{c.name}</div>
                  <div className="text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                    {[c.domainUrl, c.city].filter(Boolean).join(' · ') || 'No domain/city'}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-medium">
                    {formatMicrosAmount(c.annualRevenueMicros, c.currencyCode)}
                  </div>
                  {c.employees !== null ? (
                    <div style={{ color: 'var(--t-font-tertiary)' }}>{c.employees} employees</div>
                  ) : null}
                </div>
              </div>
            ))}
            {!loading && filteredCompanies.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                No companies returned by Twenty CRM.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'people' ? (
          <div className="space-y-2">
            {filteredPeople.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--t-bg-primary)',
                  borderColor: 'var(--t-border-medium)',
                }}
              >
                <div>
                  <div className="text-sm font-semibold">{p.fullName}</div>
                  <div className="text-xs" style={{ color: 'var(--t-font-secondary)' }}>
                    {[p.jobTitle, p.companyId ? companyNameById.get(p.companyId) : null]
                      .filter(Boolean)
                      .join(' · ') || 'Contact'}
                  </div>
                </div>
                <div className="text-right text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                  {p.primaryEmail ? <div>{p.primaryEmail}</div> : null}
                  {p.primaryPhone ? <div>{p.primaryPhone}</div> : null}
                </div>
              </div>
            ))}
            {!loading && filteredPeople.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                No people returned by Twenty CRM.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'opportunities' ? (
          <div className="space-y-2">
            {filteredOpportunities.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--t-bg-primary)',
                  borderColor: 'var(--t-border-medium)',
                }}
              >
                <div>
                  <div className="text-sm font-semibold">{o.name}</div>
                  <div className="text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                    {o.companyId ? companyNameById.get(o.companyId) ?? 'Account' : 'No account'}
                    {o.closeDate ? ` · Close ${o.closeDate.slice(0, 10)}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className="rounded-full px-2.5 py-0.5 font-medium"
                    style={{
                      backgroundColor: 'var(--t-tag-blue-bg)',
                      color: 'var(--t-tag-blue-text)',
                    }}
                  >
                    {o.stage}
                  </span>
                  <span className="font-semibold">
                    {formatMicrosAmount(o.amountMicros, o.currencyCode)}
                  </span>
                </div>
              </div>
            ))}
            {!loading && filteredOpportunities.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                No opportunities returned by Twenty CRM.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'notes' ? (
          <div className="space-y-2">
            {filteredNotes.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--t-bg-primary)',
                  borderColor: 'var(--t-border-medium)',
                }}
              >
                <div className="text-sm font-semibold">{n.title}</div>
                {n.bodyMarkdown ? (
                  <p className="mt-1 whitespace-pre-wrap text-xs" style={{ color: 'var(--t-font-secondary)' }}>
                    {n.bodyMarkdown}
                  </p>
                ) : null}
              </div>
            ))}
            {!loading && filteredNotes.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                No notes returned by Twenty CRM.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'tasks' ? (
          <div className="space-y-2">
            {filteredTasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--t-bg-primary)',
                  borderColor: 'var(--t-border-medium)',
                }}
              >
                <div>
                  <div className="text-sm font-semibold">{t.title}</div>
                  {t.dueAt ? (
                    <div className="text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                      Due {t.dueAt.slice(0, 10)}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCycleTaskStatus(t.id, t.status)}
                  className="rounded-full px-2.5 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--t-tag-green-bg)',
                    color: 'var(--t-tag-green-text)',
                  }}
                >
                  {t.status}
                </button>
              </div>
            ))}
            {!loading && filteredTasks.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                No tasks returned by Twenty CRM.
              </p>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
