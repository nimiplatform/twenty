import { Send, Sparkles, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  CRM_ANALYST_SAFETY_NOTICE,
  CRM_QUICK_PROMPTS,
  streamCrmAdvice,
} from '../nimi/crm-analyst';
import { SLOT_CRM_ANALYST } from '../nimi/runtime';
import type { TwentyLiveSnapshot } from '../crm/types';

interface AiCrmDrawerProps {
  readonly open: boolean;
  readonly snapshot: TwentyLiveSnapshot | null;
  readonly serverOrigin: string | null;
  readonly sessionRevision: number;
  readonly onClose: () => void;
}

export function AiCrmDrawer({
  open,
  snapshot,
  serverOrigin,
  sessionRevision,
  onClose,
}: AiCrmDrawerProps) {
  const [prompt, setPrompt] = useState('');
  const [responseText, setResponseText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setResponseText('');
    setStatusMessage(null);
  }, [sessionRevision]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const runPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setStatusMessage(null);
    setResponseText('');

    const result = await streamCrmAdvice({
      prompt: trimmed,
      snapshot,
      serverOrigin,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => setResponseText(fullText),
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setStatusMessage('Connect Nimi PC in the top shell bar to run the AI CRM Assistant.');
    } else if (result.status === 'failed') {
      setStatusMessage(result.message);
    } else if (result.status === 'canceled') {
      setStatusMessage('AI request canceled.');
    }
  };

  return (
    <aside
      aria-label="AI CRM Brief & Follow-Up Assistant"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l shadow-xl"
      style={{
        backgroundColor: 'var(--t-bg-primary)',
        borderColor: 'var(--t-border-medium)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--t-border-light)' }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: 'var(--t-accent)' }} />
          <span className="text-sm font-semibold">AI CRM Brief &amp; Follow-Up</span>
        </div>
        <div className="flex items-center gap-2">
          <nimi-model-pill slot-id={SLOT_CRM_ANALYST}></nimi-model-pill>
          <button type="button" onClick={onClose} aria-label="Close AI Assistant" className="p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className="border-b px-4 py-2.5 text-xs"
        style={{
          backgroundColor: 'var(--t-accent-soft)',
          borderColor: 'var(--t-border-light)',
          color: 'var(--t-font-secondary)',
        }}
      >
        {CRM_ANALYST_SAFETY_NOTICE}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-4 flex flex-wrap gap-2">
          {CRM_QUICK_PROMPTS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={streaming}
              onClick={() => {
                setPrompt(item.prompt);
                void runPrompt(item.prompt);
              }}
              className="rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium disabled:opacity-50"
              style={{
                backgroundColor: 'var(--t-bg-secondary)',
                borderColor: 'var(--t-border-medium)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMessage ? (
          <div
            className="mb-3 rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--t-warning-soft)',
              borderColor: 'var(--t-warning)',
            }}
          >
            {statusMessage}
          </div>
        ) : null}

        {responseText ? (
          <div
            className="whitespace-pre-wrap rounded-xl border p-3.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--t-bg-secondary)',
              borderColor: 'var(--t-border-light)',
            }}
          >
            {responseText}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
            Ask for a deal briefing, account summary, or follow-up draft grounded in live CRM data.
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runPrompt(prompt);
        }}
        className="border-t p-3"
        style={{ borderColor: 'var(--t-border-light)' }}
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask for a pipeline summary or follow-up draft..."
            className="flex-1 resize-none rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: 'var(--t-bg-secondary)',
              borderColor: 'var(--t-border-strong)',
            }}
          />
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--t-danger)' }}
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim()}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--t-accent)' }}
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
