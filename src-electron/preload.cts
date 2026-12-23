import { contextBridge, ipcRenderer } from 'electron';
import { installNimiElectronRuntimeBridge } from '@nimiplatform/kit/shell/electron/preload-cjs';

installNimiElectronRuntimeBridge({ contextBridge, ipcRenderer });

contextBridge.exposeInMainWorld('twentyNimiHost', {
  getConnection: () => ipcRenderer.invoke('twenty:get-connection'),
  getReconnectHint: () => ipcRenderer.invoke('twenty:get-reconnect-hint'),
  testConnection: (input: { serverUrl: string; apiKey: string }) =>
    ipcRenderer.invoke('twenty:test-connection', input),
  saveConnection: (input: { serverUrl: string; apiKey: string; label?: string }) =>
    ipcRenderer.invoke('twenty:save-connection', input),
  disconnect: () => ipcRenderer.invoke('twenty:disconnect'),
});
