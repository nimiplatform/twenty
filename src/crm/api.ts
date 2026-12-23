import type {
  TwentyCompany,
  TwentyLiveSnapshot,
  TwentyNote,
  TwentyOpportunity,
  TwentyPerson,
  TwentyTask,
} from './types';

export const TWENTY_USER_CONFIRMED_HEADER = 'x-twenty-user-confirmed';

export class TwentyApiError extends Error {
  readonly statusCode: number;
  readonly endpoint: string;

  constructor(message: string, statusCode: number, endpoint: string) {
    super(message);
    this.name = 'TwentyApiError';
    this.statusCode = statusCode;
    this.endpoint = endpoint;
  }
}

export interface TwentyApiClientOptions {
  readonly proxyBaseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function nullableStr(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val : null;
}

function nullableNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() && Number.isFinite(Number(val))) return Number(val);
  return null;
}

function unwrapCollection(payload: unknown, pluralKey: string): Record<string, unknown>[] {
  const data = asObj(asObj(payload).data);
  const items = data[pluralKey];
  if (!Array.isArray(items)) return [];
  return items.filter(
    (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x)),
  );
}

function unwrapSingle(payload: unknown, key: string): Record<string, unknown> {
  const data = asObj(asObj(payload).data);
  return asObj(data[key] ?? data);
}

function normalizeCompany(raw: Record<string, unknown>): TwentyCompany {
  const domainObj = asObj(raw.domainName);
  const addressObj = asObj(raw.address);
  const revObj = asObj(raw.annualRevenue ?? raw.annualRecurringRevenue);
  return {
    id: str(raw.id),
    name: str(raw.name, 'Unnamed Company'),
    domainUrl: str(domainObj.primaryLinkUrl || domainObj.primaryLinkLabel),
    employees: nullableNum(raw.employees),
    city: str(addressObj.addressCity),
    annualRevenueMicros: nullableNum(revObj.amountMicros),
    currencyCode: str(revObj.currencyCode, 'USD'),
    createdAt: str(raw.createdAt),
  };
}

function normalizePerson(raw: Record<string, unknown>): TwentyPerson {
  const nameObj = asObj(raw.name);
  const firstName = str(nameObj.firstName);
  const lastName = str(nameObj.lastName);
  const emailsObj = asObj(raw.emails);
  const phonesObj = asObj(raw.phones);
  return {
    id: str(raw.id),
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`.trim() || str(raw.email, 'Unnamed Contact'),
    primaryEmail: str(emailsObj.primaryEmail || raw.email),
    primaryPhone: str(phonesObj.primaryPhoneNumber || raw.phone),
    jobTitle: str(raw.jobTitle),
    companyId: nullableStr(raw.companyId),
    createdAt: str(raw.createdAt),
  };
}

function normalizeOpportunity(raw: Record<string, unknown>): TwentyOpportunity {
  const amountObj = asObj(raw.amount);
  return {
    id: str(raw.id),
    name: str(raw.name, 'Untitled Opportunity'),
    stage: str(raw.stage, 'NEW'),
    amountMicros: nullableNum(amountObj.amountMicros),
    currencyCode: str(amountObj.currencyCode, 'USD'),
    closeDate: nullableStr(raw.closeDate),
    companyId: nullableStr(raw.companyId),
    pointOfContactId: nullableStr(raw.pointOfContactId),
    createdAt: str(raw.createdAt),
  };
}

function normalizeNote(raw: Record<string, unknown>): TwentyNote {
  const bodyObj = asObj(raw.bodyV2);
  return {
    id: str(raw.id),
    title: str(raw.title, 'Untitled Note'),
    bodyMarkdown: str(bodyObj.markdown || raw.body),
    createdAt: str(raw.createdAt),
    updatedAt: str(raw.updatedAt),
  };
}

function normalizeTask(raw: Record<string, unknown>): TwentyTask {
  const bodyObj = asObj(raw.bodyV2);
  return {
    id: str(raw.id),
    title: str(raw.title, 'Untitled Task'),
    bodyMarkdown: str(bodyObj.markdown || raw.body),
    status: str(raw.status, 'TODO'),
    dueAt: nullableStr(raw.dueAt),
    createdAt: str(raw.createdAt),
    updatedAt: str(raw.updatedAt),
  };
}

export function formatMicrosAmount(micros: number | null, currencyCode = 'USD'): string {
  if (micros === null) return '—';
  const units = micros / 1_000_000;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
      maximumFractionDigits: 0,
    }).format(units);
  } catch {
    return `${currencyCode} ${Math.round(units).toLocaleString()}`;
  }
}

export class TwentyApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: TwentyApiClientOptions) {
    this.baseUrl = options.proxyBaseUrl.replace(/\/+$/u, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async requestJson<T>(
    endpoint: string,
    init: {
      method?: 'GET' | 'POST' | 'PATCH';
      body?: Record<string, unknown>;
      userConfirmed?: boolean;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const method = init.method ?? 'GET';
    const headers: Record<string, string> = { accept: 'application/json' };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    if (init.userConfirmed) headers[TWENTY_USER_CONFIRMED_HEADER] = 'true';

    const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
      method,
      headers,
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: init.signal,
    });

    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const errObj = asObj(payload);
      const messages = Array.isArray(errObj.messages)
        ? errObj.messages.filter((x): x is string => typeof x === 'string').join('; ')
        : '';
      const msg =
        (typeof errObj.error === 'string' && errObj.error) ||
        messages ||
        (typeof errObj.message === 'string' && errObj.message) ||
        `Twenty API ${method} ${endpoint} failed (HTTP ${res.status}).`;
      throw new TwentyApiError(msg, res.status, endpoint);
    }
    return payload as T;
  }

  async listCompanies(signal?: AbortSignal): Promise<TwentyCompany[]> {
    const raw = await this.requestJson<unknown>('/rest/companies?limit=50', { signal });
    return unwrapCollection(raw, 'companies').map(normalizeCompany);
  }

  async listPeople(signal?: AbortSignal): Promise<TwentyPerson[]> {
    const raw = await this.requestJson<unknown>('/rest/people?limit=50', { signal });
    return unwrapCollection(raw, 'people').map(normalizePerson);
  }

  async listOpportunities(signal?: AbortSignal): Promise<TwentyOpportunity[]> {
    const raw = await this.requestJson<unknown>('/rest/opportunities?limit=50', { signal });
    return unwrapCollection(raw, 'opportunities').map(normalizeOpportunity);
  }

  async listNotes(signal?: AbortSignal): Promise<TwentyNote[]> {
    const raw = await this.requestJson<unknown>('/rest/notes?limit=50', { signal });
    return unwrapCollection(raw, 'notes').map(normalizeNote);
  }

  async listTasks(signal?: AbortSignal): Promise<TwentyTask[]> {
    const raw = await this.requestJson<unknown>('/rest/tasks?limit=50', { signal });
    return unwrapCollection(raw, 'tasks').map(normalizeTask);
  }

  async fetchWorkspaceSnapshot(signal?: AbortSignal): Promise<TwentyLiveSnapshot> {
    const [companies, people, opportunities, notes, tasks] = await Promise.all([
      this.listCompanies(signal),
      this.listPeople(signal),
      this.listOpportunities(signal),
      this.listNotes(signal).catch(() => []),
      this.listTasks(signal).catch(() => []),
    ]);
    return {
      fetchedAt: new Date().toISOString(),
      companies,
      people,
      opportunities,
      notes,
      tasks,
    };
  }

  async createNote(
    input: { title: string; markdown: string },
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<TwentyNote> {
    const raw = await this.requestJson<unknown>('/rest/notes', {
      method: 'POST',
      body: {
        title: input.title.trim(),
        bodyV2: { markdown: input.markdown.trim() },
      },
      userConfirmed,
      signal,
    });
    return normalizeNote(unwrapSingle(raw, 'createNote'));
  }

  async createTask(
    input: { title: string; markdown?: string; status?: string; dueAt?: string | null },
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<TwentyTask> {
    const raw = await this.requestJson<unknown>('/rest/tasks', {
      method: 'POST',
      body: {
        title: input.title.trim(),
        status: input.status ?? 'TODO',
        ...(input.markdown?.trim() ? { bodyV2: { markdown: input.markdown.trim() } } : {}),
        ...(input.dueAt ? { dueAt: input.dueAt } : {}),
      },
      userConfirmed,
      signal,
    });
    return normalizeTask(unwrapSingle(raw, 'createTask'));
  }

  async updateTaskStatus(
    taskId: string,
    status: string,
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<TwentyTask> {
    const raw = await this.requestJson<unknown>(`/rest/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: { status },
      userConfirmed,
      signal,
    });
    return normalizeTask(unwrapSingle(raw, 'updateTask'));
  }

  async updateOpportunityStage(
    opportunityId: string,
    stage: string,
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<TwentyOpportunity> {
    const raw = await this.requestJson<unknown>(
      `/rest/opportunities/${encodeURIComponent(opportunityId)}`,
      {
        method: 'PATCH',
        body: { stage },
        userConfirmed,
        signal,
      },
    );
    return normalizeOpportunity(unwrapSingle(raw, 'updateOpportunity'));
  }
}
