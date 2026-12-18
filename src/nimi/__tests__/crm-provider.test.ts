import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { describe, expect, it, vi } from 'vitest';
import { createStarterWorkspace } from '../../crm/starterData';
import {
  dispatchTwentyCrmOperation,
  requestIntegrationProviderScope,
  serveTwentyCrmScope,
  TWENTY_CRM_INTEGRATION_ID,
  TWENTY_CRM_OPERATIONS,
  TWENTY_LIST_CONTACTS_OP,
  TWENTY_LIST_OPPORTUNITIES_OP,
  type ListContactsOutput,
  type ListOpportunitiesOutput,
} from '../crm-provider';
import type { RequireRuntimeFn } from '../runtime';

describe('Twenty CRM cross-app integration provider (integration.provide)', () => {
  it('declares both CRM read operations with retryPolicy="none" and supportsCancel=false', () => {
    expect(TWENTY_CRM_OPERATIONS.map((op) => op.name)).toEqual([
      TWENTY_LIST_OPPORTUNITIES_OP,
      TWENTY_LIST_CONTACTS_OP,
    ]);
    for (const op of TWENTY_CRM_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
  });

  it('dispatches crm.list_opportunities with open filtering and weighted forecast totals', () => {
    const workspace = createStarterWorkspace();
    const output = dispatchTwentyCrmOperation(
      () => workspace,
      TWENTY_LIST_OPPORTUNITIES_OP,
      JSON.stringify({ stage: 'open' }),
      '2026-12-18T10:00:00.000Z',
    ) as ListOpportunitiesOutput;

    expect(output.openOpportunityCount).toBe(6);
    expect(output.opportunities).toHaveLength(6);
    expect(output.weightedForecast).toBeGreaterThan(0);
    expect(output.opportunities.every((o) => o.stage !== 'won' && o.stage !== 'lost')).toBe(
      true,
    );
    const solstice = output.opportunities.find((o) => o.id === 'opp_solstice_revops');
    expect(solstice?.companyName).toBe('Solstice FinTech');
    expect(solstice?.contactName).toBe('Marcus Vance');
    expect(solstice?.weightedAmount).toBe(116_000);
  });

  it('dispatches crm.list_contacts with tag and query filters plus open deal rollups', () => {
    const workspace = createStarterWorkspace();
    const output = dispatchTwentyCrmOperation(
      () => workspace,
      TWENTY_LIST_CONTACTS_OP,
      JSON.stringify({ tag: 'Executive Sponsor' }),
      '2026-12-18T10:00:00.000Z',
    ) as ListContactsOutput;

    expect(output.totalContacts).toBe(2);
    expect(output.contacts.map((c) => c.fullName)).toEqual(
      expect.arrayContaining(['Priya Nair', 'Marcus Vance']),
    );
    const marcus = output.contacts.find((c) => c.id === 'per_marcus');
    expect(marcus?.companyDomain).toBe('solstice.finance');
    expect(marcus?.openOpportunityValue).toBe(145_000);
  });

  it('registers, serves incoming calls, completes results, and unregisters cleanly on abort', async () => {
    const workspace = createStarterWorkspace();
    const controller = new AbortController();

    const registerProvider = vi.fn().mockResolvedValue({ targetRef: 'tgt_twenty_1' });
    const unregisterProvider = vi.fn().mockResolvedValue(undefined);
    const completeProvider = vi.fn().mockResolvedValue(undefined);
    let pollCount = 0;
    const pollProvider = vi.fn().mockImplementation(async () => {
      pollCount += 1;
      if (pollCount === 1) {
        return {
          calls: [
            {
              callId: 'call_1',
              targetRef: 'tgt_twenty_1',
              operation: TWENTY_LIST_OPPORTUNITIES_OP,
              inputJson: JSON.stringify({ stage: 'negotiation' }),
            },
          ],
        };
      }
      controller.abort();
      return { calls: [] };
    });

    const provider = {
      registerProvider,
      unregisterProvider,
      pollProvider,
      completeProvider,
    } as unknown as NimiAppIntegrationProvider;

    await serveTwentyCrmScope(provider, () => workspace, controller.signal, {
      nowIso: () => '2026-12-18T12:00:00.000Z',
    });

    expect(registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: TWENTY_CRM_INTEGRATION_ID,
      }),
    );
    expect(completeProvider).toHaveBeenCalledTimes(1);
    const completionArg = completeProvider.mock.calls[0][0] as {
      callId: string;
      resultJson: string;
      errorCode: string;
    };
    expect(completionArg.callId).toBe('call_1');
    expect(completionArg.errorCode).toBe('');
    const parsedResult = JSON.parse(completionArg.resultJson) as ListOpportunitiesOutput;
    expect(parsedResult.opportunities.every((o) => o.stage === 'negotiation')).toBe(true);
    expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'tgt_twenty_1' });
  });

  it('omits `action` when requesting an integration provider scope via requireNimiRuntime', async () => {
    const fakeIntegration = {
      registerProvider: vi.fn(),
      unregisterProvider: vi.fn(),
      pollProvider: vi.fn(),
      completeProvider: vi.fn(),
    };
    const mockGuard = vi.fn<RequireRuntimeFn>().mockResolvedValue({
      ok: true,
      scope: {
        signal: new AbortController().signal,
        client: { integration: fakeIntegration },
      },
    } as never);

    const resolved = await requestIntegrationProviderScope(
      'Provide Twenty CRM Integration',
      mockGuard,
    );

    expect(resolved).toBe(fakeIntegration);
    const callArg = mockGuard.mock.calls[0][0];
    expect(callArg).toEqual({ feature: 'Provide Twenty CRM Integration' });
    expect(callArg).not.toHaveProperty('action');
  });
});
