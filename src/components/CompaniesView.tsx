import { ArrowUpDown, Globe, MapPin, Sparkles, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatCompactCurrency,
  formatCurrency,
  getInitials,
} from '../crm/metrics';
import {
  STAGE_MAP,
  type Company,
  type Opportunity,
  type Person,
} from '../crm/types';

export interface CompaniesViewProps {
  readonly companies: readonly Company[];
  readonly people: readonly Person[];
  readonly opportunities: readonly Opportunity[];
  readonly searchQuery: string;
  readonly onSelectCompany: (id: string) => void;
}

type CompanySortKey = 'name' | 'arr' | 'employees';

export function CompaniesView({
  companies,
  people,
  opportunities,
  searchQuery,
  onSelectCompany,
}: CompaniesViewProps) {
  const [sortBy, setSortBy] = useState<CompanySortKey>('arr');
  const [sortDesc, setSortDesc] = useState(true);

  const handleSort = (key: CompanySortKey) => {
    if (sortBy === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortDesc(key !== 'name');
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = companies.filter((company) => {
      if (!q) return true;
      return (
        company.name.toLowerCase().includes(q) ||
        company.domain.toLowerCase().includes(q) ||
        company.city.toLowerCase().includes(q) ||
        company.industry.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'arr') cmp = a.arr - b.arr;
      else cmp = a.employees - b.employees;
      return sortDesc ? -cmp : cmp;
    });
  }, [companies, searchQuery, sortBy, sortDesc]);

  const totalArr = useMemo(
    () => filtered.reduce((sum, c) => sum + c.arr, 0),
    [filtered],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Compact Account Summary Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-5 py-2 text-[12px] text-[var(--t-font-secondary)]">
        <div className="flex items-center gap-4">
          <span>
            <strong className="font-semibold text-[var(--t-font-primary)]">
              {filtered.length}
            </strong>{' '}
            accounts
          </span>
          <span>
            Combined ARR{' '}
            <strong className="font-mono font-semibold text-[var(--t-font-primary)]">
              {formatCurrency(totalArr)}
            </strong>
          </span>
          <span>
            ICP accounts{' '}
            <strong className="font-semibold text-[var(--t-font-primary)]">
              {filtered.filter((c) => c.icp).length}
            </strong>
          </span>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 border-b border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[11px] font-medium text-[var(--t-font-tertiary)]">
            <tr>
              <th className="px-4 py-2 font-medium">
                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-[var(--t-font-primary)]"
                >
                  <span>Company</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2 font-medium">Domain</th>
              <th className="px-3 py-2 text-right font-medium">
                <button
                  type="button"
                  onClick={() => handleSort('arr')}
                  className="inline-flex items-center gap-1 hover:text-[var(--t-font-primary)]"
                >
                  <span>ARR</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2 text-right font-medium">
                <button
                  type="button"
                  onClick={() => handleSort('employees')}
                  className="inline-flex items-center gap-1 hover:text-[var(--t-font-primary)]"
                >
                  <span>Employees</span>
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2 font-medium">Location &amp; Industry</th>
              <th className="px-3 py-2 font-medium">Contacts</th>
              <th className="px-3 py-2 text-right font-medium">Pipeline Deals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--t-border-light)]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-[12px] text-[var(--t-font-tertiary)]"
                >
                  No companies match your search.
                </td>
              </tr>
            ) : (
              filtered.map((company) => {
                const linkedPeople = people.filter((p) => p.companyId === company.id);
                const linkedDeals = opportunities.filter(
                  (o) => o.companyId === company.id,
                );
                const openDeals = linkedDeals.filter((o) => STAGE_MAP[o.stage].isOpen);
                const openValue = openDeals.reduce((sum, o) => sum + o.amount, 0);

                return (
                  <tr
                    key={company.id}
                    data-testid={`twenty-company-row-${company.id}`}
                    onClick={() => onSelectCompany(company.id)}
                    className="cursor-pointer transition-colors hover:bg-[var(--t-bg-hover)]"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[10px] font-semibold text-[var(--t-font-primary)]">
                          {getInitials(company.name)}
                        </span>
                        <span className="font-medium text-[var(--t-font-primary)]">
                          {company.name}
                        </span>
                        {company.icp && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--t-tag-blue-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--t-tag-blue-text)]">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            ICP
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {company.domain ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--t-font-secondary)]">
                          <Globe className="h-3 w-3 text-[var(--t-font-tertiary)]" />
                          {company.domain}
                        </span>
                      ) : (
                        <span className="text-[var(--t-font-light)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--t-font-primary)]">
                      {company.arr > 0 ? formatCurrency(company.arr) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[var(--t-font-secondary)]">
                      {company.employees > 0 ? company.employees.toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--t-font-secondary)]">
                      <div className="flex items-center gap-2 text-[12px]">
                        {company.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[var(--t-font-tertiary)]" />
                            {company.city}
                          </span>
                        )}
                        {company.industry && (
                          <span className="text-[var(--t-font-tertiary)]">
                            · {company.industry}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1 text-[12px] text-[var(--t-font-secondary)]">
                        <Users className="h-3.5 w-3.5 text-[var(--t-font-tertiary)]" />
                        <span>{linkedPeople.length}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {openDeals.length > 0 ? (
                        <span className="font-mono text-[12px] font-medium text-[var(--t-accent)]">
                          {openDeals.length} · {formatCompactCurrency(openValue)}
                        </span>
                      ) : linkedDeals.length > 0 ? (
                        <span className="text-[11px] text-[var(--t-font-tertiary)]">
                          {linkedDeals.length} closed
                        </span>
                      ) : (
                        <span className="text-[var(--t-font-light)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
