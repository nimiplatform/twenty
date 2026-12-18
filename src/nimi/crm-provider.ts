import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import {
  computePipelineMetrics,
  computeWeightedOpportunityValue,
  getOpportunityProbability,
  getPersonFullName,
  isValidStage,
} from '../crm/metrics';
import { loadWorkspace } from '../crm/storage';
import {
  STAGE_MAP,
  type OpportunityStage,
  type TwentyWorkspace,
} from '../crm/types';
import { guardNimiRuntime, type RequireRuntimeFn } from './runtime';

export const TWENTY_CRM_INTEGRATION_ID = 'io.github.nimiplatform.twenty.crm.v1';
export const TWENTY_CRM_DISPLAY_NAME = 'Twenty · CRM Workspace';
export const TWENTY_LIST_OPPORTUNITIES_OP = 'crm.list_opportunities';
export const TWENTY_LIST_CONTACTS_OP = 'crm.list_contacts';

export interface ListOpportunitiesInput {
  readonly stage?: OpportunityStage | 'open' | 'all';
  readonly companyId?: string;
  readonly limit?: number;
}

export interface ExportedOpportunityItem {
  readonly id: string;
  readonly name: string;
  readonly stage: OpportunityStage;
  readonly stageLabel: string;
  readonly amount: number;
  readonly currency: 'USD';
  readonly probability: number;
  readonly weightedAmount: number;
  readonly closeDate: string;
  readonly companyId: string | null;
  readonly companyName: string;
  readonly pointOfContactId: string | null;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly owner: string;
  readonly nextStep: string;
  readonly lastActivityAt: string;
}

export interface ListOpportunitiesOutput {
  readonly asOf: string;
  readonly workspaceName: string;
  readonly totalOpportunities: number;
  readonly openOpportunityCount: number;
  readonly totalOpenValue: number;
  readonly weightedForecast: number;
  readonly closedWonValue: number;
  readonly opportunities: readonly ExportedOpportunityItem[];
}

export interface ListContactsInput {
  readonly companyId?: string;
  readonly tag?: string;
  readonly query?: string;
  readonly limit?: number;
}

export interface ExportedContactItem {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly jobTitle: string;
  readonly city: string;
  readonly companyId: string | null;
  readonly companyName: string;
  readonly companyDomain: string;
  readonly tags: readonly string[];
  readonly openOpportunityCount: number;
  readonly openOpportunityValue: number;
}

export interface ListContactsOutput {
  readonly asOf: string;
  readonly workspaceName: string;
  readonly totalContacts: number;
  readonly contacts: readonly ExportedContactItem[];
}

const LIST_OPPORTUNITIES_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    stage: {
      type: 'string',
      enum: ['incoming', 'meeting', 'proposal', 'negotiation', 'won', 'lost', 'open', 'all'],
    },
    companyId: { type: 'string', maxLength: 64 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const LIST_OPPORTUNITIES_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    asOf: { type: 'string' },
    workspaceName: { type: 'string' },
    totalOpportunities: { type: 'integer' },
    openOpportunityCount: { type: 'integer' },
    totalOpenValue: { type: 'integer' },
    weightedForecast: { type: 'integer' },
    closedWonValue: { type: 'integer' },
    opportunities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          stage: { type: 'string' },
          stageLabel: { type: 'string' },
          amount: { type: 'integer' },
          currency: { type: 'string' },
          probability: { type: 'number' },
          weightedAmount: { type: 'integer' },
          closeDate: { type: 'string' },
          companyId: { type: ['string', 'null'] },
          companyName: { type: 'string' },
          pointOfContactId: { type: ['string', 'null'] },
          contactName: { type: 'string' },
          contactEmail: { type: 'string' },
          owner: { type: 'string' },
          nextStep: { type: 'string' },
          lastActivityAt: { type: 'string' },
        },
        required: [
          'id',
          'name',
          'stage',
          'stageLabel',
          'amount',
          'currency',
          'probability',
          'weightedAmount',
          'closeDate',
          'companyId',
          'companyName',
          'pointOfContactId',
          'contactName',
          'contactEmail',
          'owner',
          'nextStep',
          'lastActivityAt',
        ],
      },
    },
  },
  required: [
    'asOf',
    'workspaceName',
    'totalOpportunities',
    'openOpportunityCount',
    'totalOpenValue',
    'weightedForecast',
    'closedWonValue',
    'opportunities',
  ],
});

const LIST_CONTACTS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    companyId: { type: 'string', maxLength: 64 },
    tag: { type: 'string', maxLength: 64 },
    query: { type: 'string', maxLength: 120 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const LIST_CONTACTS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    asOf: { type: 'string' },
    workspaceName: { type: 'string' },
    totalContacts: { type: 'integer' },
    contacts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          fullName: { type: 'string' },
          firstName: { type: 'string' },
          lastName: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          jobTitle: { type: 'string' },
          city: { type: 'string' },
          companyId: { type: ['string', 'null'] },
          companyName: { type: 'string' },
          companyDomain: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          openOpportunityCount: { type: 'integer' },
          openOpportunityValue: { type: 'integer' },
        },
        required: [
          'id',
          'fullName',
          'firstName',
          'lastName',
          'email',
          'phone',
          'jobTitle',
          'city',
          'companyId',
          'companyName',
          'companyDomain',
          'tags',
          'openOpportunityCount',
          'openOpportunityValue',
        ],
      },
    },
  },
  required: ['asOf', 'workspaceName', 'totalContacts', 'contacts'],
});

export const TWENTY_CRM_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: TWENTY_LIST_OPPORTUNITIES_OP,
      displayName: 'List CRM opportunities and pipeline forecast',
      description:
        'Read Twenty CRM opportunities with stage, deal amount, weighted forecast value, linked company, and point of contact.',
      inputSchemaJson: LIST_OPPORTUNITIES_INPUT_SCHEMA,
      outputSchemaJson: LIST_OPPORTUNITIES_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: TWENTY_LIST_CONTACTS_OP,
      displayName: 'List CRM people & contacts',
      description:
        'Read Twenty CRM contacts with company relation, role, email, city, tags, and linked open opportunity rollups.',
      inputSchemaJson: LIST_CONTACTS_INPUT_SCHEMA,
      outputSchemaJson: LIST_CONTACTS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export function selectOpportunitiesPayload(
  workspace: TwentyWorkspace,
  input: ListOpportunitiesInput = {},
  nowIso: string = new Date().toISOString(),
): ListOpportunitiesOutput {
  const stageFilter = input.stage ?? 'all';
  const limit = Math.min(100, Math.max(1, Math.trunc(input.limit ?? 50)));
  const companyById = new Map(workspace.companies.map((c) => [c.id, c]));
  const personById = new Map(workspace.people.map((p) => [p.id, p]));
  const metrics = computePipelineMetrics(workspace.opportunities);

  const filtered = workspace.opportunities.filter((opp) => {
    if (input.companyId && opp.companyId !== input.companyId) return false;
    if (stageFilter === 'open') return STAGE_MAP[opp.stage].isOpen;
    if (stageFilter !== 'all' && opp.stage !== stageFilter) return false;
    return true;
  });

  const opportunities: ExportedOpportunityItem[] = filtered.slice(0, limit).map((opp) => {
    const company = opp.companyId ? companyById.get(opp.companyId) : undefined;
    const contact = opp.pointOfContactId ? personById.get(opp.pointOfContactId) : undefined;
    return {
      id: opp.id,
      name: opp.name,
      stage: opp.stage,
      stageLabel: STAGE_MAP[opp.stage].label,
      amount: opp.amount,
      currency: opp.currency,
      probability: getOpportunityProbability(opp),
      weightedAmount: computeWeightedOpportunityValue(opp),
      closeDate: opp.closeDate,
      companyId: opp.companyId,
      companyName: company?.name ?? '',
      pointOfContactId: opp.pointOfContactId,
      contactName: contact ? getPersonFullName(contact) : '',
      contactEmail: contact?.email ?? '',
      owner: opp.owner,
      nextStep: opp.nextStep,
      lastActivityAt: opp.lastActivityAt,
    };
  });

  return {
    asOf: nowIso,
    workspaceName: workspace.workspaceName,
    totalOpportunities: filtered.length,
    openOpportunityCount: metrics.openCount,
    totalOpenValue: metrics.totalOpenValue,
    weightedForecast: metrics.weightedForecast,
    closedWonValue: metrics.closedWonValue,
    opportunities,
  };
}

export function selectContactsPayload(
  workspace: TwentyWorkspace,
  input: ListContactsInput = {},
  nowIso: string = new Date().toISOString(),
): ListContactsOutput {
  const limit = Math.min(100, Math.max(1, Math.trunc(input.limit ?? 50)));
  const companyById = new Map(workspace.companies.map((c) => [c.id, c]));
  const queryLower = input.query?.trim().toLowerCase() ?? '';
  const tagLower = input.tag?.trim().toLowerCase() ?? '';

  const filtered = workspace.people.filter((person) => {
    if (input.companyId && person.companyId !== input.companyId) return false;
    if (tagLower && !person.tags.some((t) => t.toLowerCase() === tagLower)) return false;
    if (queryLower) {
      const companyName = person.companyId
        ? (companyById.get(person.companyId)?.name ?? '')
        : '';
      const haystack = `${getPersonFullName(person)} ${person.email} ${person.jobTitle} ${person.city} ${companyName}`.toLowerCase();
      if (!haystack.includes(queryLower)) return false;
    }
    return true;
  });

  const contacts: ExportedContactItem[] = filtered.slice(0, limit).map((person) => {
    const company = person.companyId ? companyById.get(person.companyId) : undefined;
    const openDeals = workspace.opportunities.filter(
      (opp) =>
        STAGE_MAP[opp.stage].isOpen &&
        (opp.pointOfContactId === person.id ||
          (person.companyId !== null && opp.companyId === person.companyId)),
    );
    return {
      id: person.id,
      fullName: getPersonFullName(person),
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email,
      phone: person.phone,
      jobTitle: person.jobTitle,
      city: person.city,
      companyId: person.companyId,
      companyName: company?.name ?? '',
      companyDomain: company?.domain ?? '',
      tags: [...person.tags],
      openOpportunityCount: openDeals.length,
      openOpportunityValue: openDeals.reduce((sum, opp) => sum + opp.amount, 0),
    };
  });

  return {
    asOf: nowIso,
    workspaceName: workspace.workspaceName,
    totalContacts: filtered.length,
    contacts,
  };
}

export function dispatchTwentyCrmOperation(
  readWorkspace: () => TwentyWorkspace,
  operation: string,
  inputJson: string,
  nowIso: string = new Date().toISOString(),
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim().length > 0) {
    try {
      parsed = JSON.parse(inputJson) as unknown;
    } catch {
      throw new Error('TWENTY_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('TWENTY_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === TWENTY_LIST_OPPORTUNITIES_OP) {
    const rawStage = obj.stage;
    const stage =
      rawStage === 'open' || rawStage === 'all' || isValidStage(rawStage)
        ? rawStage
        : undefined;
    return selectOpportunitiesPayload(
      readWorkspace(),
      {
        stage,
        companyId: typeof obj.companyId === 'string' ? obj.companyId : undefined,
        limit:
          typeof obj.limit === 'number' && Number.isFinite(obj.limit)
            ? obj.limit
            : undefined,
      },
      nowIso,
    );
  }

  if (operation === TWENTY_LIST_CONTACTS_OP) {
    return selectContactsPayload(
      readWorkspace(),
      {
        companyId: typeof obj.companyId === 'string' ? obj.companyId : undefined,
        tag: typeof obj.tag === 'string' ? obj.tag : undefined,
        query: typeof obj.query === 'string' ? obj.query : undefined,
        limit:
          typeof obj.limit === 'number' && Number.isFinite(obj.limit)
            ? obj.limit
            : undefined,
      },
      nowIso,
    );
  }

  throw new Error('TWENTY_UNSUPPORTED_OPERATION');
}

export async function serveTwentyCrmScope(
  provider: NimiAppIntegrationProvider,
  readWorkspace: () => TwentyWorkspace,
  signal: AbortSignal,
  options: { readonly nowIso?: () => string } = {},
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: TWENTY_CRM_INTEGRATION_ID,
    displayName: TWENTY_CRM_DISPLAY_NAME,
    skill:
      'List Twenty CRM opportunities with weighted pipeline forecast metrics and list CRM contacts with linked companies and open deals.',
    operations: [...TWENTY_CRM_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('TWENTY_TARGET_MISMATCH');
          }
          const payload = dispatchTwentyCrmOperation(
            readWorkspace,
            call.operation,
            call.inputJson,
            options.nowIso?.() ?? new Date().toISOString(),
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^TWENTY_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'TWENTY_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

export function resolveDirectIntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand helper for callers that explicitly request an integration-capable Runtime scope.
 * Intentionally omits `action` in `requireNimiRuntime` per Nimi integration contract.
 */
export async function requestIntegrationProviderScope(
  feature = 'Provide Twenty CRM Integration',
  requireRuntimeFn: RequireRuntimeFn = guardNimiRuntime,
): Promise<NimiAppIntegrationProvider | null> {
  const runtime = await requireRuntimeFn({ feature });
  if (!runtime.ok) return null;
  return resolveDirectIntegrationProvider(runtime.scope);
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.twenty.crm.v1`
 * via direct `scope.client.integration` whenever a connected Runtime scope is active.
 * Unregisters cleanly on disconnect/revoke and never opens Nimi Center automatically.
 */
export function attachTwentyCrmProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readWorkspace?: () => TwentyWorkspace;
  } = {},
): () => void {
  const readWorkspace = options.readWorkspace ?? loadWorkspace;
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveDirectIntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveTwentyCrmScope(provider, readWorkspace, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not granted on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
