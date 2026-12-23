import { AlertTriangle, CheckCircle2, KeyRound, Lock, Server, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  TwentyConnectionInfo,
  TwentyConnectionTestResult,
  TwentyHostBridge,
  TwentyReconnectHint,
} from '../crm/types';
import { TwentyLogo } from './TwentyLogo';

interface ConnectTwentyViewProps {
  readonly hostBridge: TwentyHostBridge | null;
  readonly reconnectHint: TwentyReconnectHint | null;
  readonly sessionNotice: string | null;
  readonly onConnected: (connection: TwentyConnectionInfo) => void;
}

export function ConnectTwentyView({
  hostBridge,
  reconnectHint,
  sessionNotice,
  onConnected,
}: ConnectTwentyViewProps) {
  const [serverUrl, setServerUrl] = useState(reconnectHint?.serverUrl ?? 'https://api.twenty.com');
  const [apiKey, setApiKey] = useState('');
  const [label, setLabel] = useState(reconnectHint?.label ?? '');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TwentyConnectionTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTest = async () => {
    if (!hostBridge) {
      setErrorMessage('Native Electron host bridge is unavailable.');
      return;
    }
    setErrorMessage(null);
    setTestResult(null);
    setTesting(true);
    try {
      const result = await hostBridge.testConnection({ serverUrl, apiKey });
      setTestResult(result);
      if (!result.ok) setErrorMessage(result.error ?? 'Unable to verify Twenty CRM connection.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async (event: FormEvent) => {
    event.preventDefault();
    if (!hostBridge) {
      setErrorMessage('Native Electron host bridge is unavailable.');
      return;
    }
    setErrorMessage(null);
    setSaving(true);
    try {
      const verified = await hostBridge.testConnection({ serverUrl, apiKey });
      setTestResult(verified);
      if (!verified.ok) {
        setErrorMessage(verified.error ?? 'Connection verification failed.');
        return;
      }
      const saved = await hostBridge.saveConnection({
        serverUrl: verified.serverUrl ?? serverUrl,
        apiKey,
        label: label.trim() || undefined,
      });
      setApiKey('');
      onConnected(saved);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="min-h-full px-6 py-10"
      style={{ backgroundColor: 'var(--t-bg-tertiary)', color: 'var(--t-font-primary)' }}
    >
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center gap-3">
          <TwentyLogo size={40} />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Twenty CRM Companion</h1>
            <p className="text-sm" style={{ color: 'var(--t-font-secondary)' }}>
              Connect directly to Twenty Cloud or your self-hosted Twenty CRM REST API server.
            </p>
          </div>
        </div>

        {sessionNotice ? (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--t-warning-soft)',
              borderColor: 'var(--t-warning)',
              color: 'var(--t-font-primary)',
            }}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--t-warning)' }} />
            <span>{sessionNotice}</span>
          </div>
        ) : null}

        {reconnectHint ? (
          <div
            className="mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--t-accent-soft)',
              borderColor: 'var(--t-accent-border)',
            }}
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--t-accent)' }} />
            <div>
              <p className="font-medium">Re-enter your Twenty API Key to reconnect</p>
              <p className="mt-0.5" style={{ color: 'var(--t-font-secondary)' }}>
                {reconnectHint.reason === 'legacy-plaintext-purged'
                  ? 'A legacy plaintext credential was removed. Re-enter your Bearer API key to encrypt it with OS safeStorage.'
                  : reconnectHint.reason === 'encryption-unavailable'
                    ? 'OS credential decryption is currently unavailable. Re-enter your key for a session-only connection.'
                    : 'Your previous connection used session-only memory.'}
              </p>
            </div>
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleConnect(e)}
          className="rounded-2xl border p-6 shadow-sm"
          style={{ backgroundColor: 'var(--t-bg-primary)', borderColor: 'var(--t-border-medium)' }}
        >
          <div
            className="mb-5 flex items-center justify-between border-b pb-4"
            style={{ borderColor: 'var(--t-border-light)' }}
          >
            <h2 className="text-base font-semibold">Twenty REST API Connection</h2>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{ backgroundColor: 'var(--t-bg-tertiary)', color: 'var(--t-font-secondary)' }}
            >
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--t-success)' }} />
              Electron safeStorage
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="twenty-server-url" className="mb-1.5 block text-xs font-medium">
                Twenty Server URL
              </label>
              <div className="relative">
                <Server
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4"
                  style={{ color: 'var(--t-font-tertiary)' }}
                />
                <input
                  id="twenty-server-url"
                  type="url"
                  required
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://api.twenty.com or https://crm.example.com"
                  className="w-full rounded-lg border py-2 pr-3 pl-9 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--t-bg-secondary)',
                    borderColor: 'var(--t-border-strong)',
                  }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="twenty-api-key" className="mb-1.5 block text-xs font-medium">
                Workspace API Key (<code>Authorization: Bearer</code>)
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4"
                  style={{ color: 'var(--t-font-tertiary)' }}
                />
                <input
                  id="twenty-api-key"
                  type="password"
                  required
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="eyJhbGci..."
                  className="w-full rounded-lg border py-2 pr-3 pl-9 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--t-bg-secondary)',
                    borderColor: 'var(--t-border-strong)',
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--t-font-tertiary)' }}>
                Create in Twenty under Settings → API &amp; Webhooks. Stored exclusively via OS
                safeStorage; contact PII is never persisted to localStorage.
              </p>
            </div>

            <div>
              <label htmlFor="twenty-label" className="mb-1.5 block text-xs font-medium">
                Workspace Label (optional)
              </label>
              <input
                id="twenty-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Production CRM"
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--t-bg-secondary)',
                  borderColor: 'var(--t-border-strong)',
                }}
              />
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--t-danger-soft)',
                borderColor: 'var(--t-danger)',
                color: 'var(--t-danger)',
              }}
            >
              {errorMessage}
            </div>
          ) : null}

          {testResult?.ok ? (
            <div
              className="mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--t-success-soft)',
                borderColor: 'var(--t-success)',
                color: 'var(--t-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Verified Twenty REST API at <strong>{testResult.serverOrigin}</strong> (
                {testResult.companyCount ?? 0} companies visible).
              </span>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing || saving || !apiKey.trim()}
              className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
              style={{ borderColor: 'var(--t-border-strong)' }}
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="submit"
              disabled={testing || saving || !apiKey.trim()}
              className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--t-accent)' }}
            >
              {saving ? 'Connecting...' : 'Verify & Connect'}
            </button>
          </div>
        </form>

        <div
          className="mt-6 rounded-xl border p-4 text-xs"
          style={{
            backgroundColor: 'var(--t-bg-secondary)',
            borderColor: 'var(--t-border-medium)',
            color: 'var(--t-font-secondary)',
          }}
        >
          <p className="font-semibold" style={{ color: 'var(--t-font-primary)' }}>
            Honest Disconnected CRM Companion &amp; PII Protection
          </p>
          <p className="mt-1">
            Zero demo companies, people, or deals are seeded locally. Contact records stay in memory
            and are wiped fail-closed on disconnect, Nimi sign-out, access revocation, or account
            switch.
          </p>
        </div>
      </div>
    </div>
  );
}
