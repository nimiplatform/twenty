import { describe, expect, it } from 'vitest';
import {
  computePipelineMetrics,
  computeWeightedOpportunityValue,
  findStaleOpportunities,
  getAdjacentStage,
  getStageProbability,
  transitionOpportunityStage,
} from '../metrics';
import { createStarterWorkspace } from '../starterData';
import type { Opportunity } from '../types';

function makeOpp(overrides: Partial<Opportunity>): Opportunity {
  return {
    id: 'opp_test',
    name: 'Test Deal',
    amount: 100_000,
    currency: 'USD',
    stage: 'proposal',
    probability: 0.55,
    closeDate: '2027-06-30',
    companyId: null,
    pointOfContactId: null,
    owner: 'Alex Rivera',
    nextStep: '',
    lastActivityAt: '2026-12-10T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('CRM pipeline forecast math & stage transitions', () => {
  it('computes open pipeline, weighted forecast, closed won, and win rate accurately', () => {
    const opportunities: Opportunity[] = [
      makeOpp({ id: 'o1', stage: 'incoming', amount: 20_000, probability: 0.15 }), // weighted 3,000
      makeOpp({ id: 'o2', stage: 'meeting', amount: 50_000, probability: 0.3 }), // weighted 15,000
      makeOpp({ id: 'o3', stage: 'proposal', amount: 100_000, probability: 0.55 }), // weighted 55,000
      makeOpp({ id: 'o4', stage: 'negotiation', amount: 80_000, probability: 0.8 }), // weighted 64,000
      makeOpp({ id: 'o5', stage: 'won', amount: 60_000, probability: 1.0 }),
      makeOpp({ id: 'o6', stage: 'lost', amount: 40_000, probability: 0.0 }),
    ];

    const metrics = computePipelineMetrics(opportunities);

    expect(metrics.totalCount).toBe(6);
    expect(metrics.openCount).toBe(4);
    expect(metrics.wonCount).toBe(1);
    expect(metrics.lostCount).toBe(1);
    expect(metrics.totalOpenValue).toBe(250_000);
    expect(metrics.weightedForecast).toBe(137_000);
    expect(metrics.closedWonValue).toBe(60_000);
    expect(metrics.avgOpenDealSize).toBe(62_500);
    expect(metrics.winRatePercent).toBe(50);
  });

  it('enforces won=100% and lost=0% weighting regardless of stale probability field', () => {
    expect(
      computeWeightedOpportunityValue(
        makeOpp({ stage: 'won', amount: 48_000, probability: 0.2 }),
      ),
    ).toBe(48_000);
    expect(
      computeWeightedOpportunityValue(
        makeOpp({ stage: 'lost', amount: 48_000, probability: 0.9 }),
      ),
    ).toBe(0);
  });

  it('transitions opportunity stage immutably and recalculates default stage probability', () => {
    const original = [
      makeOpp({ id: 'o1', stage: 'incoming', probability: 0.15, amount: 40_000 }),
      makeOpp({ id: 'o2', stage: 'meeting', probability: 0.3, amount: 60_000 }),
    ];
    const nowIso = '2026-12-18T12:00:00.000Z';

    const moved = transitionOpportunityStage(original, 'o1', 'negotiation', nowIso);

    expect(original[0].stage).toBe('incoming');
    expect(moved[0].stage).toBe('negotiation');
    expect(moved[0].probability).toBe(getStageProbability('negotiation'));
    expect(moved[0].lastActivityAt).toBe(nowIso);
    expect(moved[1]).toBe(original[1]);
  });

  it('navigates adjacent pipeline stages safely at boundaries', () => {
    expect(getAdjacentStage('incoming', 'prev')).toBeNull();
    expect(getAdjacentStage('incoming', 'next')).toBe('meeting');
    expect(getAdjacentStage('negotiation', 'next')).toBe('won');
    expect(getAdjacentStage('lost', 'next')).toBeNull();
    expect(getAdjacentStage('lost', 'prev')).toBe('won');
  });

  it('identifies stale or overdue open opportunities while ignoring closed deals', () => {
    const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
    const opps = [
      makeOpp({
        id: 'fresh',
        stage: 'proposal',
        lastActivityAt: '2026-12-15T00:00:00.000Z',
        closeDate: '2027-01-15',
      }),
      makeOpp({
        id: 'stale',
        stage: 'proposal',
        amount: 75_000,
        lastActivityAt: '2026-11-25T00:00:00.000Z',
        closeDate: '2027-01-15',
      }),
      makeOpp({
        id: 'closed_old',
        stage: 'won',
        lastActivityAt: '2026-01-01T00:00:00.000Z',
        closeDate: '2026-01-10',
      }),
    ];

    const alerts = findStaleOpportunities(opps, 14, nowMs);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].opportunity.id).toBe('stale');
    expect(alerts[0].daysSinceActivity).toBe(25);
  });

  it('ships starter workspace with 6 companies, 10 people, 8 opportunities, and 6 tasks', () => {
    const starter = createStarterWorkspace();
    expect(starter.companies).toHaveLength(6);
    expect(starter.people).toHaveLength(10);
    expect(starter.opportunities).toHaveLength(8);
    expect(starter.tasks).toHaveLength(6);
    expect(starter.notes).toHaveLength(6);
  });
});
