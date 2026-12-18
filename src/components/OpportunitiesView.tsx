import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Columns3,
  Plus,
  Table2,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  computePipelineMetrics,
  computeWeightedOpportunityValue,
  findStaleOpportunities,
  formatCompactCurrency,
  formatCurrency,
  getAdjacentStage,
  getInitials,
  getOpportunityProbability,
  getPersonFullName,
} from '../crm/metrics';
import {
  OPPORTUNITY_STAGES,
  STAGE_MAP,
  type Company,
  type Opportunity,
  type OpportunityStage,
  type Person,
} from '../crm/types';

export interface OpportunitiesViewProps {
  readonly opportunities: readonly Opportunity[];
  readonly companies: readonly Company[];
  readonly people: readonly Person[];
  readonly searchQuery: string;
  readonly onSelectOpportunity: (id: string) => void;
  readonly onMoveStage: (opportunityId: string, nextStage: OpportunityStage) => void;
  readonly onQuickAddInStage: (stage: OpportunityStage) => void;
}

export function OpportunitiesView({
  opportunities,
  companies,
  people,
  searchQuery,
  onSelectOpportunity,
  onMoveStage,
  onQuickAddInStage,
}: OpportunitiesViewProps) {
  const [displayMode, setDisplayMode] = useState<'board' | 'table'>('board');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OpportunityStage | null>(null);

  const companyById = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies],
  );
  const personById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return opportunities;
    return opportunities.filter((opp) => {
      const companyName = opp.companyId ? (companyById.get(opp.companyId)?.name ?? '') : '';
      const contact = opp.pointOfContactId ? personById.get(opp.pointOfContactId) : undefined;
      const contactName = contact ? getPersonFullName(contact) : '';
      return (
        opp.name.toLowerCase().includes(q) ||
        companyName.toLowerCase().includes(q) ||
        contactName.toLowerCase().includes(q) ||
        opp.nextStep.toLowerCase().includes(q) ||
        STAGE_MAP[opp.stage].label.toLowerCase().includes(q)
      );
    });
  }, [opportunities, searchQuery, companyById, personById]);

  const metrics = useMemo(() => computePipelineMetrics(filtered), [filtered]);
  const staleIds = useMemo(
    () => new Set(findStaleOpportunities(filtered, 14).map((s) => s.opportunity.id)),
    [filtered],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Forecast KPI Strip */}
      <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-5 py-3 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
            Open Pipeline
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-[18px] font-semibold tracking-tight text-[var(--t-font-primary)]">
              {formatCurrency(metrics.totalOpenValue)}
            </span>
            <span className="text-[11px] text-[var(--t-font-tertiary)]">
              {metrics.openCount} active
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
            Weighted Forecast
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-[18px] font-semibold tracking-tight text-[var(--t-accent)]">
              {formatCurrency(metrics.weightedForecast)}
            </span>
            <span className="text-[11px] text-[var(--t-font-tertiary)]">
              {metrics.totalOpenValue > 0
                ? `${Math.round((metrics.weightedForecast / metrics.totalOpenValue) * 100)}% avg`
                : '0%'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
            Closed Won
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-[18px] font-semibold tracking-tight text-[var(--t-success)]">
              {formatCurrency(metrics.closedWonValue)}
            </span>
            <span className="text-[11px] text-[var(--t-font-tertiary)]">
              {metrics.wonCount} won
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--t-border-medium)] bg-[var(--t-bg-primary)] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
            Win Rate &amp; Avg Deal
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-[18px] font-semibold tracking-tight text-[var(--t-font-primary)]">
              {metrics.winRatePercent !== null ? `${metrics.winRatePercent}%` : '—'}
            </span>
            <span className="text-[11px] text-[var(--t-font-tertiary)]">
              Avg {formatCompactCurrency(metrics.avgOpenDealSize)}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-toolbar: View Switcher + Stage Legend */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--t-border-light)] px-5 py-2">
        <div className="inline-flex rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] p-0.5">
          <button
            type="button"
            onClick={() => setDisplayMode('board')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
              displayMode === 'board'
                ? 'bg-[var(--t-bg-primary)] text-[var(--t-font-primary)] shadow-xs'
                : 'text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pipeline Board</span>
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('table')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
              displayMode === 'table'
                ? 'bg-[var(--t-bg-primary)] text-[var(--t-font-primary)] shadow-xs'
                : 'text-[var(--t-font-tertiary)] hover:text-[var(--t-font-primary)]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Table</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[var(--t-font-tertiary)]">
          <span>Drag cards or use stage arrows to move opportunities</span>
          {staleIds.size > 0 && (
            <span className="rounded-full bg-[var(--t-warning-soft)] px-2 py-0.5 font-medium text-[var(--t-warning)]">
              {staleIds.size} stale deal{staleIds.size > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      {/* Main Pipeline Content */}
      {displayMode === 'board' ? (
        <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto bg-[var(--t-bg-secondary)] p-4">
          {OPPORTUNITY_STAGES.map((stage) => {
            const stageOpps = filtered.filter((o) => o.stage === stage.id);
            const bucket = metrics.byStage.find((b) => b.stage === stage.id);
            const isOver = dragOverStage === stage.id;

            return (
              <section
                key={stage.id}
                aria-label={`${stage.label} stage`}
                data-testid={`twenty-stage-column-${stage.id}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== stage.id) setDragOverStage(stage.id);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage.id) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain') || draggedId;
                  setDragOverStage(null);
                  setDraggedId(null);
                  if (droppedId) {
                    onMoveStage(droppedId, stage.id);
                  }
                }}
                className={`flex h-full w-[272px] shrink-0 flex-col rounded-lg border transition-colors ${
                  isOver
                    ? 'border-[var(--t-accent)] bg-[var(--t-accent-soft)]/50'
                    : 'border-[var(--t-border-light)] bg-[var(--t-bg-primary)]/70'
                }`}
              >
                {/* Stage Column Header */}
                <div className="flex items-center justify-between border-b border-[var(--t-border-light)] px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: stage.pillBg, color: stage.pillText }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: stage.dotColor }}
                      />
                      {stage.label}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--t-font-tertiary)]">
                      {stageOpps.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className="font-mono text-[11px] font-medium text-[var(--t-font-secondary)]"
                      title={`Weighted: ${formatCurrency(bucket?.weightedValue ?? 0)} (${Math.round(stage.probability * 100)}%)`}
                    >
                      {formatCompactCurrency(bucket?.totalValue ?? 0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickAddInStage(stage.id)}
                      aria-label={`Add opportunity in ${stage.label}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--t-font-tertiary)] hover:bg-[var(--t-bg-hover)] hover:text-[var(--t-font-primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Stage Probability Sub-line */}
                <div className="flex items-center justify-between border-b border-[var(--t-border-light)] bg-[var(--t-bg-secondary)]/80 px-3 py-1 text-[10px] text-[var(--t-font-tertiary)]">
                  <span>Weight {Math.round(stage.probability * 100)}%</span>
                  <span>
                    Weighted {formatCompactCurrency(bucket?.weightedValue ?? 0)}
                  </span>
                </div>

                {/* Cards List */}
                <div className="flex-1 space-y-2 overflow-y-auto p-2">
                  {stageOpps.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[var(--t-border-medium)] px-3 py-5 text-center text-[11px] text-[var(--t-font-light)]">
                      No deals in {stage.label}
                    </div>
                  ) : (
                    stageOpps.map((opp) => {
                      const company = opp.companyId
                        ? companyById.get(opp.companyId)
                        : undefined;
                      const contact = opp.pointOfContactId
                        ? personById.get(opp.pointOfContactId)
                        : undefined;
                      const prevStage = getAdjacentStage(opp.stage, 'prev');
                      const nextStage = getAdjacentStage(opp.stage, 'next');
                      const isStale = staleIds.has(opp.id);
                      const probPercent = Math.round(
                        getOpportunityProbability(opp) * 100,
                      );

                      return (
                        <article
                          key={opp.id}
                          draggable
                          data-testid={`twenty-deal-card-${opp.id}`}
                          onDragStart={(e) => {
                            setDraggedId(opp.id);
                            e.dataTransfer.setData('text/plain', opp.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => onSelectOpportunity(opp.id)}
                          className={`group cursor-pointer rounded-lg border bg-[var(--t-bg-primary)] p-3 transition-colors hover:border-[var(--t-border-strong)] ${
                            draggedId === opp.id
                              ? 'border-[var(--t-accent)] opacity-60'
                              : 'border-[var(--t-border-medium)]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-[13px] font-medium leading-snug text-[var(--t-font-primary)] group-hover:text-[var(--t-accent)]">
                              {opp.name}
                            </h3>
                            {isStale && (
                              <span
                                title="Stale: no activity for 14+ days"
                                className="shrink-0 rounded bg-[var(--t-warning-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--t-warning)]"
                              >
                                Stale
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex items-baseline justify-between gap-2">
                            <span className="font-mono text-[13px] font-semibold text-[var(--t-font-primary)]">
                              {formatCurrency(opp.amount)}
                            </span>
                            <span className="text-[11px] text-[var(--t-font-tertiary)]">
                              {probPercent}% · {formatCompactCurrency(computeWeightedOpportunityValue(opp))}
                            </span>
                          </div>

                          <div className="mt-2.5 space-y-1.5 text-[11px] text-[var(--t-font-secondary)]">
                            {company && (
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--t-bg-quaternary)] text-[9px] font-semibold text-[var(--t-font-primary)]">
                                  {getInitials(company.name)}
                                </span>
                                <span className="truncate">{company.name}</span>
                              </div>
                            )}

                            {contact && (
                              <div className="flex items-center gap-1.5 truncate text-[var(--t-font-tertiary)]">
                                <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">
                                  {getPersonFullName(contact)}
                                </span>
                              </div>
                            )}

                            {opp.closeDate && (
                              <div className="flex items-center gap-1.5 text-[var(--t-font-tertiary)]">
                                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>Close {opp.closeDate}</span>
                              </div>
                            )}
                          </div>

                          {/* Stage Move Action Controls */}
                          <div
                            className="mt-2.5 flex items-center justify-between gap-1 border-t border-[var(--t-border-light)] pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={!prevStage}
                                aria-label={`Move ${opp.name} back to ${prevStage ? STAGE_MAP[prevStage].label : ''}`}
                                onClick={() => prevStage && onMoveStage(opp.id, prevStage)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[var(--t-font-secondary)] hover:border-[var(--t-border-strong)] hover:text-[var(--t-font-primary)] disabled:opacity-30"
                              >
                                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={!nextStage}
                                aria-label={`Advance ${opp.name} to ${nextStage ? STAGE_MAP[nextStage].label : ''}`}
                                onClick={() => nextStage && onMoveStage(opp.id, nextStage)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[var(--t-font-secondary)] hover:border-[var(--t-border-strong)] hover:text-[var(--t-font-primary)] disabled:opacity-30"
                              >
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>

                            <select
                              aria-label={`Stage for ${opp.name}`}
                              value={opp.stage}
                              onChange={(e) =>
                                onMoveStage(opp.id, e.target.value as OpportunityStage)
                              }
                              className="h-6 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-1.5 text-[11px] text-[var(--t-font-secondary)] focus:border-[var(--t-accent)] focus:outline-none"
                            >
                              {OPPORTUNITY_STAGES.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[11px] font-medium text-[var(--t-font-tertiary)]">
              <tr>
                <th className="px-4 py-2 font-medium">Opportunity</th>
                <th className="px-3 py-2 font-medium">Company</th>
                <th className="px-3 py-2 font-medium">Stage</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 text-right font-medium">Weighted</th>
                <th className="px-3 py-2 font-medium">Close Date</th>
                <th className="px-3 py-2 font-medium">Point of Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--t-border-light)]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-[12px] text-[var(--t-font-tertiary)]"
                  >
                    No opportunities match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((opp) => {
                  const company = opp.companyId
                    ? companyById.get(opp.companyId)
                    : undefined;
                  const contact = opp.pointOfContactId
                    ? personById.get(opp.pointOfContactId)
                    : undefined;
                  const stage = STAGE_MAP[opp.stage];
                  return (
                    <tr
                      key={opp.id}
                      onClick={() => onSelectOpportunity(opp.id)}
                      className="cursor-pointer transition-colors hover:bg-[var(--t-bg-hover)]"
                    >
                      <td className="px-4 py-2.5 font-medium text-[var(--t-font-primary)]">
                        {opp.name}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--t-font-secondary)]">
                        {company ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" />
                            {company.name}
                          </span>
                        ) : (
                          <span className="text-[var(--t-font-light)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <select
                          aria-label={`Change stage for ${opp.name}`}
                          value={opp.stage}
                          onChange={(e) =>
                            onMoveStage(opp.id, e.target.value as OpportunityStage)
                          }
                          className="rounded-full border border-transparent px-2 py-0.5 text-[11px] font-semibold focus:border-[var(--t-accent)] focus:outline-none"
                          style={{ backgroundColor: stage.pillBg, color: stage.pillText }}
                        >
                          {OPPORTUNITY_STAGES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--t-font-primary)]">
                        {formatCurrency(opp.amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[var(--t-font-secondary)]">
                        {formatCurrency(computeWeightedOpportunityValue(opp))}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-[var(--t-font-secondary)]">
                        {opp.closeDate || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--t-font-secondary)]">
                        {contact ? getPersonFullName(contact) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
