import { describe, expect, it, vi } from 'vitest';
import { createStarterWorkspace } from '../../crm/starterData';
import {
  applyExtractedCrmRecords,
  buildPipelineHealthMessages,
  parseCrmExtractionOutput,
  SAMPLE_CALL_NOTES,
  SLOT_CRM_ANALYST,
  streamExtractCrmRecords,
} from '../crm-analyst';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  type RequireRuntimeFn,
} from '../runtime';

describe('AI CRM Analyst extractor parser & runtime guard', () => {
  it('parses fenced JSON extraction output into validated Company, Person, Opportunity, and Task', () => {
    const modelOutput = [
      'Here are the extracted records:',
      '```json',
      JSON.stringify({
        company: {
          name: 'Nimbus Robotics',
          domain: 'https://www.nimbus.ai/',
          arr: '$48,000',
          employees: 95,
          city: 'San Jose',
          industry: 'Robotics',
        },
        person: {
          firstName: 'Elena',
          lastName: 'Park',
          email: '',
          jobTitle: 'VP Engineering',
          tags: ['Decision Maker', 'Champion'],
        },
        opportunity: {
          name: 'Nimbus Robotics 40-Seat Enterprise Rollout',
          amount: '48k',
          stage: 'proposal',
          closeDate: 'Jan 2027',
          nextStep: 'Send security questionnaire',
        },
        task: {
          title: 'Send security questionnaire to Elena Park',
          body: 'Share SOC 2 package and architecture overview.',
          priority: 'high',
          dueAt: '2026-12-22',
        },
        noteTitle: 'Discovery call — Nimbus Robotics',
        noteSummary: 'Elena is evaluating 40 seats targeting Jan 2027 close.',
      }),
      '```',
    ].join('\n');

    const extracted = parseCrmExtractionOutput(
      modelOutput,
      SAMPLE_CALL_NOTES,
      '2026-12-18',
    );

    expect(extracted.company?.name).toBe('Nimbus Robotics');
    expect(extracted.company?.domain).toBe('nimbus.ai');
    expect(extracted.company?.arr).toBe(48_000);
    expect(extracted.person?.firstName).toBe('Elena');
    expect(extracted.person?.email).toBe('elena.park@nimbus.ai');
    expect(extracted.opportunity?.amount).toBe(48_000);
    expect(extracted.opportunity?.stage).toBe('proposal');
    expect(extracted.opportunity?.closeDate).toBe('2027-01-31');
    expect(extracted.task?.priority).toBe('high');
    expect(extracted.task?.dueAt).toBe('2026-12-22');
  });

  it('falls back deterministically when a small model returns prose instead of JSON', () => {
    const extracted = parseCrmExtractionOutput(
      'I reviewed your discovery notes and recommend following up quickly.',
      SAMPLE_CALL_NOTES,
      '2026-12-18',
    );

    expect(extracted.company?.name).toBe('Nimbus Robotics');
    expect(extracted.company?.domain).toBe('nimbus.ai');
    expect(extracted.person?.firstName).toBe('Elena');
    expect(extracted.person?.lastName).toBe('Park');
    expect(extracted.person?.email).toBe('elena.park@nimbus.ai');
    expect(extracted.opportunity?.amount).toBe(48_000);
    expect(extracted.opportunity?.closeDate).toBe('2027-01-31');
    expect(extracted.task?.title).toMatch(/security questionnaire/i);
  });

  it('commits extracted records into workspace and links Company, Person, Opportunity, Task, and Note', () => {
    const workspace = createStarterWorkspace();
    const extracted = parseCrmExtractionOutput('', SAMPLE_CALL_NOTES, '2026-12-18');
    const result = applyExtractedCrmRecords(
      workspace,
      extracted,
      '2026-12-18T18:00:00.000Z',
    );

    expect(result.workspace.companies).toHaveLength(workspace.companies.length + 1);
    expect(result.workspace.people).toHaveLength(workspace.people.length + 1);
    expect(result.workspace.opportunities).toHaveLength(
      workspace.opportunities.length + 1,
    );
    expect(result.workspace.tasks).toHaveLength(workspace.tasks.length + 1);
    expect(result.workspace.notes).toHaveLength(workspace.notes.length + 1);

    const createdOpp = result.workspace.opportunities.find(
      (o) => o.id === result.opportunityId,
    );
    expect(createdOpp?.companyId).toBe(result.companyId);
    expect(createdOpp?.pointOfContactId).toBe(result.personId);
    expect(createdOpp?.amount).toBe(48_000);
  });

  it('returns connection-required cleanly when Nimi Runtime is disconnected or slot unconfigured', async () => {
    const mockGuard = vi.fn<RequireRuntimeFn>().mockResolvedValue({
      ok: false,
      reason: 'disconnected',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    });

    const outcome = await streamExtractCrmRecords({
      rawNotes: SAMPLE_CALL_NOTES,
      requireRuntimeFn: mockGuard,
    });

    expect(outcome.status).toBe('connection-required');
    expect(mockGuard).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ai',
        slotId: SLOT_CRM_ANALYST,
      }),
    );
  });

  it('grounds pipeline health prompt with real open opportunities and forecast figures', () => {
    const workspace = createStarterWorkspace();
    const messages = buildPipelineHealthMessages({
      workspace,
      todayIso: '2026-12-18',
    });

    expect(messages).toHaveLength(2);
    expect(messages[1].text).toContain('Solstice Global RevOps Migration');
    expect(messages[1].text).toContain('Harborline Clinical Partnerships Hub');
    expect(messages[1].text).toContain('Weighted Forecast:');
  });
});
