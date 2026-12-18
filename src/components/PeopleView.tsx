import { Building2, Mail, MapPin, Tag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getInitials, getPersonFullName } from '../crm/metrics';
import {
  STAGE_MAP,
  type Company,
  type Opportunity,
  type Person,
} from '../crm/types';

export interface PeopleViewProps {
  readonly people: readonly Person[];
  readonly companies: readonly Company[];
  readonly opportunities: readonly Opportunity[];
  readonly searchQuery: string;
  readonly onSelectPerson: (id: string) => void;
  readonly onSelectCompany: (id: string) => void;
}

const AVATAR_PALETTE = [
  { bg: '#e8f1ff', text: '#1d4ed8' },
  { bg: '#f3ecff', text: '#6d28d9' },
  { bg: '#e7f8ee', text: '#15803d' },
  { bg: '#fef3dc', text: '#b45309' },
  { bg: '#fdecec', text: '#b91c1c' },
  { bg: '#f1f1f2', text: '#3f3f46' },
];

function avatarTone(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function PeopleView({
  people,
  companies,
  opportunities,
  searchQuery,
  onSelectPerson,
  onSelectCompany,
}: PeopleViewProps) {
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const companyById = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies],
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of people) {
      for (const t of p.tags) set.add(t);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [people]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return people.filter((person) => {
      if (selectedTag !== 'all' && !person.tags.includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      const companyName = person.companyId
        ? (companyById.get(person.companyId)?.name ?? '')
        : '';
      return (
        getPersonFullName(person).toLowerCase().includes(q) ||
        person.email.toLowerCase().includes(q) ||
        person.jobTitle.toLowerCase().includes(q) ||
        person.city.toLowerCase().includes(q) ||
        companyName.toLowerCase().includes(q) ||
        person.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [people, selectedTag, searchQuery, companyById]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Tag Filter Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--t-border-light)] bg-[var(--t-bg-secondary)] px-5 py-2">
        <Tag className="mr-1 h-3.5 w-3.5 text-[var(--t-font-tertiary)]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setSelectedTag('all')}
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
            selectedTag === 'all'
              ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)]'
              : 'text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)]'
          }`}
        >
          All ({people.length})
        </button>
        {allTags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
              selectedTag === tag
                ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)]'
                : 'text-[var(--t-font-secondary)] hover:bg-[var(--t-bg-hover)]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Dense Contacts Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 border-b border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] text-[11px] font-medium text-[var(--t-font-tertiary)]">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Company</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Role</th>
              <th className="px-3 py-2 font-medium">City</th>
              <th className="px-3 py-2 font-medium">Tags</th>
              <th className="px-3 py-2 text-right font-medium">Open Deals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--t-border-light)]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-[12px] text-[var(--t-font-tertiary)]"
                >
                  No contacts match your current filter.
                </td>
              </tr>
            ) : (
              filtered.map((person) => {
                const fullName = getPersonFullName(person);
                const company = person.companyId
                  ? companyById.get(person.companyId)
                  : undefined;
                const openDeals = opportunities.filter(
                  (o) => o.pointOfContactId === person.id && STAGE_MAP[o.stage].isOpen,
                ).length;
                const tone = avatarTone(person.id);

                return (
                  <tr
                    key={person.id}
                    data-testid={`twenty-person-row-${person.id}`}
                    onClick={() => onSelectPerson(person.id)}
                    className="cursor-pointer transition-colors hover:bg-[var(--t-bg-hover)]"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: tone.bg, color: tone.text }}
                        >
                          {getInitials(fullName)}
                        </span>
                        <span className="font-medium text-[var(--t-font-primary)]">
                          {fullName}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      {company ? (
                        <button
                          type="button"
                          onClick={() => onSelectCompany(company.id)}
                          className="inline-flex items-center gap-1.5 rounded border border-[var(--t-border-medium)] bg-[var(--t-bg-secondary)] px-2 py-0.5 text-[12px] text-[var(--t-font-primary)] hover:border-[var(--t-accent-border)] hover:bg-[var(--t-accent-soft)]"
                        >
                          <Building2
                            className="h-3 w-3 text-[var(--t-font-tertiary)]"
                            aria-hidden="true"
                          />
                          <span>{company.name}</span>
                        </button>
                      ) : (
                        <span className="text-[var(--t-font-light)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {person.email ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--t-font-secondary)]">
                          <Mail
                            className="h-3 w-3 text-[var(--t-font-tertiary)]"
                            aria-hidden="true"
                          />
                          <span>{person.email}</span>
                        </span>
                      ) : (
                        <span className="text-[var(--t-font-light)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--t-font-secondary)]">
                      {person.jobTitle || <span className="text-[var(--t-font-light)]">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--t-font-secondary)]">
                      {person.city ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin
                            className="h-3 w-3 text-[var(--t-font-tertiary)]"
                            aria-hidden="true"
                          />
                          {person.city}
                        </span>
                      ) : (
                        <span className="text-[var(--t-font-light)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {person.tags.length > 0 ? (
                          person.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-[var(--t-tag-gray-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--t-tag-gray-text)]"
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="text-[var(--t-font-light)]">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--t-font-secondary)]">
                      {openDeals > 0 ? openDeals : '—'}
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
