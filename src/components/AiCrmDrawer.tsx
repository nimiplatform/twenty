import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FilePlus2,
  PanelRightClose,
  Sparkles,
  Square,
  Target,
  User,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCurrency } from '../crm/metrics';
import {
  STAGE_MAP,
  type TwentyWorkspace,
} from '../crm/types';
import {
  SAMPLE_CALL_NOTES,
  SLOT_CRM_ANALYST,
  streamExtractCrmRecords,
  streamPipelineHealth,
  type ExtractedCrmBundle,
} from '../nimi/crm-analyst';

export type AiCrmTab = 'extract' | 'pipeline';

export interface AiCrmDrawerProps {
  readonly open: boolean;
  readonly workspace: TwentyWorkspace;
  readonly onClose: () => void;
  readonly onSaveExtracted: (bundle: ExtractedCrmBundle) => {
    readonly summary: string;
    readonly opportunityId: string | null;
  };
  readonly onInspectOpportunity?: (id: string) => void;
}

export function AiCrmDrawer({
  open,
  workspace,
  onClose,
  onSaveExtracted,
  onInspectOpportunity,
}: AiCrmDrawerProps) {
  const [tab, setTab] = useState<AiCrmTab>('extract');

  // Mode 1: Call / Email Notes -> CRM Extractor
  const [notesInput, setNotesInput] = useState('');
  const [extractBusy, setExtractBusy] = useState(false);
  const [extractRawStream, setExtractRawStream] = useState('');
  const [extracted, setExtracted] = useState<ExtractedCrmBundle | null>(null);
  const [savedNotice, setSavedNotice] = useState<{
    readonly text: string;
    readonly opportunityId: string | null;
  } | null>(null);

  // Mode 2: Pipeline Health & Follow-up Drafter
  const [focusOppId, setFocusOppId] = useState<string>('');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [healthBusy, setHealthBusy] = useState(false);
  const [healthOutput, setHealthOutput] = useState('');
  const [copied, setCopied] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const anyBusy = extractBusy || healthBusy;

  const openOpportunities = useMemo(
    () => workspace.opportunities.filter((o) => STAGE_MAP[o.stage].isOpen),
    [workspace.opportunities],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.activeElement?.tagName.toUpperCase() === 'NIMI-SHELL') return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const stopActive = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  if (!open) return null;

  const handleExtract = async () => {
    if (!notesInput.trim()) {
      setErrorMessage('Paste discovery call or email notes first.');
      return;
    }
    stopActive();
    const controller = new AbortController();
    abortRef.current = controller;
    setExtractBusy(true);
    setErrorMessage('');
    setSavedNotice(null);
    setExtractRawStream('');
    setExtracted(null);

    const outcome = await streamExtractCrmRecords({
      rawNotes: notesInput,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => setExtractRawStream(accumulated),
    });

    if (abortRef.current === controller) abortRef.current = null;
    setExtractBusy(false);

    if (outcome.status === 'connection-required' || outcome.status === 'cancelled') {
      return;
    }
    if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
      return;
    }
    setExtracted(outcome.extracted);
  };

  const handleSaveToCrm = () => {
    if (!extracted) return;
    const result = onSaveExtracted(extracted);
    setSavedNotice({
      text: result.summary,
      opportunityId: result.opportunityId,
    });
    setExtracted(null);
    setNotesInput('');
  };

  const handleAnalyzePipeline = async () => {
    stopActive();
    const controller = new AbortController();
    abortRef.current = controller;
    setHealthBusy(true);
    setErrorMessage('');
    setHealthOutput('');
    setCopied(false);

    const outcome = await streamPipelineHealth({
      workspace,
      focusOpportunityId: focusOppId || null,
      focusPrompt: focusPrompt.trim() || undefined,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => setHealthOutput(accumulated),
    });

    if (abortRef.current === controller) abortRef.current = null;
    setHealthBusy(false);

    if (outcome.status === 'connection-required' || outcome.status === 'cancelled') {
      return;
    }
    if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
      return;
    }
    setHealthOutput(outcome.analysis);
  };

  const handleCopyAnalysis = async () => {
    if (!healthOutput) return;
    try {
      await navigator.clipboard.writeText(healthOutput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="twenty-ai-drawer-title"
        data-testid="twenty-ai-drawer"
        className="flex h-full w-full max-w-[540px] flex-col border-l border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] shadow-2xl"
      >
        {/* Top 48px Header with the ONLY <nimi-model-pill> mount in the app */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--t-border-light)] px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopActive();
                onClose();
              }}
              aria-label="Close AI CRM Assistant"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
            >
              <PanelRightClose className="h-4 w-4" aria-hidden="true" />
            </button>
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--t-accent)]" aria-hidden="true" />
            <h2
              id="twenty-ai-drawer-title"
              className="truncate text-[13px] font-semibold text-[var(--t-font-primary)]"
            >
              AI CRM Assistant
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <nimi-model-pill slot-id={SLOT_CRM_ANALYST} />
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex shrink-0 border-b border-[var(--t-border-light)] px-4">
          <button
            type="button"
            onClick={() => {
              setErrorMessage('');
              setTab('extract');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
              tab === 'extract'
                ? 'border-[var(--t-accent)] text-[var(--t-font-primary)]'
                : 'border-transparent text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Notes → CRM Extractor</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMessage('');
              setTab('pipeline');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
              tab === 'pipeline'
                ? 'border-[var(--t-accent)] text-[var(--t-font-primary)]'
                : 'border-transparent text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pipeline Health &amp; Follow-up</span>
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
          <p className="rounded-md border border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-3 py-2 text-[11px] text-[var(--t-font-tertiary)]">
            AI actions run on demand through your connected Nimi Runtime model (
            <span className="font-mono">crm_analyst</span>). Review extracted records and
            drafted emails before saving or sending.
          </p>

          {errorMessage && (
            <div
              role="alert"
              data-testid="twenty-ai-error"
              className="rounded-md border border-[var(--t-danger)]/35 bg-[var(--t-danger-soft)] px-3 py-2 font-medium text-[var(--t-danger)]"
            >
              {errorMessage}
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--t-success)]/35 bg-[var(--t-success-soft)] px-3 py-2 text-[var(--t-success)]">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{savedNotice.text}</span>
              </span>
              {savedNotice.opportunityId && onInspectOpportunity && (
                <button
                  type="button"
                  onClick={() => {
                    onInspectOpportunity(savedNotice.opportunityId!);
                    onClose();
                  }}
                  className="shrink-0 rounded border border-[var(--t-success)]/40 px-2 py-0.5 text-[11px] font-semibold hover:bg-[var(--t-bg-primary)]"
                >
                  Open Deal
                </button>
              )}
            </div>
          )}

          {tab === 'extract' && (
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="twenty-ai-notes-input"
                    className="text-[12px] font-medium text-[var(--t-font-secondary)]"
                  >
                    Discovery call or email notes
                  </label>
                  <button
                    type="button"
                    data-testid="twenty-ai-sample-btn"
                    onClick={() => {
                      setNotesInput(SAMPLE_CALL_NOTES);
                      setErrorMessage('');
                      setSavedNotice(null);
                    }}
                    className="rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--t-font-secondary)] hover:border-[var(--t-accent-border)] hover:text-[var(--t-accent)]"
                  >
                    Load sample note
                  </button>
                </div>

                <textarea
                  id="twenty-ai-notes-input"
                  data-testid="twenty-ai-input"
                  rows={4}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Met Elena Park, VP Engineering at Nimbus Robotics (nimbus.ai). Exploring 40-seat Enterprise rollout worth $48,000 ARR, target close Jan 2027. Follow up with security questionnaire."
                  className="w-full rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3 text-[12px] leading-relaxed focus:border-[var(--t-accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="twenty-ai-extract-btn"
                  disabled={anyBusy || !notesInput.trim()}
                  onClick={handleExtract}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--t-accent)] px-3.5 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-45"
                >
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {extractBusy ? 'Extracting CRM records...' : 'Extract Records & Deal'}
                  </span>
                </button>

                {extractBusy && (
                  <button
                    type="button"
                    onClick={stopActive}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--t-danger)]/40 bg-[var(--t-danger-soft)] px-3 text-[12px] font-medium text-[var(--t-danger)]"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              {extractBusy && extractRawStream && (
                <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3 font-mono text-[11px] text-[var(--t-font-secondary)]">
                  {extractRawStream}
                </pre>
              )}

              {extracted && (
                <div
                  data-testid="twenty-ai-preview"
                  className="space-y-3 rounded-lg border border-[var(--t-accent-border)] bg-[var(--t-bg-secondary)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-accent)]">
                        Extracted CRM Records
                      </div>
                      <p className="text-[11px] text-[var(--t-font-tertiary)]">
                        Ready to link and commit to your local Twenty workspace.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="twenty-ai-save-btn"
                      onClick={handleSaveToCrm}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[var(--t-accent)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--t-accent-hover)]"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save to CRM</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {extracted.company && (
                      <div className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                          <Building2 className="h-3.5 w-3.5 text-[#16a34a]" />
                          <span>Company</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[var(--t-font-primary)]">
                            {extracted.company.name}
                          </span>
                          {extracted.company.domain && (
                            <span className="font-mono text-[11px] text-[var(--t-font-secondary)]">
                              {extracted.company.domain}
                            </span>
                          )}
                        </div>
                        {extracted.company.arr > 0 && (
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--t-font-tertiary)]">
                            Est. ARR {formatCurrency(extracted.company.arr)}
                            {extracted.company.industry ? ` · ${extracted.company.industry}` : ''}
                          </div>
                        )}
                      </div>
                    )}

                    {extracted.person && (
                      <div className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                          <User className="h-3.5 w-3.5 text-[#2563eb]" />
                          <span>Person</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[var(--t-font-primary)]">
                            {extracted.person.firstName} {extracted.person.lastName}
                          </span>
                          {extracted.person.jobTitle && (
                            <span className="text-[11px] text-[var(--t-font-secondary)]">
                              {extracted.person.jobTitle}
                            </span>
                          )}
                        </div>
                        {extracted.person.email && (
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--t-font-tertiary)]">
                            {extracted.person.email}
                          </div>
                        )}
                      </div>
                    )}

                    {extracted.opportunity && (
                      <div className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                            <Target className="h-3.5 w-3.5 text-[#dc2626]" />
                            <span>Opportunity</span>
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: STAGE_MAP[extracted.opportunity.stage].pillBg,
                              color: STAGE_MAP[extracted.opportunity.stage].pillText,
                            }}
                          >
                            {STAGE_MAP[extracted.opportunity.stage].label}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[var(--t-font-primary)]">
                            {extracted.opportunity.name}
                          </span>
                          <span className="font-mono text-[13px] font-semibold text-[var(--t-accent)]">
                            {formatCurrency(extracted.opportunity.amount)}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[var(--t-font-tertiary)]">
                          Target close {extracted.opportunity.closeDate}
                        </div>
                      </div>
                    )}

                    {extracted.task && (
                      <div className="rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] p-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--t-font-tertiary)]">
                          <span>Follow-up Task</span>
                          <span className="font-mono">Due {extracted.task.dueAt}</span>
                        </div>
                        <div className="mt-1 text-[12px] font-medium text-[var(--t-font-primary)]">
                          {extracted.task.title}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'pipeline' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="twenty-ai-opp-select"
                  className="mb-1 block text-[12px] font-medium text-[var(--t-font-secondary)]"
                >
                  Scope ({openOpportunities.length} open opportunities)
                </label>
                <select
                  id="twenty-ai-opp-select"
                  value={focusOppId}
                  onChange={(e) => setFocusOppId(e.target.value)}
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px]"
                >
                  <option value="">Entire Active Pipeline (all open deals &amp; stale alerts)</option>
                  {openOpportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} — {formatCurrency(o.amount)} ({STAGE_MAP[o.stage].label})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="twenty-ai-focus"
                  className="mb-1 block text-[12px] font-medium text-[var(--t-font-secondary)]"
                >
                  Optional focus or email tone
                </label>
                <input
                  id="twenty-ai-focus"
                  type="text"
                  value={focusPrompt}
                  onChange={(e) => setFocusPrompt(e.target.value)}
                  placeholder="Flag stalled proposals and draft a warm re-engagement note for Harborline Bio"
                  className="h-8 w-full rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2.5 text-[12px] focus:border-[var(--t-accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={anyBusy || openOpportunities.length === 0}
                  onClick={handleAnalyzePipeline}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--t-accent)] px-3.5 text-[12px] font-medium text-white hover:bg-[var(--t-accent-hover)] disabled:opacity-45"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {healthBusy
                      ? 'Analyzing pipeline...'
                      : 'Analyze Pipeline & Draft Follow-ups'}
                  </span>
                </button>
                {healthBusy && (
                  <button
                    type="button"
                    onClick={stopActive}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--t-danger)]/40 bg-[var(--t-danger-soft)] px-3 text-[12px] font-medium text-[var(--t-danger)]"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              {healthOutput && (
                <div className="space-y-2 rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-accent)]">
                      Pipeline Brief &amp; Follow-up Drafts
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAnalysis}
                      className="inline-flex items-center gap-1 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-2 py-1 text-[11px] font-medium hover:border-[var(--t-accent-border)]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--t-success)]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-md border border-[var(--t-border-light)] bg-[var(--t-bg-primary)] p-3 text-[12px] leading-relaxed text-[var(--t-font-primary)]">
                    {healthOutput}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
