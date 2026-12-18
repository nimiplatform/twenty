import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import {
  computePipelineMetrics,
  findStaleOpportunities,
  formatCurrency,
  getPersonFullName,
  getStageProbability,
  isValidStage,
} from '../crm/metrics';
import {
  createCrmId,
  STAGE_MAP,
  type Company,
  type CrmNote,
  type CrmTask,
  type Opportunity,
  type OpportunityStage,
  type Person,
  type TaskPriority,
  type TwentyWorkspace,
} from '../crm/types';
import {
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  type RequireRuntimeFn,
} from './runtime';

export const SLOT_CRM_ANALYST = 'crm_analyst';

export const SAMPLE_CALL_NOTES =
  'Met Elena Park, VP Engineering at Nimbus Robotics (nimbus.ai). Exploring 40-seat Enterprise rollout worth $48,000 ARR, target close Jan 2027. Follow up with security questionnaire.';

export interface ExtractedCompanyDraft {
  readonly name: string;
  readonly domain: string;
  readonly arr: number;
  readonly employees: number;
  readonly city: string;
  readonly industry: string;
}

export interface ExtractedPersonDraft {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly jobTitle: string;
  readonly city: string;
  readonly tags: readonly string[];
}

export interface ExtractedOpportunityDraft {
  readonly name: string;
  readonly amount: number;
  readonly stage: OpportunityStage;
  readonly closeDate: string;
  readonly nextStep: string;
}

export interface ExtractedTaskDraft {
  readonly title: string;
  readonly body: string;
  readonly priority: TaskPriority;
  readonly dueAt: string;
}

export interface ExtractedCrmBundle {
  readonly company: ExtractedCompanyDraft | null;
  readonly person: ExtractedPersonDraft | null;
  readonly opportunity: ExtractedOpportunityDraft | null;
  readonly task: ExtractedTaskDraft | null;
  readonly noteTitle: string;
  readonly noteBody: string;
}

export type CrmExtractOutcome =
  | { readonly status: 'completed'; readonly extracted: ExtractedCrmBundle; readonly rawText: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string };

export type PipelineHealthOutcome =
  | { readonly status: 'completed'; readonly analysis: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string };

const MONTH_INDEX: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function addDaysIso(baseIso: string, days: number): string {
  const baseMs = Date.parse(`${baseIso.slice(0, 10)}T00:00:00Z`);
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(safeMs + days * 86_400_000).toISOString().slice(0, 10);
}

function normalizeIsoDate(raw: unknown, fallbackIso: string): string {
  if (typeof raw !== 'string') return fallbackIso;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const monthYear =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i.exec(
      trimmed,
    );
  if (monthYear) {
    const month = MONTH_INDEX[monthYear[1].toLowerCase()];
    const year = Number(monthYear[2]);
    if (month && year >= 2000 && year <= 2100) {
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    }
  }

  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }
  return fallbackIso;
}

function normalizeAmount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  if (typeof raw === 'string') {
    const lower = raw.toLowerCase().replace(/[,$\s]/g, '');
    const m = /^(\d+(?:\.\d+)?)(k|m)?/.exec(lower);
    if (m) {
      const base = Number(m[1]);
      if (Number.isFinite(base)) {
        const mult = m[2] === 'm' ? 1_000_000 : m[2] === 'k' ? 1_000 : 1;
        return Math.max(0, Math.round(base * mult));
      }
    }
  }
  return 0;
}

function normalizeStage(raw: unknown): OpportunityStage {
  if (isValidStage(raw)) return raw;
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (isValidStage(lower)) return lower;
    if (lower.includes('negotiat') || lower.includes('legal') || lower.includes('contract')) {
      return 'negotiation';
    }
    if (lower.includes('propos') || lower.includes('quote')) return 'proposal';
    if (lower.includes('meet') || lower.includes('discover') || lower.includes('demo') || lower.includes('qualif')) {
      return 'meeting';
    }
    if (lower.includes('won') || lower.includes('closed won')) return 'won';
    if (lower.includes('lost') || lower.includes('closed lost')) return 'lost';
  }
  return 'meeting';
}

function normalizePriority(raw: unknown): TaskPriority {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'high' || lower === 'urgent') return 'high';
    if (lower === 'low') return 'low';
  }
  return 'medium';
}

function normalizeDomain(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const tryParse = (str: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(str) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(candidate);
  if (direct) return direct;

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return tryParse(candidate.slice(start, end + 1));
  }
  return null;
}

function inferFallbackFromNotes(
  rawNotes: string,
  todayIso: string,
): ExtractedCrmBundle {
  const text = rawNotes.trim();
  const domainMatch = /\(([a-z0-9.-]+\.[a-z]{2,})\)|\b([a-z0-9-]+\.(?:ai|io|com|co|org|dev|app|finance|net))\b/i.exec(text);
  const domain = normalizeDomain(domainMatch?.[1] ?? domainMatch?.[2] ?? '');

  const companyMatch = /\bat\s+([A-Z][A-Za-z0-9&.-]+(?:\s+[A-Z][A-Za-z0-9&.-]+){0,3})/.exec(text);
  const companyName = companyMatch ? companyMatch[1].trim() : domain ? domain.split('.')[0] : '';

  const personMatch = /(?:Met|Spoke with|Call with|Email from)\s+([A-Z][a-z]+)\s+([A-Z][a-z'-]+)(?:,\s*([^.\n]+?)(?:\s+at\b|[.\n]))?/i.exec(text);
  const firstName = personMatch?.[1] ?? '';
  const lastName = personMatch?.[2] ?? '';
  const jobTitle = personMatch?.[3]?.trim() ?? '';

  const emailMatch = /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/.exec(text);
  const email =
    emailMatch?.[1] ??
    (firstName && lastName && domain
      ? `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${domain}`
      : '');

  const amountMatch = /\$\s*([\d,]+(?:\.\d+)?\s*[kKmM]?)/.exec(text);
  const amount = amountMatch ? normalizeAmount(amountMatch[1]) : 0;

  const closeMatch = /(?:target close|close(?: date)?(?:\s+in|\s+by)?)\s+([A-Za-z]+\s+\d{4}|\d{4}-\d{2}-\d{2})/i.exec(text);
  const closeDate = normalizeIsoDate(closeMatch?.[1], addDaysIso(todayIso, 60));

  const followUpMatch = /(?:Follow up|Next step|Action item|Todo|Send)\s*[:,-]?\s*([^.\n]+)/i.exec(text);
  const taskTitle = followUpMatch
    ? `${followUpMatch[0].trim().replace(/\.$/, '')}`
    : companyName
      ? `Follow up with ${firstName || companyName}`
      : 'Review discovery call notes';

  const formattedCompanyName = companyName
    ? companyName.charAt(0).toUpperCase() + companyName.slice(1)
    : '';

  return {
    company: formattedCompanyName
      ? {
          name: formattedCompanyName,
          domain,
          arr: amount,
          employees: 0,
          city: '',
          industry: 'Technology',
        }
      : null,
    person: firstName
      ? {
          firstName,
          lastName,
          email,
          jobTitle,
          city: '',
          tags: ['Discovery'],
        }
      : null,
    opportunity:
      formattedCompanyName || amount > 0
        ? {
            name: formattedCompanyName
              ? `${formattedCompanyName} Rollout`
              : 'New Discovery Opportunity',
            amount,
            stage: 'meeting',
            closeDate,
            nextStep: taskTitle,
          }
        : null,
    task: {
      title: taskTitle,
      body: text,
      priority: 'high',
      dueAt: addDaysIso(todayIso, 3),
    },
    noteTitle: formattedCompanyName
      ? `Discovery notes — ${formattedCompanyName}`
      : 'Call & email notes',
    noteBody: text,
  };
}

/**
 * Parses model output (JSON or fenced JSON) into a validated `ExtractedCrmBundle`,
 * filling safe defaults and falling back to deterministic extraction if the model returns prose.
 */
export function parseCrmExtractionOutput(
  rawText: string,
  fallbackRawNotes = '',
  todayIso: string = new Date().toISOString().slice(0, 10),
): ExtractedCrmBundle {
  const root = extractJsonObject(rawText);
  if (!root) {
    return inferFallbackFromNotes(fallbackRawNotes || rawText, todayIso);
  }

  const rawCompany =
    root.company && typeof root.company === 'object' && !Array.isArray(root.company)
      ? (root.company as Record<string, unknown>)
      : null;
  const rawPerson =
    root.person && typeof root.person === 'object' && !Array.isArray(root.person)
      ? (root.person as Record<string, unknown>)
      : null;
  const rawOpportunity =
    root.opportunity && typeof root.opportunity === 'object' && !Array.isArray(root.opportunity)
      ? (root.opportunity as Record<string, unknown>)
      : null;
  const rawTask =
    root.task && typeof root.task === 'object' && !Array.isArray(root.task)
      ? (root.task as Record<string, unknown>)
      : null;

  const companyName =
    rawCompany && typeof rawCompany.name === 'string' ? rawCompany.name.trim() : '';
  const companyDomain = rawCompany ? normalizeDomain(rawCompany.domain) : '';

  const company: ExtractedCompanyDraft | null = companyName
    ? {
        name: companyName,
        domain: companyDomain,
        arr: normalizeAmount(rawCompany?.arr),
        employees:
          typeof rawCompany?.employees === 'number' && Number.isFinite(rawCompany.employees)
            ? Math.max(0, Math.round(rawCompany.employees))
            : 0,
        city: typeof rawCompany?.city === 'string' ? rawCompany.city.trim() : '',
        industry:
          typeof rawCompany?.industry === 'string' && rawCompany.industry.trim()
            ? rawCompany.industry.trim()
            : 'Technology',
      }
    : null;

  let firstName =
    rawPerson && typeof rawPerson.firstName === 'string' ? rawPerson.firstName.trim() : '';
  let lastName =
    rawPerson && typeof rawPerson.lastName === 'string' ? rawPerson.lastName.trim() : '';
  if (!firstName && rawPerson && typeof rawPerson.name === 'string') {
    const parts = rawPerson.name.trim().split(/\s+/);
    firstName = parts[0] ?? '';
    lastName = parts.slice(1).join(' ');
  }

  const rawEmail =
    rawPerson && typeof rawPerson.email === 'string' ? rawPerson.email.trim() : '';
  const inferredEmail =
    rawEmail ||
    (firstName && lastName && companyDomain
      ? `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${companyDomain}`
      : '');

  const rawTags =
    rawPerson && Array.isArray(rawPerson.tags)
      ? rawPerson.tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim())
      : [];

  const person: ExtractedPersonDraft | null = firstName
    ? {
        firstName,
        lastName,
        email: inferredEmail,
        jobTitle:
          rawPerson && typeof rawPerson.jobTitle === 'string'
            ? rawPerson.jobTitle.trim()
            : rawPerson && typeof rawPerson.role === 'string'
              ? rawPerson.role.trim()
              : '',
        city:
          rawPerson && typeof rawPerson.city === 'string'
            ? rawPerson.city.trim()
            : company?.city ?? '',
        tags: rawTags.length > 0 ? rawTags.slice(0, 4) : ['Discovery'],
      }
    : null;

  const oppName =
    rawOpportunity && typeof rawOpportunity.name === 'string'
      ? rawOpportunity.name.trim()
      : '';
  const oppAmount = rawOpportunity ? normalizeAmount(rawOpportunity.amount) : 0;

  const opportunity: ExtractedOpportunityDraft | null =
    oppName || oppAmount > 0
      ? {
          name:
            oppName ||
            (company ? `${company.name} Expansion` : 'New Sales Opportunity'),
          amount: oppAmount,
          stage: normalizeStage(rawOpportunity?.stage),
          closeDate: normalizeIsoDate(
            rawOpportunity?.closeDate,
            addDaysIso(todayIso, 60),
          ),
          nextStep:
            rawOpportunity && typeof rawOpportunity.nextStep === 'string'
              ? rawOpportunity.nextStep.trim()
              : '',
        }
      : null;

  const taskTitle =
    rawTask && typeof rawTask.title === 'string' ? rawTask.title.trim() : '';
  const task: ExtractedTaskDraft | null = taskTitle
    ? {
        title: taskTitle,
        body:
          rawTask && typeof rawTask.body === 'string' && rawTask.body.trim()
            ? rawTask.body.trim()
            : fallbackRawNotes.trim(),
        priority: normalizePriority(rawTask?.priority),
        dueAt: normalizeIsoDate(rawTask?.dueAt, addDaysIso(todayIso, 3)),
      }
    : null;

  if (!company && !person && !opportunity && !task) {
    return inferFallbackFromNotes(fallbackRawNotes || rawText, todayIso);
  }

  const noteTitle =
    typeof root.noteTitle === 'string' && root.noteTitle.trim()
      ? root.noteTitle.trim()
      : company
        ? `Call notes — ${company.name}`
        : 'Extracted CRM note';

  const noteBody =
    typeof root.noteSummary === 'string' && root.noteSummary.trim()
      ? root.noteSummary.trim()
      : fallbackRawNotes.trim() || rawText.trim();

  return {
    company,
    person,
    opportunity,
    task,
    noteTitle,
    noteBody,
  };
}

export interface AppliedExtractionResult {
  readonly workspace: TwentyWorkspace;
  readonly companyId: string | null;
  readonly personId: string | null;
  readonly opportunityId: string | null;
  readonly taskId: string | null;
  readonly noteId: string;
  readonly summary: string;
}

/**
 * Commits an extracted CRM bundle into the workspace:
 * - Reuses existing Company by normalized domain or name (or creates one)
 * - Reuses existing Person by email (or creates one linked to the Company)
 * - Creates Opportunity linked to Company + Person
 * - Creates Follow-up Task & Timeline Note linked to all created/matched entities
 */
export function applyExtractedCrmRecords(
  workspace: TwentyWorkspace,
  extracted: ExtractedCrmBundle,
  nowIso: string = new Date().toISOString(),
): AppliedExtractionResult {
  const companies = [...workspace.companies];
  const people = [...workspace.people];
  const opportunities = [...workspace.opportunities];
  const tasks = [...workspace.tasks];
  const notes = [...workspace.notes];

  let companyId: string | null = null;
  const createdParts: string[] = [];

  if (extracted.company) {
    const existingCompany = companies.find((c) => {
      if (
        extracted.company?.domain &&
        c.domain &&
        normalizeDomain(c.domain) === normalizeDomain(extracted.company.domain)
      ) {
        return true;
      }
      return c.name.toLowerCase() === extracted.company?.name.toLowerCase();
    });

    if (existingCompany) {
      companyId = existingCompany.id;
      createdParts.push(`linked ${existingCompany.name}`);
    } else {
      const nextCompany: Company = {
        id: createCrmId('cmp'),
        name: extracted.company.name,
        domain: extracted.company.domain,
        arr: extracted.company.arr,
        employees: extracted.company.employees,
        city: extracted.company.city,
        industry: extracted.company.industry,
        icp: extracted.company.arr >= 25_000,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      companies.unshift(nextCompany);
      companyId = nextCompany.id;
      createdParts.push(`company ${nextCompany.name}`);
    }
  }

  let personId: string | null = null;
  if (extracted.person) {
    const existingPerson = extracted.person.email
      ? people.find(
          (p) => p.email.toLowerCase() === extracted.person?.email.toLowerCase(),
        )
      : undefined;

    if (existingPerson) {
      personId = existingPerson.id;
      createdParts.push(`linked ${getPersonFullName(existingPerson)}`);
    } else {
      const nextPerson: Person = {
        id: createCrmId('per'),
        firstName: extracted.person.firstName,
        lastName: extracted.person.lastName,
        email: extracted.person.email,
        phone: '',
        jobTitle: extracted.person.jobTitle,
        city: extracted.person.city,
        companyId,
        tags: [...extracted.person.tags],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      people.unshift(nextPerson);
      personId = nextPerson.id;
      createdParts.push(`contact ${getPersonFullName(nextPerson)}`);
    }
  }

  let opportunityId: string | null = null;
  if (extracted.opportunity) {
    const nextOpp: Opportunity = {
      id: createCrmId('opp'),
      name: extracted.opportunity.name,
      amount: extracted.opportunity.amount,
      currency: 'USD',
      stage: extracted.opportunity.stage,
      probability: getStageProbability(extracted.opportunity.stage),
      closeDate: extracted.opportunity.closeDate,
      companyId,
      pointOfContactId: personId,
      owner: 'Alex Rivera',
      nextStep: extracted.opportunity.nextStep || extracted.task?.title || '',
      lastActivityAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    opportunities.unshift(nextOpp);
    opportunityId = nextOpp.id;
    createdParts.push(
      `deal "${nextOpp.name}" (${formatCurrency(nextOpp.amount)})`,
    );
  }

  let taskId: string | null = null;
  if (extracted.task) {
    const nextTask: CrmTask = {
      id: createCrmId('tsk'),
      title: extracted.task.title,
      body: extracted.task.body,
      status: 'todo',
      priority: extracted.task.priority,
      dueAt: extracted.task.dueAt,
      assignee: 'Alex Rivera',
      companyId,
      personId,
      opportunityId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    tasks.unshift(nextTask);
    taskId = nextTask.id;
    createdParts.push('1 task');
  }

  const nextNote: CrmNote = {
    id: createCrmId('not'),
    title: extracted.noteTitle,
    body: extracted.noteBody,
    author: 'Alex Rivera',
    companyId,
    personId,
    opportunityId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  notes.unshift(nextNote);

  return {
    workspace: {
      ...workspace,
      companies,
      people,
      opportunities,
      tasks,
      notes,
      updatedAt: nowIso,
    },
    companyId,
    personId,
    opportunityId,
    taskId,
    noteId: nextNote.id,
    summary: `Saved to CRM: ${createdParts.join(', ')}.`,
  };
}

export function buildNoteExtractorMessages(
  rawNotes: string,
  todayIso: string = new Date().toISOString().slice(0, 10),
): readonly NimiLocalAppTextMessage[] {
  return [
    {
      role: 'system',
      text:
        'You are Twenty AI CRM Assistant. Extract structured B2B CRM entities from raw discovery call or email notes and respond ONLY with valid JSON (no prose outside the JSON object).\n' +
        `Today's date is ${todayIso}. Resolve relative or month-year close dates (e.g. "Jan 2027" -> "2027-01-31") to YYYY-MM-DD.\n` +
        'Required JSON schema:\n' +
        '{\n' +
        '  "company": { "name": "Company Name", "domain": "example.com", "arr": 48000, "employees": 0, "city": "", "industry": "Robotics" } | null,\n' +
        '  "person": { "firstName": "Elena", "lastName": "Park", "email": "elena.park@nimbus.ai", "jobTitle": "VP Engineering", "city": "", "tags": ["Decision Maker"] } | null,\n' +
        '  "opportunity": { "name": "Nimbus Robotics 40-Seat Enterprise Rollout", "amount": 48000, "stage": "incoming|meeting|proposal|negotiation|won|lost", "closeDate": "2027-01-31", "nextStep": "Send security questionnaire" } | null,\n' +
        '  "task": { "title": "Send security questionnaire to Elena Park", "body": "Follow up after discovery call", "priority": "low|medium|high", "dueAt": "YYYY-MM-DD" } | null,\n' +
        '  "noteTitle": "Short descriptive title",\n' +
        '  "noteSummary": "Clean 1-3 sentence CRM timeline note"\n' +
        '}',
    },
    {
      role: 'user',
      text: `Extract CRM records from these call/email notes:\n\n${rawNotes.trim()}`,
    },
  ];
}

export function buildPipelineHealthMessages(options: {
  readonly workspace: TwentyWorkspace;
  readonly focusOpportunityId?: string | null;
  readonly focusPrompt?: string;
  readonly todayIso?: string;
}): readonly NimiLocalAppTextMessage[] {
  const todayIso = options.todayIso ?? new Date().toISOString().slice(0, 10);
  const metrics = computePipelineMetrics(options.workspace.opportunities);
  const companyById = new Map(options.workspace.companies.map((c) => [c.id, c]));
  const personById = new Map(options.workspace.people.map((p) => [p.id, p]));
  const staleAlerts = findStaleOpportunities(options.workspace.opportunities, 10);

  const openDeals = options.workspace.opportunities.filter((o) => {
    if (!STAGE_MAP[o.stage].isOpen) return false;
    if (options.focusOpportunityId && o.id !== options.focusOpportunityId) return false;
    return true;
  });

  const dealPayload = openDeals.map((opp) => {
    const company = opp.companyId ? companyById.get(opp.companyId) : undefined;
    const contact = opp.pointOfContactId ? personById.get(opp.pointOfContactId) : undefined;
    const linkedNotes = options.workspace.notes
      .filter((n) => n.opportunityId === opp.id)
      .slice(0, 2)
      .map((n) => `${n.title}: ${n.body}`);
    const openTasks = options.workspace.tasks
      .filter((t) => t.opportunityId === opp.id && t.status !== 'done')
      .map((t) => `${t.title} (due ${t.dueAt}, ${t.priority})`);

    return {
      name: opp.name,
      company: company?.name ?? 'Unassigned',
      contact: contact
        ? `${getPersonFullName(contact)} (${contact.jobTitle || 'Contact'}, ${contact.email})`
        : 'Unassigned',
      stage: STAGE_MAP[opp.stage].label,
      amountUsd: opp.amount,
      probabilityPercent: Math.round(opp.probability * 100),
      closeDate: opp.closeDate,
      lastActivityAt: opp.lastActivityAt.slice(0, 10),
      nextStep: opp.nextStep,
      openTasks,
      recentNotes: linkedNotes,
    };
  });

  return [
    {
      role: 'system',
      text:
        'You are Twenty AI Pipeline Analyst & Sales Coach. Review the grounded B2B CRM pipeline data and produce a crisp, actionable brief with:\n' +
        '1. **Pipeline Health Snapshot** (total open vs weighted forecast, stage concentration, win-rate signal)\n' +
        '2. **Priority Follow-Ups & Risk Flags** (flag stale deals with >10 days silence, tight close dates, or unblocked security/legal steps)\n' +
        '3. **Personalized Outreach Email Drafts** (draft 1–2 concise, specific, ready-to-send follow-up emails referencing real contact names, roles, and next steps from the data)\n' +
        'Ground every dollar figure, contact name, and deal detail strictly in the provided CRM snapshot.',
    },
    {
      role: 'user',
      text:
        `As of: ${todayIso}\n` +
        `Active Pipeline: ${metrics.openCount} open deals totaling ${formatCurrency(metrics.totalOpenValue)} (Weighted Forecast: ${formatCurrency(metrics.weightedForecast)})\n` +
        `Closed Won: ${metrics.wonCount} (${formatCurrency(metrics.closedWonValue)}), Lost: ${metrics.lostCount}\n` +
        `Stale / Overdue Alerts: ${staleAlerts.map((a) => `${a.opportunity.name} (${a.reason})`).join('; ') || 'None'}\n` +
        (options.focusPrompt?.trim() ? `User focus: ${options.focusPrompt.trim()}\n` : '') +
        `\nOpportunities in Scope:\n${JSON.stringify(dealPayload, null, 2)}`,
    },
  ];
}

async function runCrmAnalystTurn(options: {
  readonly feature: string;
  readonly messages: readonly NimiLocalAppTextMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string }
> {
  const guardFn = options.requireRuntimeFn ?? guardNimiRuntime;
  const runtime = await guardFn({
    feature: options.feature,
    action: 'ai',
    slotId: SLOT_CRM_ANALYST,
    signal: options.signal,
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required' };
  }

  const { scope } = runtime;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'cancelled' };
  }

  let fullText = '';
  let aborted = false;

  const turnInput: NimiLocalAppTextTurnInput = {
    selection: { slotId: SLOT_CRM_ANALYST },
    messages: options.messages,
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
  };

  let stream;
  try {
    stream = await scope.client.ai.text.streamTurn(turnInput);
  } catch (error) {
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
    };
  }

  const cancelStream = () => {
    aborted = true;
    void Promise.resolve(stream.cancel()).catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (aborted || options.signal?.aborted || scope.signal.aborted) {
        return { status: 'cancelled' };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta?.(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI generation failed'}${hint}`,
        };
      } else if (event.type === 'completed') {
        return { status: 'completed', text: fullText };
      }
    }
    return aborted ? { status: 'cancelled' } : { status: 'completed', text: fullText };
  } catch (error) {
    if (aborted || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'cancelled' };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}

export async function streamExtractCrmRecords(options: {
  readonly rawNotes: string;
  readonly todayIso?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CrmExtractOutcome> {
  if (!options.rawNotes.trim()) {
    return {
      status: 'failed',
      message: 'Paste discovery call or email notes first.',
    };
  }

  const todayIso = options.todayIso ?? new Date().toISOString().slice(0, 10);
  const messages = buildNoteExtractorMessages(options.rawNotes, todayIso);
  const result = await runCrmAnalystTurn({
    feature: 'Extract CRM Records from Notes',
    messages,
    temperature: 0.15,
    maxTokens: 900,
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (result.status !== 'completed') {
    return result;
  }

  const extracted = parseCrmExtractionOutput(
    result.text,
    options.rawNotes,
    todayIso,
  );
  return { status: 'completed', extracted, rawText: result.text };
}

export async function streamPipelineHealth(options: {
  readonly workspace: TwentyWorkspace;
  readonly focusOpportunityId?: string | null;
  readonly focusPrompt?: string;
  readonly todayIso?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<PipelineHealthOutcome> {
  const openCount = options.workspace.opportunities.filter(
    (o) => STAGE_MAP[o.stage].isOpen,
  ).length;
  if (openCount === 0) {
    return {
      status: 'failed',
      message: 'No active open opportunities found in your pipeline yet.',
    };
  }

  const messages = buildPipelineHealthMessages({
    workspace: options.workspace,
    focusOpportunityId: options.focusOpportunityId,
    focusPrompt: options.focusPrompt,
    todayIso: options.todayIso,
  });

  const result = await runCrmAnalystTurn({
    feature: 'Analyze Pipeline & Draft Follow-ups',
    messages,
    temperature: 0.4,
    maxTokens: 1100,
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (result.status !== 'completed') {
    return result;
  }

  return { status: 'completed', analysis: result.text.trim() };
}
