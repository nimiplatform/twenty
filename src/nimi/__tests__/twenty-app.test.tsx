import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { TWENTY_STORAGE_KEY } from '../../crm/storage';
import {
  registerActiveNimiOperation,
  setRequireRuntimeOverride,
  startPassiveNimiLifecycleObserver,
} from '../runtime';

describe('Twenty CRM App integration & non-intrusive Nimi lifecycle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setRequireRuntimeOverride(null);
  });

  afterEach(() => {
    setRequireRuntimeOverride(null);
    document.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  it('renders starter B2B workspace offline with KPIs and mounts zero <nimi-model-pill> outside the AI drawer', () => {
    const { container } = render(<App />);

    expect(screen.getByTestId('twenty-deal-count')).toHaveTextContent('6 open / 8 deals');
    expect(screen.getByTestId('twenty-pipeline-value')).toHaveTextContent('Weighted');
    expect(container.querySelector('nimi-model-pill')).toBeNull();
    expect(screen.queryByTestId('twenty-ai-drawer')).not.toBeInTheDocument();
  });

  it('switches across People, Companies, Tasks & Notes and opens the Record Detail slide-over', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('twenty-nav-people'));
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('maya.lin@northstar.io')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('twenty-person-row-per_maya'));
    expect(screen.getByTestId('twenty-record-drawer')).toBeInTheDocument();
    expect(screen.getByDisplayValue('maya.lin@northstar.io')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('twenty-nav-companies'));
    expect(screen.getByTestId('twenty-company-row-cmp_northstar')).toHaveTextContent(
      'Northstar Cloud',
    );
    expect(screen.getByText('northstar.io')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('twenty-nav-tasks'));
    expect(
      screen.getByText('Return redlined DPA & MSA to Solstice legal'),
    ).toBeInTheDocument();
  });

  it('moves an opportunity across Kanban stages and updates weighted pipeline value live', () => {
    render(<App />);

    const initialValue = screen.getByTestId('twenty-pipeline-value').textContent;
    const stageSelect = screen.getByLabelText(
      'Stage for Verve Robotics Field Service CRM',
    );
    expect(stageSelect).toHaveValue('incoming');

    fireEvent.change(stageSelect, { target: { value: 'negotiation' } });

    expect(stageSelect).toHaveValue('negotiation');
    expect(screen.getByTestId('twenty-pipeline-value').textContent).not.toBe(
      initialValue,
    );
  });

  it('opens AI CRM Assistant drawer, mounts <nimi-model-pill slot-id="crm_analyst">, extracts & saves a deal in 1 click', async () => {
    const mockJson = JSON.stringify({
      company: {
        name: 'Nimbus Robotics',
        domain: 'nimbus.ai',
        arr: 48000,
        employees: 85,
        city: 'San Jose',
        industry: 'Robotics',
      },
      person: {
        firstName: 'Elena',
        lastName: 'Park',
        email: 'elena.park@nimbus.ai',
        jobTitle: 'VP Engineering',
        tags: ['Decision Maker'],
      },
      opportunity: {
        name: 'Nimbus Robotics 40-Seat Enterprise Rollout',
        amount: 48000,
        stage: 'meeting',
        closeDate: '2027-01-31',
        nextStep: 'Send security questionnaire',
      },
      task: {
        title: 'Send security questionnaire to Elena Park',
        body: 'Follow up from discovery call',
        priority: 'high',
        dueAt: '2026-12-22',
      },
      noteTitle: 'Discovery call — Nimbus Robotics',
      noteSummary: '40-seat Enterprise rollout worth $48,000 ARR.',
    });

    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: new AbortController().signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield { type: 'delta', text: mockJson };
                  yield { type: 'completed' };
                },
              }),
            },
          },
        },
      } as never,
    }));

    render(<App />);

    fireEvent.click(screen.getByTestId('twenty-open-ai-btn'));
    const drawer = screen.getByTestId('twenty-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('crm_analyst');

    fireEvent.click(screen.getByTestId('twenty-ai-sample-btn'));
    expect(screen.getByTestId('twenty-ai-input')).toHaveValue(
      'Met Elena Park, VP Engineering at Nimbus Robotics (nimbus.ai). Exploring 40-seat Enterprise rollout worth $48,000 ARR, target close Jan 2027. Follow up with security questionnaire.',
    );

    fireEvent.click(screen.getByTestId('twenty-ai-extract-btn'));

    const saveBtn = await screen.findByTestId('twenty-ai-save-btn');
    expect(screen.getByText('Nimbus Robotics 40-Seat Enterprise Rollout')).toBeInTheDocument();

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByTestId('twenty-deal-count')).toHaveTextContent('7 open / 9 deals');
    });
  });

  it('surfaces stream failures inside twenty-ai-error', async () => {
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: new AbortController().signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'failed',
                    reasonCode: 'MODEL_UNAVAILABLE',
                    actionHint: 'Check local model runtime',
                  };
                },
              }),
            },
          },
        },
      } as never,
    }));

    render(<App />);
    fireEvent.click(screen.getByTestId('twenty-open-ai-btn'));
    fireEvent.click(screen.getByTestId('twenty-ai-sample-btn'));
    fireEvent.click(screen.getByTestId('twenty-ai-extract-btn'));

    const err = await screen.findByTestId('twenty-ai-error');
    expect(err).toHaveTextContent('MODEL_UNAVAILABLE');
  });

  it('retains local CRM workspace intact on transient nimi:scope-change({ scope: null, retained: true })', () => {
    const fakeShell = document.createElement('nimi-shell');
    document.body.appendChild(fakeShell);

    render(<App />);

    // Verify workspace is loaded and persisted
    expect(screen.getByTestId('twenty-deal-count')).toHaveTextContent('6 open / 8 deals');
    const savedBefore = window.localStorage.getItem(TWENTY_STORAGE_KEY);
    expect(savedBefore).toBeTruthy();

    // Register an active stream cancel spy and attach passive observer directly on the shell
    const cancelSpy = vi.fn();
    const transientSpy = vi.fn();
    registerActiveNimiOperation(cancelSpy);
    const stop = startPassiveNimiLifecycleObserver({
      resolveShell: async () => fakeShell as never,
      onTransientDisconnect: transientSpy,
    });

    // Fire transient disconnect event (scope: null, retained: true)
    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    // Active AI stream is cancelled, yet local CRM workspace & storage remain 100% intact
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('twenty-deal-count')).toHaveTextContent('6 open / 8 deals');
    expect(window.localStorage.getItem(TWENTY_STORAGE_KEY)).toBe(savedBefore);

    stop();
  });
});
