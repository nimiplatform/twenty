import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { formatMicrosAmount } from '../crm/api';
import type { TwentyLiveSnapshot } from '../crm/types';
import {
  getAccountEpoch,
  getRequireRuntimeFn,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  SLOT_CRM_ANALYST,
  TWENTY_AI_MAX_TOKENS,
  type RequireRuntimeFn,
} from './runtime';

export const CRM_ANALYST_SAFETY_NOTICE =
  'Advisory only — raw contact emails and phone numbers are stripped from AI context. AI CRM Assistant drafts account briefs and follow-up messages but never mutates Twenty records or sends emails automatically.';

export const CRM_QUICK_PROMPTS = [
  {
    id: 'pipeline-brief',
    label: 'Pipeline health & deal brief',
    prompt:
      'Summarize our live Twenty opportunities by stage, highlight high-value deals with upcoming close dates, and recommend top follow-up priorities.',
  },
  {
    id: 'followup-draft',
    label: 'Draft follow-up email',
    prompt:
      'Draft a concise, courteous follow-up note referencing our latest open CRM tasks and recent call notes without fabricating commitments.',
  },
  {
    id: 'account-prep',
    label: 'Account executive briefing',
    prompt:
      'Prepare a structured briefing across our top companies, open deals, and pending tasks so we can run an efficient customer review.',
  },
] as const;

export type CrmStreamResult =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'canceled'; readonly text: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'failed'; readonly message: string; readonly text: string };

export interface StreamCrmAdviceOptions {
  readonly prompt: string;
  readonly snapshot: TwentyLiveSnapshot | null;
  readonly serverOrigin?: string | null;
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, fullText: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

function redactInlinePii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, '[REDACTED_EMAIL]')
    .replace(/\+?\d[\d\s().-]{7,}\d/gu, '[REDACTED_PHONE]');
}

export function buildCrmAnalystMessages(
  prompt: string,
  snapshot: TwentyLiveSnapshot | null,
  serverOrigin?: string | null,
): readonly NimiLocalAppTextMessage[] {
  const companyNameById = new Map((snapshot?.companies ?? []).map((c) => [c.id, c.name]));

  const context = snapshot
    ? {
        connected: true,
        serverOrigin: serverOrigin ?? null,
        fetchedAt: snapshot.fetchedAt,
        companies: snapshot.companies.slice(0, 20).map((c) => ({
          name: c.name,
          city: c.city,
          employees: c.employees,
          annualRevenue: formatMicrosAmount(c.annualRevenueMicros, c.currencyCode),
        })),
        // Intentionally excludes raw emails and phone numbers to protect contact PII.
        people: snapshot.people.slice(0, 20).map((p) => ({
          name: p.fullName,
          jobTitle: p.jobTitle,
          company: p.companyId ? companyNameById.get(p.companyId) ?? null : null,
        })),
        opportunities: snapshot.opportunities.slice(0, 25).map((o) => ({
          name: o.name,
          stage: o.stage,
          amount: formatMicrosAmount(o.amountMicros, o.currencyCode),
          closeDate: o.closeDate,
          company: o.companyId ? companyNameById.get(o.companyId) ?? null : null,
        })),
        notes: snapshot.notes.slice(0, 15).map((n) => ({
          title: redactInlinePii(n.title),
          excerpt: redactInlinePii(n.bodyMarkdown).slice(0, 200),
        })),
        tasks: snapshot.tasks.slice(0, 20).map((t) => ({
          title: redactInlinePii(t.title),
          status: t.status,
          dueAt: t.dueAt,
        })),
      }
    : {
        connected: false,
        note: 'No live Twenty CRM server is connected. Do not fabricate companies, contacts, or deals.',
      };

  return [
    {
      role: 'system',
      text: [
        'You are the Twenty AI CRM Brief & Follow-Up Assistant for a real Twenty CRM REST API companion.',
        'STRICT BOUNDARY: You are strictly advisory. Never claim that you modified CRM records or sent messages.',
        'Raw contact emails, phone numbers, and API keys are intentionally excluded from context.',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Request: ${prompt.trim() || 'Summarize our CRM pipeline and top follow-up tasks.'}`,
        '',
        'Live Twenty CRM Context (PII-minimized):',
        JSON.stringify(context, null, 2),
      ].join('\n'),
    },
  ];
}

export async function streamCrmAdvice(options: StreamCrmAdviceOptions): Promise<CrmStreamResult> {
  const startEpoch = getAccountEpoch();
  const requireFn = getRequireRuntimeFn(options.requireRuntimeFn);
  const runtime = await requireFn({
    feature: 'AI CRM Brief & Follow-Up Assistant',
    action: 'ai',
    slotId: SLOT_CRM_ANALYST,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (startEpoch !== getAccountEpoch()) {
    return { status: 'canceled', text: '' };
  }
  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required' };
  }

  const { scope } = runtime;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled', text: '' };
  }

  const turnInput: NimiLocalAppTextTurnInput = {
    selection: { slotId: SLOT_CRM_ANALYST },
    messages: buildCrmAnalystMessages(options.prompt, options.snapshot, options.serverOrigin),
    maxTokens: TWENTY_AI_MAX_TOKENS,
    temperature: 0.35,
  };

  let fullText = '';
  let aborted = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;

  const cancelStream = () => {
    if (aborted) return;
    aborted = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => Promise.resolve(stream.cancel());

    if (
      aborted ||
      startEpoch !== getAccountEpoch() ||
      options.signal?.aborted ||
      scope.signal.aborted
    ) {
      await Promise.resolve(stream.cancel()).catch(() => undefined);
      return { status: 'canceled', text: fullText };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (
        aborted ||
        startEpoch !== getAccountEpoch() ||
        options.signal?.aborted ||
        scope.signal.aborted
      ) {
        await Promise.resolve(stream.cancel()).catch(() => undefined);
        return { status: 'canceled', text: fullText };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta?.(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI CRM Assistant failed'}${hint}`,
          text: fullText,
        };
      } else if (event.type === 'completed') {
        return startEpoch !== getAccountEpoch()
          ? { status: 'canceled', text: '' }
          : { status: 'completed', text: fullText };
      }
    }
    return aborted || startEpoch !== getAccountEpoch()
      ? { status: 'canceled', text: '' }
      : { status: 'completed', text: fullText };
  } catch (error) {
    if (
      aborted ||
      startEpoch !== getAccountEpoch() ||
      options.signal?.aborted ||
      scope.signal.aborted
    ) {
      return { status: 'canceled', text: fullText };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      text: fullText,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}
