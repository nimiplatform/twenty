// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  encodeTwentyProxyBaseUrl,
  handleTwentyProxyRequest,
  TWENTY_USER_CONFIRMED_HEADER,
  TwentyConnectionStore,
  TwentyOriginAllowlist,
  testTwentyConnection,
  type TwentySecretCipher,
} from '../src-electron/twenty-proxy';
import { TwentyApiClient } from '../src/crm/api';
import { startMockTwentyServer, type MockTwentyServerHandle } from './twenty-test-server';

const tempDirs: string[] = [];
const servers: MockTwentyServerHandle[] = [];

const mockCipher: TwentySecretCipher = {
  isAvailable: () => true,
  encrypt: (plain) => Buffer.from(`enc:${plain}`, 'utf8').toString('base64'),
  decrypt: (cipher) => {
    const decoded = Buffer.from(cipher, 'base64').toString('utf8');
    if (!decoded.startsWith('enc:')) throw new Error('Bad cipher');
    return decoded.slice(4);
  },
};

afterEach(async () => {
  while (servers.length > 0) await servers.pop()!.close();
  while (tempDirs.length > 0) await rm(tempDirs.pop()!, { force: true, recursive: true });
});

describe('Twenty CRM REST API loopback protocol, safeStorage & proxy guards', () => {
  it('verifies Bearer API key against /rest/companies?limit=1 and rejects unauthorized tokens', async () => {
    const server = await startMockTwentyServer();
    servers.push(server);

    const ok = await testTwentyConnection({
      serverUrl: server.baseUrl,
      apiKey: 'twenty_live_bearer_secret_999',
    });
    expect(ok.ok).toBe(true);
    expect(ok.companyCount).toBe(1);

    const bad = await testTwentyConnection({
      serverUrl: server.baseUrl,
      apiKey: 'invalid_key',
    });
    expect(bad.ok).toBe(false);
    expect(bad.statusCode).toBe(401);
  });

  it('encrypts Bearer key with safeStorage, avoids plaintext persistence, and purges legacy plaintext', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'twenty-store-'));
    tempDirs.push(dir);
    const connPath = path.join(dir, 'connection.json');
    const allowPath = path.join(dir, 'proxy-allowlist.json');

    const store = new TwentyConnectionStore(connPath, new TwentyOriginAllowlist(allowPath), mockCipher);
    await store.save({
      serverUrl: 'https://api.twenty.com',
      apiKey: 'Bearer twenty_secret_abc',
      label: 'Prod CRM',
    });
    const rawDisk = await readFile(connPath, 'utf8');
    expect(rawDisk).not.toContain('twenty_secret_abc');
    expect(rawDisk).toContain('apiKeyEncrypted');

    const reloaded = new TwentyConnectionStore(connPath, new TwentyOriginAllowlist(allowPath), mockCipher);
    const profile = await reloaded.load();
    expect(profile?.apiKey).toBe('twenty_secret_abc');

    await writeFile(
      connPath,
      JSON.stringify({ serverUrl: 'https://api.twenty.com', apiKey: 'plaintext_leaked' }),
      'utf8',
    );
    const purgeStore = new TwentyConnectionStore(connPath, new TwentyOriginAllowlist(allowPath), mockCipher);
    expect(await purgeStore.load()).toBeNull();
    expect(purgeStore.getReconnectHint()?.reason).toBe('legacy-plaintext-purged');
    expect(await readFile(connPath, 'utf8')).not.toContain('plaintext_leaked');
  });

  it('round-trips companies, people, deals, notes & tasks via loopback proxy and enforces confirmation', async () => {
    const server = await startMockTwentyServer();
    servers.push(server);

    const rendererOrigin = 'https://twenty.invalid';
    const allowlist = new TwentyOriginAllowlist(null, [server.baseUrl]);
    const proxyBase = encodeTwentyProxyBaseUrl(server.baseUrl, rendererOrigin);

    const proxiedFetch: typeof fetch = async (input, init) => {
      const req = new Request(typeof input === 'string' ? input : input.toString(), {
        ...init,
        headers: {
          ...(init?.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {}),
          origin: rendererOrigin,
        },
      });
      return handleTwentyProxyRequest(req, {
        allowlist,
        activeServerUrl: server.baseUrl,
        getActiveAuthHeaders: () => ({ authorization: 'Bearer twenty_live_bearer_secret_999' }),
        rendererOrigin,
      });
    };

    const client = new TwentyApiClient({ proxyBaseUrl: proxyBase, fetchImpl: proxiedFetch });
    const snap = await client.fetchWorkspaceSnapshot();
    expect(snap.companies[0]?.name).toBe('Acme Robotics');
    expect(snap.people[0]?.fullName).toBe('Grace Hopper');
    expect(snap.opportunities[0]?.stage).toBe('PROPOSAL');

    // Create real note & task
    const createdNote = await client.createNote(
      { title: 'Q1 Renewal Check-in', markdown: 'Confirmed annual seat count.' },
      true,
    );
    expect(createdNote.title).toBe('Q1 Renewal Check-in');
    expect(server.notes).toHaveLength(2);

    const createdTask = await client.createTask({ title: 'Send revised MSA' }, true);
    expect(createdTask.status).toBe('TODO');
    expect(server.tasks).toHaveLength(2);

    const updatedTask = await client.updateTaskStatus(createdTask.id, 'DONE', true);
    expect(updatedTask.status).toBe('DONE');

    const updatedOpp = await client.updateOpportunityStage('opp-1', 'CUSTOMER', true);
    expect(updatedOpp.stage).toBe('CUSTOMER');

    // Unconfirmed mutation rejected
    await expect(client.createNote({ title: 'Unconfirmed', markdown: '' }, false)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('blocks DELETE, non-allowlisted REST routes, SSRF metadata hosts, and cross-origin redirect leaks', async () => {
    const server = await startMockTwentyServer();
    servers.push(server);

    const rendererOrigin = 'https://twenty.invalid';
    const allowlist = new TwentyOriginAllowlist(null, [server.baseUrl]);
    const proxyBase = encodeTwentyProxyBaseUrl(server.baseUrl, rendererOrigin);
    const opts = {
      allowlist,
      activeServerUrl: server.baseUrl,
      getActiveAuthHeaders: () => ({ authorization: 'Bearer twenty_live_bearer_secret_999' }),
      rendererOrigin,
    };

    const delRes = await handleTwentyProxyRequest(
      new Request(`${proxyBase}/rest/people/per-1`, {
        method: 'DELETE',
        headers: { origin: rendererOrigin, [TWENTY_USER_CONFIRMED_HEADER]: 'true' },
      }),
      opts,
    );
    expect(delRes.status).toBe(405);

    const adminRes = await handleTwentyProxyRequest(
      new Request(`${proxyBase}/rest/workspaceMembers`, {
        method: 'GET',
        headers: { origin: rendererOrigin },
      }),
      opts,
    );
    expect(adminRes.status).toBe(403);

    const ssrfRes = await handleTwentyProxyRequest(
      new Request(`${rendererOrigin}/_twenty_proxy/http/169.254.169.254/latest/meta-data`, {
        method: 'GET',
        headers: { origin: rendererOrigin },
      }),
      opts,
    );
    expect(ssrfRes.status).toBe(403);

    const redirectRes = await handleTwentyProxyRequest(
      new Request(`${proxyBase}/rest/companies/redirect-trap`, {
        method: 'GET',
        headers: { origin: rendererOrigin },
      }),
      opts,
    );
    expect(redirectRes.status).toBe(403);
  });
});
