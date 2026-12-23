export interface TwentyCompany {
  readonly id: string;
  readonly name: string;
  readonly domainUrl: string;
  readonly employees: number | null;
  readonly city: string;
  readonly annualRevenueMicros: number | null;
  readonly currencyCode: string;
  readonly createdAt: string;
}

export interface TwentyPerson {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly fullName: string;
  readonly primaryEmail: string;
  readonly primaryPhone: string;
  readonly jobTitle: string;
  readonly companyId: string | null;
  readonly createdAt: string;
}

export interface TwentyOpportunity {
  readonly id: string;
  readonly name: string;
  readonly stage: string;
  readonly amountMicros: number | null;
  readonly currencyCode: string;
  readonly closeDate: string | null;
  readonly companyId: string | null;
  readonly pointOfContactId: string | null;
  readonly createdAt: string;
}

export interface TwentyNote {
  readonly id: string;
  readonly title: string;
  readonly bodyMarkdown: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TwentyTask {
  readonly id: string;
  readonly title: string;
  readonly bodyMarkdown: string;
  readonly status: string;
  readonly dueAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TwentyLiveSnapshot {
  readonly fetchedAt: string;
  readonly companies: readonly TwentyCompany[];
  readonly people: readonly TwentyPerson[];
  readonly opportunities: readonly TwentyOpportunity[];
  readonly notes: readonly TwentyNote[];
  readonly tasks: readonly TwentyTask[];
}

export interface TwentyConnectionInfo {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly label: string;
  readonly hasApiKey: true;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
  readonly proxyBaseUrl: string;
}

export interface TwentyReconnectHint {
  readonly serverUrl: string;
  readonly label: string;
  readonly reason: 'legacy-plaintext-purged' | 'encryption-unavailable' | 'session-only-reconnect';
}

export interface TwentyConnectionTestResult {
  readonly ok: boolean;
  readonly statusCode: number;
  readonly serverUrl?: string;
  readonly serverOrigin?: string;
  readonly companyCount?: number;
  readonly error?: string;
}

export interface TwentyHostBridge {
  readonly getConnection: () => Promise<TwentyConnectionInfo | null>;
  readonly getReconnectHint: () => Promise<TwentyReconnectHint | null>;
  readonly testConnection: (input: {
    serverUrl: string;
    apiKey: string;
  }) => Promise<TwentyConnectionTestResult>;
  readonly saveConnection: (input: {
    serverUrl: string;
    apiKey: string;
    label?: string;
  }) => Promise<TwentyConnectionInfo>;
  readonly disconnect: () => Promise<{ ok: boolean }>;
}
