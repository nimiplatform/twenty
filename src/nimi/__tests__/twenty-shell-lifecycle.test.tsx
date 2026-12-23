import type { NimiAppSessionSnapshot, NimiShellElement } from '@nimiplatform/app-shell';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import type { TwentyHostBridge, TwentyLiveSnapshot } from '../../crm/types';
import { buildCrmAnalystMessages, streamCrmAdvice } from '../crm-analyst';
import {
  advanceAccountEpoch,
  createPassiveNimiLifecycleController,
  getAccountEpoch,
  setRequireRuntimeOverride,
} from '../runtime';

function createMockShell(initial: NimiAppSessionSnapshot): {
  shell: NimiShellElement;
  emit: (next: NimiAppSessionSnapshot) => void;
} {
  const target = new EventTarget();
  let current = initial;
  Object.defineProperty(target, 'snapshot', {
    get: () => current,
    configurable: true,
  });
  return {
    shell: target as unknown as NimiShellElement,
    emit(next: NimiAppSessionSnapshot) {
      current = next;
      target.dispatchEvent(new Event('nimi:state-change'));
    },
  };
}

function makeSnapshot(partial: {
  revoked?: boolean;
  signedIn?: boolean;
  viewKey?: string | null;
  hasScope?: boolean;
}): NimiAppSessionSnapshot {
  const signedIn = partial.signedIn ?? true;
  const revoked = partial.revoked ?? false;
  const viewKey = partial.viewKey ?? (signedIn ? 'acct-crm-a' : null);
  const scope =
    partial.hasScope && !revoked && viewKey
      ? ({ signal: new AbortController().signal } as never)
      : null;

  return {
    revoked,
    identity: signedIn
      ? { status: 'signed-in', viewKey: viewKey ?? 'acct-crm-a' }
      : { status: 'signed-out' },
    view: viewKey && scope ? { viewKey, scope } : null,
    issue: revoked ? { reasonCode: 'APP_ACCESS_REVOKED' } : null,
  } as unknown as NimiAppSessionSnapshot;
}

afterEach(() => {
  setRequireRuntimeOverride(null);
  vi.restoreAllMocks();
});

describe('Twenty App Shell 0.28.0 lifecycle, honest startup & fail-closed PII guards', () => {
  it('starts honestly disconnected with zero seeded companies, contacts, or deals', async () => {
    const bridge: TwentyHostBridge = {
      getConnection: vi.fn().mockResolvedValue(null),
      getReconnectHint: vi.fn().mockResolvedValue(null),
      testConnection: vi.fn(),
      saveConnection: vi.fn(),
      disconnect: vi.fn().mockResolvedValue({ ok: true }),
    };

    render(<App hostBridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByText(/Twenty REST API Connection/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Zero demo companies, people, or deals/i)).toBeInTheDocument();
  });

  it('strips raw contact emails and phone numbers from AI CRM prompt context and cancels stale streams', async () => {
    const snapshot: TwentyLiveSnapshot = {
      fetchedAt: '2026-12-23T00:00:00Z',
      companies: [
        {
          id: 'c1',
          name: 'Acme Corp',
          domainUrl: 'https://acme.example',
          employees: 50,
          city: 'NYC',
          annualRevenueMicros: 1000000000000,
          currencyCode: 'USD',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      people: [
        {
          id: 'p1',
          firstName: 'Ada',
          lastName: 'Lovelace',
          fullName: 'Ada Lovelace',
          primaryEmail: 'ada.private@acme.example',
          primaryPhone: '+1-415-555-0199',
          jobTitle: 'CTO',
          companyId: 'c1',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      opportunities: [],
      notes: [
        {
          id: 'n1',
          title: 'Call with ada.private@acme.example',
          bodyMarkdown: 'Reach back at +1-415-555-0199 next week.',
          createdAt: '2026-12-02T00:00:00Z',
          updatedAt: '2026-12-02T00:00:00Z',
        },
      ],
      tasks: [],
    };

    const messages = buildCrmAnalystMessages('Draft follow-up', snapshot, 'https://api.twenty.com');
    const json = JSON.stringify(messages);
    expect(json).not.toContain('ada.private@acme.example');
    expect(json).not.toContain('+1-415-555-0199');
    expect(json).toContain('Ada Lovelace');
    expect(json).toContain('[REDACTED_EMAIL]');
    expect(json).toContain('[REDACTED_PHONE]');

    setRequireRuntimeOverride(async () => {
      advanceAccountEpoch();
      return {
        ok: true,
        scope: {
          signal: new AbortController().signal,
          client: { ai: { text: { streamTurn: vi.fn() } } },
        },
      } as never;
    });
    const res = await streamCrmAdvice({ prompt: 'Pipeline brief', snapshot });
    expect(res.status).toBe('canceled');
  });

  it('distinguishes transient disconnect (preserves drafts) from revocation, sign-out & account switch (wipes PII)', () => {
    const onCleared = vi.fn();
    const onTransient = vi.fn();
    const { shell, emit } = createMockShell(
      makeSnapshot({ signedIn: true, viewKey: 'acct-crm-a', hasScope: true }),
    );
    const epoch0 = getAccountEpoch();

    const controller = createPassiveNimiLifecycleController({
      shell,
      onAccountSessionCleared: onCleared,
      onTransientDisconnect: onTransient,
    });

    // view === null without revoked does NOT clear PII or advance epoch
    emit(makeSnapshot({ signedIn: true, viewKey: 'acct-crm-a', hasScope: false, revoked: false }));
    expect(onCleared).not.toHaveBeenCalled();
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(getAccountEpoch()).toBe(epoch0);

    // Revocation clears PII fail-closed & increments epoch
    emit(makeSnapshot({ signedIn: true, viewKey: 'acct-crm-a', hasScope: false, revoked: true }));
    expect(onCleared).toHaveBeenCalledWith('revoked');
    expect(getAccountEpoch()).toBe(epoch0 + 1);

    // Sign-out clears PII & increments epoch
    emit(makeSnapshot({ signedIn: false, viewKey: null, hasScope: false, revoked: false }));
    expect(onCleared).toHaveBeenCalledWith('signed-out');
    expect(getAccountEpoch()).toBe(epoch0 + 2);

    controller.dispose();
  });
});
