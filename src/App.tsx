import { useCallback, useEffect, useRef, useState } from 'react';
import { AiCrmDrawer } from './components/AiCrmDrawer';
import { ConnectTwentyView } from './components/ConnectTwentyView';
import { TwentyDashboard } from './components/TwentyDashboard';
import { TwentyApiClient } from './crm/api';
import type {
  TwentyConnectionInfo,
  TwentyHostBridge,
  TwentyLiveSnapshot,
  TwentyReconnectHint,
} from './crm/types';
import {
  abortAllActiveNimiOperations,
  createPassiveNimiLifecycleController,
  getAccountEpoch,
} from './nimi/runtime';

export interface AppProps {
  readonly hostBridge?: TwentyHostBridge | null;
}

export function App({ hostBridge }: AppProps = {}) {
  const bridge = hostBridge !== undefined ? hostBridge : (window.twentyNimiHost ?? null);

  const [booting, setBooting] = useState(true);
  const [connection, setConnection] = useState<TwentyConnectionInfo | null>(null);
  const [reconnectHint, setReconnectHint] = useState<TwentyReconnectHint | null>(null);
  const [snapshot, setSnapshot] = useState<TwentyLiveSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [transientNotice, setTransientNotice] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);

  const [noteDraftTitle, setNoteDraftTitle] = useState('');
  const [noteDraftBody, setNoteDraftBody] = useState('');

  const fetchAbortRef = useRef<AbortController | null>(null);

  const loadSnapshot = useCallback(async (conn: TwentyConnectionInfo) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    const startEpoch = getAccountEpoch();
    setLoading(true);
    setError(null);
    try {
      const client = new TwentyApiClient({ proxyBaseUrl: conn.proxyBaseUrl });
      const next = await client.fetchWorkspaceSnapshot(controller.signal);
      if (controller.signal.aborted || startEpoch !== getAccountEpoch()) return;
      setSnapshot(next);
    } catch (err) {
      if (controller.signal.aborted || startEpoch !== getAccountEpoch()) return;
      setError(err instanceof Error ? err.message : 'Unable to fetch Twenty CRM data.');
    } finally {
      if (fetchAbortRef.current === controller) {
        fetchAbortRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (!bridge) {
        if (active) setBooting(false);
        return;
      }
      try {
        const [conn, hint] = await Promise.all([
          bridge.getConnection(),
          bridge.getReconnectHint(),
        ]);
        if (!active) return;
        setConnection(conn);
        setReconnectHint(hint);
        if (conn) void loadSnapshot(conn);
      } finally {
        if (active) setBooting(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [bridge, loadSnapshot]);

  useEffect(() => {
    const lifecycle = createPassiveNimiLifecycleController({
      onAbortInFlightWork: () => {
        fetchAbortRef.current?.abort();
      },
      onTransientDisconnect: () => {
        setTransientNotice(
          'Nimi PC temporarily disconnected — your active Twenty CRM session and note drafts are preserved.',
        );
      },
      onAccountSessionCleared: (reason) => {
        // Fail-closed PII & credential cleanup on revocation, sign-out, or account switch.
        fetchAbortRef.current?.abort();
        abortAllActiveNimiOperations();
        setAiOpen(false);
        setConnection(null);
        setSnapshot(null);
        setNoteDraftTitle('');
        setNoteDraftBody('');
        setTransientNotice(null);
        setSessionRevision((n) => n + 1);
        setSessionNotice(
          reason === 'revoked'
            ? 'Nimi access was revoked. Twenty credentials and all in-memory contact PII were cleared.'
            : reason === 'account-switch'
              ? 'Nimi account switched. Previous CRM credentials and contact PII were cleared.'
              : 'Signed out of Nimi. Twenty credentials and in-memory contact PII were cleared.',
        );
        void bridge?.disconnect().catch(() => undefined);
      },
      onViewKeyChange: (viewKey) => {
        if (viewKey) setTransientNotice(null);
      },
    });
    return () => lifecycle.dispose();
  }, [bridge]);

  const handleConnected = (next: TwentyConnectionInfo) => {
    setSessionNotice(null);
    setTransientNotice(null);
    setReconnectHint(null);
    setConnection(next);
    void loadSnapshot(next);
  };

  const handleDisconnect = async () => {
    fetchAbortRef.current?.abort();
    abortAllActiveNimiOperations();
    setAiOpen(false);
    await bridge?.disconnect().catch(() => undefined);
    setConnection(null);
    setSnapshot(null);
    setNoteDraftTitle('');
    setNoteDraftBody('');
    setSessionRevision((n) => n + 1);
  };

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center text-sm">
        Initializing Twenty CRM Companion...
      </div>
    );
  }

  if (!connection) {
    return (
      <ConnectTwentyView
        hostBridge={bridge}
        reconnectHint={reconnectHint}
        sessionNotice={sessionNotice}
        onConnected={handleConnected}
      />
    );
  }

  return (
    <>
      <TwentyDashboard
        connection={connection}
        snapshot={snapshot}
        loading={loading}
        error={error}
        transientNotice={transientNotice}
        noteDraftTitle={noteDraftTitle}
        noteDraftBody={noteDraftBody}
        onNoteDraftTitleChange={setNoteDraftTitle}
        onNoteDraftBodyChange={setNoteDraftBody}
        onRefresh={() => loadSnapshot(connection)}
        onOpenAi={() => setAiOpen(true)}
        onDisconnect={handleDisconnect}
      />
      <AiCrmDrawer
        open={aiOpen}
        snapshot={snapshot}
        serverOrigin={connection.serverOrigin}
        sessionRevision={sessionRevision}
        onClose={() => setAiOpen(false)}
      />
    </>
  );
}

export default App;
