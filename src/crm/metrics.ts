import {
  OPPORTUNITY_STAGES,
  STAGE_MAP,
  type Opportunity,
  type OpportunityStage,
  type Person,
} from './types';

export interface StageBucketMetrics {
  readonly stage: OpportunityStage;
  readonly label: string;
  readonly probability: number;
  readonly count: number;
  readonly totalValue: number;
  readonly weightedValue: number;
}

export interface PipelineMetrics {
  readonly totalCount: number;
  readonly openCount: number;
  readonly wonCount: number;
  readonly lostCount: number;
  readonly totalOpenValue: number;
  readonly weightedForecast: number;
  readonly closedWonValue: number;
  readonly avgOpenDealSize: number;
  readonly winRatePercent: number | null;
  readonly byStage: readonly StageBucketMetrics[];
}

export interface StaleOpportunityAlert {
  readonly opportunity: Opportunity;
  readonly daysSinceActivity: number;
  readonly isOverdueClose: boolean;
  readonly reason: string;
}

export function isValidStage(value: unknown): value is OpportunityStage {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(STAGE_MAP, value)
  );
}

export function getStageProbability(stage: OpportunityStage): number {
  return STAGE_MAP[stage].probability;
}

export function clampProbability(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function getOpportunityProbability(opp: Opportunity): number {
  if (opp.stage === 'won') return 1;
  if (opp.stage === 'lost') return 0;
  return clampProbability(
    Number.isFinite(opp.probability)
      ? opp.probability
      : getStageProbability(opp.stage),
  );
}

export function computeWeightedOpportunityValue(opp: Opportunity): number {
  const amount = Math.max(0, Number.isFinite(opp.amount) ? opp.amount : 0);
  return Math.round(amount * getOpportunityProbability(opp));
}

export function computePipelineMetrics(
  opportunities: readonly Opportunity[],
): PipelineMetrics {
  const bucketMap = new Map<OpportunityStage, StageBucketMetrics>(
    OPPORTUNITY_STAGES.map((stage) => [
      stage.id,
      {
        stage: stage.id,
        label: stage.label,
        probability: stage.probability,
        count: 0,
        totalValue: 0,
        weightedValue: 0,
      },
    ]),
  );

  let openCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let totalOpenValue = 0;
  let weightedForecast = 0;
  let closedWonValue = 0;

  for (const opp of opportunities) {
    const amount = Math.max(0, Number.isFinite(opp.amount) ? opp.amount : 0);
    const weighted = computeWeightedOpportunityValue(opp);
    const stageMeta = STAGE_MAP[opp.stage];
    const current = bucketMap.get(opp.stage);
    if (current) {
      bucketMap.set(opp.stage, {
        ...current,
        count: current.count + 1,
        totalValue: current.totalValue + amount,
        weightedValue: current.weightedValue + weighted,
      });
    }

    if (stageMeta.isOpen) {
      openCount += 1;
      totalOpenValue += amount;
      weightedForecast += weighted;
    } else if (opp.stage === 'won') {
      wonCount += 1;
      closedWonValue += amount;
    } else if (opp.stage === 'lost') {
      lostCount += 1;
    }
  }

  const closedDecided = wonCount + lostCount;
  const winRatePercent =
    closedDecided > 0 ? Math.round((wonCount / closedDecided) * 100) : null;

  return {
    totalCount: opportunities.length,
    openCount,
    wonCount,
    lostCount,
    totalOpenValue,
    weightedForecast,
    closedWonValue,
    avgOpenDealSize: openCount > 0 ? Math.round(totalOpenValue / openCount) : 0,
    winRatePercent,
    byStage: OPPORTUNITY_STAGES.map((stage) => bucketMap.get(stage.id)!),
  };
}

export function getAdjacentStage(
  stage: OpportunityStage,
  direction: 'prev' | 'next',
): OpportunityStage | null {
  const idx = OPPORTUNITY_STAGES.findIndex((s) => s.id === stage);
  if (idx === -1) return null;
  const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
  return OPPORTUNITY_STAGES[targetIdx]?.id ?? null;
}

export function transitionOpportunityStage(
  opportunities: readonly Opportunity[],
  opportunityId: string,
  nextStage: OpportunityStage,
  nowIso: string = new Date().toISOString(),
): readonly Opportunity[] {
  return opportunities.map((opp) => {
    if (opp.id !== opportunityId) return opp;
    if (opp.stage === nextStage) return opp;
    return {
      ...opp,
      stage: nextStage,
      probability: getStageProbability(nextStage),
      lastActivityAt: nowIso,
      updatedAt: nowIso,
    };
  });
}

export function findStaleOpportunities(
  opportunities: readonly Opportunity[],
  staleDays = 14,
  nowMs: number = Date.now(),
): readonly StaleOpportunityAlert[] {
  const msPerDay = 86_400_000;
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const alerts: StaleOpportunityAlert[] = [];

  for (const opp of opportunities) {
    if (!STAGE_MAP[opp.stage].isOpen) continue;
    const lastMs = Date.parse(opp.lastActivityAt || opp.updatedAt);
    const daysSinceActivity = Number.isFinite(lastMs)
      ? Math.max(0, Math.floor((nowMs - lastMs) / msPerDay))
      : 0;
    const isOverdueClose = Boolean(opp.closeDate && opp.closeDate < todayIso);

    if (daysSinceActivity >= staleDays || isOverdueClose) {
      const reasons: string[] = [];
      if (daysSinceActivity >= staleDays) {
        reasons.push(`No logged activity for ${daysSinceActivity}d`);
      }
      if (isOverdueClose) {
        reasons.push(`Target close ${opp.closeDate} is past due`);
      }
      alerts.push({
        opportunity: opp,
        daysSinceActivity,
        isOverdueClose,
        reason: reasons.join(' · '),
      });
    }
  }

  return alerts.sort((a, b) => b.opportunity.amount - a.opportunity.amount);
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatCompactCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 1_000_000) {
    return `$${(safe / 1_000_000).toFixed(safe % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (safe >= 1_000) {
    const k = safe / 1_000;
    return `$${k >= 100 || Number.isInteger(k) ? Math.round(k) : k.toFixed(1)}K`;
  }
  return formatCurrency(safe);
}

export function getPersonFullName(person: Pick<Person, 'firstName' | 'lastName'>): string {
  return `${person.firstName} ${person.lastName}`.trim() || 'Unnamed Contact';
}

export function getInitials(label: string): string {
  const parts = label
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
