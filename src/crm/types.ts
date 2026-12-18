export type OpportunityStage =
  | 'incoming'
  | 'meeting'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export interface OpportunityStageMeta {
  readonly id: OpportunityStage;
  readonly label: string;
  readonly probability: number;
  readonly isOpen: boolean;
  readonly pillBg: string;
  readonly pillText: string;
  readonly dotColor: string;
}

export const OPPORTUNITY_STAGES: readonly OpportunityStageMeta[] = Object.freeze([
  {
    id: 'incoming',
    label: 'Incoming',
    probability: 0.15,
    isOpen: true,
    pillBg: 'var(--t-tag-gray-bg)',
    pillText: 'var(--t-tag-gray-text)',
    dotColor: '#7c7c85',
  },
  {
    id: 'meeting',
    label: 'Meeting',
    probability: 0.3,
    isOpen: true,
    pillBg: 'var(--t-tag-blue-bg)',
    pillText: 'var(--t-tag-blue-text)',
    dotColor: '#2563eb',
  },
  {
    id: 'proposal',
    label: 'Proposal',
    probability: 0.55,
    isOpen: true,
    pillBg: 'var(--t-tag-purple-bg)',
    pillText: 'var(--t-tag-purple-text)',
    dotColor: '#7c3aed',
  },
  {
    id: 'negotiation',
    label: 'Negotiation',
    probability: 0.8,
    isOpen: true,
    pillBg: 'var(--t-tag-amber-bg)',
    pillText: 'var(--t-tag-amber-text)',
    dotColor: '#d97706',
  },
  {
    id: 'won',
    label: 'Won',
    probability: 1.0,
    isOpen: false,
    pillBg: 'var(--t-tag-green-bg)',
    pillText: 'var(--t-tag-green-text)',
    dotColor: '#16a34a',
  },
  {
    id: 'lost',
    label: 'Lost',
    probability: 0.0,
    isOpen: false,
    pillBg: 'var(--t-tag-red-bg)',
    pillText: 'var(--t-tag-red-text)',
    dotColor: '#dc2626',
  },
]);

export const STAGE_MAP: Readonly<Record<OpportunityStage, OpportunityStageMeta>> =
  Object.freeze(
    Object.fromEntries(OPPORTUNITY_STAGES.map((stage) => [stage.id, stage])) as Record<
      OpportunityStage,
      OpportunityStageMeta
    >,
  );

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ActiveView = 'opportunities' | 'people' | 'companies' | 'tasks';
export type RecordKind = 'opportunity' | 'person' | 'company' | 'task';

export interface SelectedRecord {
  readonly kind: RecordKind;
  readonly id: string;
}

export interface Company {
  readonly id: string;
  readonly name: string;
  readonly domain: string;
  readonly arr: number;
  readonly employees: number;
  readonly city: string;
  readonly industry: string;
  readonly icp: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Person {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly jobTitle: string;
  readonly city: string;
  readonly companyId: string | null;
  readonly tags: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Opportunity {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly currency: 'USD';
  readonly stage: OpportunityStage;
  readonly probability: number;
  readonly closeDate: string;
  readonly companyId: string | null;
  readonly pointOfContactId: string | null;
  readonly owner: string;
  readonly nextStep: string;
  readonly lastActivityAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmTask {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly dueAt: string;
  readonly assignee: string;
  readonly companyId: string | null;
  readonly personId: string | null;
  readonly opportunityId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmNote {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly author: string;
  readonly companyId: string | null;
  readonly personId: string | null;
  readonly opportunityId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TwentyWorkspace {
  readonly schemaVersion: 1;
  readonly workspaceName: string;
  readonly companies: readonly Company[];
  readonly people: readonly Person[];
  readonly opportunities: readonly Opportunity[];
  readonly tasks: readonly CrmTask[];
  readonly notes: readonly CrmNote[];
  readonly updatedAt: string;
}

export function createCrmId(prefix: 'cmp' | 'per' | 'opp' | 'tsk' | 'not'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}
