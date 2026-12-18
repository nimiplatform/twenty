import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  exportCompaniesCsv,
  exportOpportunitiesCsv,
  exportPeopleCsv,
  importPeopleFromCsv,
  parseWorkspaceBackupJson,
  serializeWorkspaceJson,
} from '../crm/csv';
import type { TwentyWorkspace } from '../crm/types';

export interface DataBackupModalProps {
  readonly open: boolean;
  readonly workspace: TwentyWorkspace;
  readonly onClose: () => void;
  readonly onReplaceWorkspace: (next: TwentyWorkspace) => void;
  readonly onResetStarter: () => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function DataBackupModal({
  open,
  workspace,
  onClose,
  onReplaceWorkspace,
  onResetStarter,
}: DataBackupModalProps) {
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const todayStamp = new Date().toISOString().slice(0, 10);

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage('');
    setStatusMessage('');
    try {
      const text = await file.text();
      const result = importPeopleFromCsv(workspace, text);
      if (result.importedPeople === 0) {
        setErrorMessage('No contact rows found in that CSV file.');
        return;
      }
      onReplaceWorkspace(result.workspace);
      setStatusMessage(
        `Imported ${result.importedPeople} contact${result.importedPeople > 1 ? 's' : ''}` +
          (result.createdCompanies > 0
            ? ` and created ${result.createdCompanies} new compan${result.createdCompanies > 1 ? 'ies' : 'y'}.`
            : '.'),
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to parse CSV.');
    }
  };

  const handleJsonFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage('');
    setStatusMessage('');
    try {
      const text = await file.text();
      const restored = parseWorkspaceBackupJson(text);
      onReplaceWorkspace(restored);
      setStatusMessage(
        `Restored backup: ${restored.companies.length} companies, ${restored.people.length} people, ${restored.opportunities.length} opportunities.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to restore JSON.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="twenty-backup-modal-title"
        className="w-full max-w-lg rounded-xl border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--t-border-light)] px-4 py-3">
          <h2 id="twenty-backup-modal-title" className="text-[14px] font-semibold">
            Import, Export &amp; Local Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--t-font-tertiary)] hover:bg-[var(--t-bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-[12px]">
          <p className="text-[var(--t-font-secondary)]">
            Your workspace is stored locally in this browser. Export clean CSV spreadsheets or
            download a full JSON snapshot anytime.
          </p>

          {statusMessage && (
            <div className="rounded-md border border-[var(--t-success)]/40 bg-[var(--t-success-soft)] px-3 py-2 font-medium text-[var(--t-success)]">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-[var(--t-danger)]/40 bg-[var(--t-danger-soft)] px-3 py-2 font-medium text-[var(--t-danger)]"
            >
              {errorMessage}
            </div>
          )}

          {/* CSV Exports */}
          <div className="space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
              Export CSV
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    `twenty-opportunities-${todayStamp}.csv`,
                    exportOpportunitiesCsv(workspace),
                    'text/csv;charset=utf-8',
                  );
                  setStatusMessage('Exported opportunities CSV.');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium hover:border-[var(--t-border-strong)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Opportunities ({workspace.opportunities.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    `twenty-people-${todayStamp}.csv`,
                    exportPeopleCsv(workspace),
                    'text/csv;charset=utf-8',
                  );
                  setStatusMessage('Exported people CSV.');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium hover:border-[var(--t-border-strong)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>People ({workspace.people.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    `twenty-companies-${todayStamp}.csv`,
                    exportCompaniesCsv(workspace),
                    'text/csv;charset=utf-8',
                  );
                  setStatusMessage('Exported companies CSV.');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium hover:border-[var(--t-border-strong)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Companies ({workspace.companies.length})</span>
              </button>
            </div>
          </div>

          {/* CSV Import */}
          <div className="space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
              Import Contacts CSV
            </div>
            <p className="text-[11px] text-[var(--t-font-tertiary)]">
              Headers supported: First Name, Last Name, Email, Job Title, Company, City, Tags.
            </p>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                void handleCsvFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium hover:border-[var(--t-accent-border)]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose Contacts CSV...</span>
            </button>
          </div>

          {/* JSON Backup & Restore */}
          <div className="space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-font-tertiary)]">
              Full Workspace JSON Snapshot
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    `twenty-backup-${todayStamp}.json`,
                    serializeWorkspaceJson(workspace),
                    'application/json;charset=utf-8',
                  );
                  setStatusMessage('Downloaded full JSON workspace backup.');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--t-accent)] px-3 font-medium text-white hover:bg-[var(--t-accent-hover)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download JSON Backup</span>
              </button>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleJsonFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium hover:border-[var(--t-border-strong)]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Restore JSON...</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetStarter();
                  setStatusMessage('Restored starter B2B workspace.');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3 font-medium text-[var(--t-font-secondary)] hover:border-[var(--t-danger)]/40 hover:text-[var(--t-danger)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Starter Data</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
