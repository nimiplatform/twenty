import { isValidStage } from './metrics';
import { createStarterWorkspace } from './starterData';
import type { TwentyWorkspace } from './types';

export const TWENTY_STORAGE_KEY = 'twenty.nimi.workspace.v1';

export function isValidWorkspace(candidate: unknown): candidate is TwentyWorkspace {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const obj = candidate as Record<string, unknown>;
  if (
    !Array.isArray(obj.companies) ||
    !Array.isArray(obj.people) ||
    !Array.isArray(obj.opportunities) ||
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.notes)
  ) {
    return false;
  }

  for (const opp of obj.opportunities) {
    if (!opp || typeof opp !== 'object') return false;
    const record = opp as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string') return false;
    if (!isValidStage(record.stage)) return false;
  }

  return true;
}

export function loadWorkspace(): TwentyWorkspace {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createStarterWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(TWENTY_STORAGE_KEY);
    if (!raw) {
      const starter = createStarterWorkspace();
      saveWorkspace(starter);
      return starter;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidWorkspace(parsed)) {
      return createStarterWorkspace();
    }
    return parsed;
  } catch {
    return createStarterWorkspace();
  }
}

export function saveWorkspace(workspace: TwentyWorkspace): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TWENTY_STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

export function resetWorkspace(): TwentyWorkspace {
  const fresh = createStarterWorkspace();
  saveWorkspace(fresh);
  return fresh;
}
