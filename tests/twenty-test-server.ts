import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockTwentyServerHandle {
  readonly baseUrl: string;
  readonly port: number;
  readonly notes: Array<Record<string, unknown>>;
  readonly tasks: Array<Record<string, unknown>>;
  readonly opportunities: Array<Record<string, unknown>>;
  readonly close: () => Promise<void>;
}

export async function startMockTwentyServer(options: {
  readonly validApiKey?: string;
  readonly redirectTargetUrl?: string;
} = {}): Promise<MockTwentyServerHandle> {
  const validApiKey = options.validApiKey ?? 'twenty_live_bearer_secret_999';

  const companies = [
    {
      id: 'comp-1',
      name: 'Acme Robotics',
      domainName: { primaryLinkUrl: 'https://acmerobotics.example' },
      employees: 140,
      address: { addressCity: 'San Francisco' },
      annualRevenue: { amountMicros: 4500000000000, currencyCode: 'USD' },
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];
  const people = [
    {
      id: 'per-1',
      name: { firstName: 'Grace', lastName: 'Hopper' },
      emails: { primaryEmail: 'grace.hopper@acmerobotics.example' },
      phones: { primaryPhoneNumber: '+1-415-555-0199' },
      jobTitle: 'VP Engineering',
      companyId: 'comp-1',
      createdAt: '2026-12-02T10:00:00Z',
    },
  ];
  const opportunities: Array<Record<string, unknown>> = [
    {
      id: 'opp-1',
      name: 'Enterprise Platform Rollout',
      stage: 'PROPOSAL',
      amount: { amountMicros: 120000000000, currencyCode: 'USD' },
      closeDate: '2027-01-31T00:00:00Z',
      companyId: 'comp-1',
      pointOfContactId: 'per-1',
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const notes: Array<Record<string, unknown>> = [
    {
      id: 'note-1',
      title: 'Discovery Call Recap',
      bodyV2: { markdown: 'Discussed SSO requirements with Grace.' },
      createdAt: '2026-12-15T10:00:00Z',
      updatedAt: '2026-12-15T10:00:00Z',
    },
  ];
  const tasks: Array<Record<string, unknown>> = [
    {
      id: 'task-1',
      title: 'Send security questionnaire',
      bodyV2: { markdown: 'Include SOC2 summary.' },
      status: 'TODO',
      dueAt: '2026-12-28T00:00:00Z',
      createdAt: '2026-12-16T10:00:00Z',
      updatedAt: '2026-12-16T10:00:00Z',
    },
  ];

  const readJsonBody = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  };

  const sendJson = (res: ServerResponse, statusCode: number, body: unknown) => {
    res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');

      if (url.pathname === '/rest/companies/redirect-trap') {
        res.writeHead(302, {
          location: options.redirectTargetUrl ?? 'https://evil.example.org/rest/people',
        });
        res.end();
        return;
      }

      if (req.headers.authorization !== `Bearer ${validApiKey}`) {
        sendJson(res, 401, { statusCode: 401, message: 'Unauthorized' });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/rest/companies') {
        sendJson(res, 200, { data: { companies }, totalCount: companies.length, pageInfo: {} });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/rest/people') {
        sendJson(res, 200, { data: { people }, totalCount: people.length, pageInfo: {} });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/rest/opportunities') {
        sendJson(res, 200, {
          data: { opportunities },
          totalCount: opportunities.length,
          pageInfo: {},
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/rest/notes') {
        sendJson(res, 200, { data: { notes }, totalCount: notes.length, pageInfo: {} });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/rest/notes') {
        const body = await readJsonBody(req);
        const now = new Date().toISOString();
        const created = {
          id: `note-${notes.length + 1}`,
          title: body.title ?? 'Untitled Note',
          bodyV2: body.bodyV2 ?? { markdown: '' },
          createdAt: now,
          updatedAt: now,
        };
        notes.push(created);
        sendJson(res, 201, { data: { createNote: created } });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/rest/tasks') {
        sendJson(res, 200, { data: { tasks }, totalCount: tasks.length, pageInfo: {} });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/rest/tasks') {
        const body = await readJsonBody(req);
        const now = new Date().toISOString();
        const created = {
          id: `task-${tasks.length + 1}`,
          title: body.title ?? 'Untitled Task',
          bodyV2: body.bodyV2 ?? { markdown: '' },
          status: body.status ?? 'TODO',
          dueAt: body.dueAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        tasks.push(created);
        sendJson(res, 201, { data: { createTask: created } });
        return;
      }
      const taskPatch = url.pathname.match(/^\/rest\/tasks\/([^/]+)$/);
      if (req.method === 'PATCH' && taskPatch) {
        const target = tasks.find((t) => t.id === taskPatch[1]);
        if (!target) {
          sendJson(res, 404, { message: 'Task not found' });
          return;
        }
        const body = await readJsonBody(req);
        Object.assign(target, body, { updatedAt: new Date().toISOString() });
        sendJson(res, 200, { data: { updateTask: target } });
        return;
      }
      const oppPatch = url.pathname.match(/^\/rest\/opportunities\/([^/]+)$/);
      if (req.method === 'PATCH' && oppPatch) {
        const target = opportunities.find((o) => o.id === oppPatch[1]);
        if (!target) {
          sendJson(res, 404, { message: 'Opportunity not found' });
          return;
        }
        const body = await readJsonBody(req);
        Object.assign(target, body);
        sendJson(res, 200, { data: { updateOpportunity: target } });
        return;
      }

      sendJson(res, 404, { message: `Unhandled Twenty path: ${url.pathname}` });
    })();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    port: address.port,
    notes,
    tasks,
    opportunities,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
