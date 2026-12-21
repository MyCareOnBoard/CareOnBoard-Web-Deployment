import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CiLocation } from '@/lib/api/ci-tracker';
import type { MovementReport } from '@/lib/api/movements';

const mocks = vi.hoisted(() => ({
  log: {} as any,
  save: vi.fn(),
  submit: vi.fn(),
  navigate: vi.fn(),
  clientGoals: vi.fn(),
  listLocations: vi.fn(),
  shiftReports: vi.fn(),
}));

vi.mock('react-router', () => ({
  useLocation: () => ({ search: '?id=log-1' }),
  useNavigate: () => mocks.navigate,
  Link: ({ to, children, ...rest }: any) => <a href={to} {...rest}>{children}</a>,
}));

vi.mock('@/utils/auth', () => ({
  useAuth: () => ({ user: { fullName: 'Jamie DSP', agency: { name: 'Care Agency' } } }),
}));

vi.mock('@/pages/userPanel/notes/api', () => ({
  useGetSingleActivityLogQuery: () => ({ data: mocks.log, isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateOrUpdateActivityLogMutation: () => [mocks.save, { isLoading: false }],
  useSubmitActivityLogNotesMutation: () => [mocks.submit, { isLoading: false }],
  useUpdateActivityLogMutation: () => [() => ({ unwrap: async () => undefined })],
  useGetMyNotesQuery: () => ({ data: undefined }),
  useGetNoteCommentsQuery: () => ({ data: [] }),
  useGetNoteHistoryQuery: () => ({ data: [], isLoading: false }),
  useAddNoteCommentMutation: () => [vi.fn(), { isLoading: false }],
  useResolveNoteCommentMutation: () => [vi.fn(), { isLoading: false }],
}));

vi.mock('@/lib/api/ci-tracker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/ci-tracker')>();
  return {
    ...actual,
    ciApi: {
      ...actual.ciApi,
      clientGoals: (...args: any[]) => mocks.clientGoals(...args),
      listLocations: (...args: any[]) => mocks.listLocations(...args),
    },
  };
});

vi.mock('@/lib/api/movements', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/movements')>();
  return {
    ...actual,
    movementsApi: {
      ...actual.movementsApi,
      shiftReports: (...args: any[]) => mocks.shiftReports(...args),
    },
  };
});

import ActivitiesLogTemplate from './ActivitiesLogTemplate';

function makeReport(overrides: Partial<MovementReport> = {}): MovementReport {
  return {
    movementId: 'mov-1',
    clientRef: 'CL1234',
    purpose: 'Community outing',
    destination: 'Target',
    destinationAddress: '100 Promenade Blvd',
    startedAt: '2026-09-12T10:00:00Z',
    endedAt: '2026-09-12T11:00:00Z',
    minutes: 60,
    miles: 3.2,
    pointCount: 12,
    servicesDone: [],
    notes: '',
    droppedOffEarly: false,
    autoEnded: false,
    summary: 'Trip summary',
    ...overrides,
  };
}

function makeLocation(id: string, name: string): CiLocation {
  return { id, name, category: 'other', active: true };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(cleanup);

beforeEach(() => {
  mocks.navigate.mockReset();
  mocks.save.mockReset().mockImplementation(() => ({ unwrap: async () => ({ data: { id: 'saved-row-1' } }) }));
  mocks.submit.mockReset().mockImplementation(() => ({ unwrap: async () => undefined }));
  mocks.clientGoals.mockReset().mockResolvedValue({ approved: { goals: [] }, ispOutcomes: [] });
  mocks.listLocations.mockReset().mockResolvedValue([]);
  mocks.shiftReports.mockReset().mockResolvedValue([]);
  mocks.log = {
    id: 'log-1',
    employeeId: 'emp-1',
    activityType: 'community-inclusion',
    description: '',
    metadata: { clientId: 'client-1' },
    status: 'active',
    notes: [],
    submittedNotes: [],
    approvedNotes: [],
    serviceDate: '2026-09-12',
    shiftId: 'shift-1',
    shiftLocation: null,
    createdBy: 'emp-1',
    createdAt: '2026-09-12T08:00:00Z',
  };
});

describe('ActivitiesLogTemplate shift & trip place auto-complete and pre-fill', () => {
  it.each([
    { activityType: 'community-inclusion', inputName: 'Place', removeLabel: 'Remove place 2' },
    { activityType: 'day-habilitation', inputName: 'Where', removeLabel: 'Remove activity 2' },
    { activityType: 'prevocational-training', inputName: 'Where', removeLabel: 'Remove activity 2' },
  ])('pre-fills deduplicated shift and trip places without auto-saving for $activityType', async ({ activityType, inputName, removeLabel }) => {
    mocks.log.activityType = activityType;
    mocks.log.shiftLocation = {
      name: 'Somerset County Library',
      locationId: 'loc-lib',
      address: '1 Vogt Dr',
    };
    mocks.shiftReports.mockResolvedValue([
      makeReport({ movementId: 'm2', destination: 'Duke Farms', startedAt: '2026-09-12T13:00:00Z' }),
      makeReport({ movementId: 'm1', destination: 'somerset county library', startedAt: '2026-09-12T10:00:00Z' }),
      makeReport({ movementId: 'm3', destination: 'Target', startedAt: '2026-09-12T11:00:00Z' }),
    ]);

    render(<ActivitiesLogTemplate title="Weekly Log" />);

    await waitFor(() => {
      const inputs = screen.getAllByLabelText(inputName);
      expect(inputs).toHaveLength(3);
      inputs.forEach(input => expect(input.tagName).toBe('INPUT'));
      expect(inputs[0]).toHaveValue('Somerset County Library');
      expect(inputs[1]).toHaveValue('Target');
      expect(inputs[2]).toHaveValue('Duke Farms');
    });

    expect(mocks.shiftReports).toHaveBeenCalledWith('shift-1', expect.any(AbortSignal));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: removeLabel })).toBeInTheDocument();
  });

  it('falls back gracefully when shiftReports fails and aborts on unmount', async () => {
    mocks.log.shiftLocation = { name: 'Community Center', locationId: null, address: null };
    const signals: AbortSignal[] = [];
    mocks.shiftReports.mockImplementation((_shiftId: string, signal?: AbortSignal) => {
      if (signal) signals.push(signal);
      return Promise.reject(new Error('Network down'));
    });

    const { unmount } = render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      const inputs = screen.getAllByLabelText('Place');
      expect(inputs).toHaveLength(1);
      expect(inputs[0]).toHaveValue('Community Center');
    });
    expect(mocks.save).not.toHaveBeenCalled();

    unmount();
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every(signal => signal.aborted)).toBe(true);
  });

  it('does not overwrite existing draft notes, while still offering unused shift/trip chips', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.log.notes = [
      {
        id: 'draft-1',
        startDate: '2026-09-12',
        endDate: '2026-09-12',
        metadata: { location: 'YMCA', units: '4', activities: 'Swimming', strategies: 'Independent', notes: 'Great session' },
      },
    ];
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Target/ })).toBeInTheDocument();
    });

    const inputs = screen.getAllByLabelText('Place');
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toHaveValue('YMCA');
    expect(screen.getByRole('button', { name: /Somerset County Library/ })).toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: 'submittedNotes',
      patch: {
        submittedNotes: [
          { id: 'sub-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Submitted Place', units: '2', activities: 'Read', strategies: 'Independent', notes: 'Done' } },
        ],
      },
    },
    {
      label: 'approvedNotes',
      patch: {
        approvedNotes: [
          { id: 'app-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Approved Place', units: '2', activities: 'Walk', strategies: 'Independent', notes: 'Done' } },
        ],
      },
    },
    {
      label: 'non-active status',
      patch: {
        status: 'submitted',
      },
    },
  ])('does not pre-fill when $label exist (locked log)', async ({ patch }) => {
    mocks.log = {
      ...mocks.log,
      ...patch,
      shiftLocation: { name: 'Somerset County Library', locationId: 'loc-lib', address: null },
    };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByLabelText('Place')).not.toBeInTheDocument();
    expect(screen.queryByText('Somerset County Library')).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('never overwrites rows once the user has typed before shiftReports resolves', async () => {
    const reportsDeferred = deferred<MovementReport[]>();
    mocks.shiftReports.mockReturnValue(reportsDeferred.promise);

    render(<ActivitiesLogTemplate title="CI Log" />);

    const placeInput = await screen.findByRole('textbox', { name: 'Place' });
    fireEvent.change(placeInput, { target: { value: 'Manual Place' } });
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));

    await act(async () => {
      reportsDeferred.resolve([makeReport({ destination: 'Late Trip Stop' })]);
      await reportsDeferred.promise;
    });

    const inputs = screen.getAllByLabelText('Place');
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toHaveValue('Manual Place');
    // Late trip destination is still surfaced as a quick-pick chip and in the datalist.
    expect(screen.getByRole('button', { name: /Late Trip Stop/ })).toBeInTheDocument();
  });

  it('backfills matched saved locationId when listLocations arrives after pre-fill without triggering a save', async () => {
    const locationsDeferred = deferred<CiLocation[]>();
    mocks.listLocations.mockReturnValue(locationsDeferred.promise);
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: null, address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });
    expect(mocks.save).not.toHaveBeenCalled();

    await act(async () => {
      locationsDeferred.resolve([
        makeLocation('loc-lib', 'somerset county library'),
        makeLocation('loc-target', 'Target'),
      ]);
      await locationsDeferred.promise;
    });

    // Backfilling locationId must NOT trigger a backend save.
    expect(mocks.save).not.toHaveBeenCalled();

    // When the DSP edits another field on the row, the backfilled locationId is sent.
    const unitInputs = screen.getAllByRole('spinbutton', { name: 'Units (15 min)' });
    fireEvent.change(unitInputs[0], { target: { value: '4' } });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data.metadata).toMatchObject({
      location: 'Somerset County Library',
      locationId: 'loc-lib',
      units: '4',
    });
  });

  it('allows removing an extra unsaved pre-filled row and surfaces it back as a suggestion chip', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });

    // Both shift & trip places are already in rows, so no suggestion chips yet.
    expect(screen.queryByRole('group', { name: 'Suggested places from shift and trips' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove place 2' }));

    const remainingInputs = screen.getAllByLabelText('Place');
    expect(remainingInputs).toHaveLength(1);
    expect(remainingInputs[0]).toHaveValue('Somerset County Library');
    // Cannot remove the last remaining row.
    expect(screen.queryByRole('button', { name: /Remove place/ })).not.toBeInTheDocument();
    // Removed trip place re-appears as a one-tap chip.
    expect(screen.getByRole('button', { name: /Target/ })).toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('does not show remove button on already saved rows', async () => {
    mocks.log.notes = [
      { id: 'saved-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Library' } },
      { id: 'saved-2', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Park' } },
    ];

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });
    expect(screen.queryByRole('button', { name: /Remove place/ })).not.toBeInTheDocument();
  });

  it('populates datalist with shift > trip > saved options and handles quick-pick chips for empty and new rows', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.log.notes = [
      { id: 'draft-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: '' } },
    ];
    mocks.shiftReports.mockResolvedValue([
      makeReport({ movementId: 'm1', destination: 'Target', startedAt: '2026-09-12T10:30:00Z' }),
    ]);
    mocks.listLocations.mockResolvedValue([
      makeLocation('loc-lib', 'Somerset County Library'),
      makeLocation('loc-target', 'Target'),
      makeLocation('loc-farms', 'Duke Farms'),
    ]);

    const { container } = render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      const options = Array.from(container.querySelectorAll('#ci-saved-places option'));
      expect(options.map(option => option.getAttribute('value'))).toEqual([
        'Somerset County Library',
        'Target',
        'Duke Farms',
      ]);
      options.forEach(option => {
        expect(option).not.toHaveAttribute('label');
      });
    });

    const placeInput = screen.getByRole('combobox', { name: 'Place' });
    expect(placeInput.tagName).toBe('INPUT');
    expect(placeInput).toHaveAttribute('list', 'ci-saved-places');

    // First chip fills the existing empty Place row instead of creating an extra row.
    fireEvent.click(screen.getByRole('button', { name: /Somerset County Library/ }));
    await waitFor(() => {
      const inputs = screen.getAllByLabelText('Place');
      expect(inputs).toHaveLength(1);
      expect(inputs[0]).toHaveValue('Somerset County Library');
    });
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        metadata: expect.objectContaining({
          location: 'Somerset County Library',
          locationId: 'loc-lib',
        }),
      }),
    }));

    // Second chip adds a new row because row 1 now has a place, and attaches matched saved locationId.
    fireEvent.click(screen.getByRole('button', { name: /Target/ }));
    await waitFor(() => {
      const inputs = screen.getAllByLabelText('Place');
      expect(inputs).toHaveLength(2);
      expect(inputs[1]).toHaveValue('Target');
    });
    await waitFor(() => {
      expect(mocks.save).toHaveBeenLastCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          metadata: expect.objectContaining({
            location: 'Target',
            locationId: 'loc-target',
          }),
        }),
      }));
    });

    // All shift/trip suggestions are now entered, so the chip group disappears.
    expect(screen.queryByRole('group', { name: 'Suggested places from shift and trips' })).not.toBeInTheDocument();
  });

  it('saves unsaved pre-filled rows when the DSP clicks Save draft', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getByLabelText('Place')).toHaveValue('Somerset County Library');
    });
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data.metadata).toMatchObject({
      location: 'Somerset County Library',
      locationId: 'loc-lib',
    });
  });

  it('matches saved locationId when typing and clears locationId for custom text', async () => {
    mocks.log.shiftLocation = null;
    mocks.listLocations.mockResolvedValue([makeLocation('loc-farms', 'Duke Farms')]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Place' })).toHaveAttribute('list', 'ci-saved-places');
    });

    const input = screen.getByLabelText('Place');
    fireEvent.change(input, { target: { value: 'duke farms' } });
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data.metadata).toMatchObject({
      location: 'duke farms',
      locationId: 'loc-farms',
    });

    fireEvent.change(input, { target: { value: 'Corner Coffee Shop' } });
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1][0].data.metadata).toMatchObject({
      location: 'Corner Coffee Shop',
      locationId: null,
    });
  });

  it('does not auto-save untouched pre-filled rows when toggling Community Connections, while saving edited/saved rows', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });

    const friendsPill = screen.getByRole('button', { name: 'Friends' });
    fireEvent.click(friendsPill);

    expect(friendsPill).toHaveAttribute('aria-pressed', 'true');
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Remove place 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();

    // Edit row 1 directly so it saves (carrying the selected connection), while row 2 stays untouched pre-filled.
    const unitInputs = screen.getAllByRole('spinbutton', { name: 'Units (15 min)' });
    fireEvent.change(unitInputs[0], { target: { value: '4' } });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data.metadata).toMatchObject({
      location: 'Somerset County Library',
      units: '4',
      connections: ['Friends'],
    });

    // Toggling another connection persists only the saved/edited row, NOT the untouched pre-filled row 2.
    const familyPill = screen.getByRole('button', { name: 'Family' });
    fireEvent.click(familyPill);

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1][0].data).toMatchObject({
      id: 'saved-row-1',
      metadata: expect.objectContaining({
        location: 'Somerset County Library',
        connections: ['Friends', 'Family'],
      }),
    });
    expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();

    // Untouched pre-filled row 2 can still be removed cleanly.
    fireEvent.click(screen.getByRole('button', { name: 'Remove place 2' }));
    expect(screen.getAllByLabelText('Place')).toHaveLength(1);
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });

  it('hides the remove button while an initial save is in flight and resets error state when removing a failed row', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    const firstSave = deferred<{ data: { id: string } }>();
    mocks.save.mockImplementationOnce(() => ({ unwrap: () => firstSave.promise }));

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });
    expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();

    // Start saving row 2; while PUT /notes is in flight, its remove button must disappear.
    const unitInputs = screen.getAllByRole('spinbutton', { name: 'Units (15 min)' });
    fireEvent.change(unitInputs[1], { target: { value: '2' } });

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Remove place 2' })).not.toBeInTheDocument();
    });
    // Row 1 is not saving, so its remove button stays visible.
    expect(screen.getByRole('button', { name: 'Remove place 1' })).toBeInTheDocument();

    // Simulate network failure on row 2's initial save.
    await act(async () => {
      firstSave.reject(new Error('Network down'));
      await firstSave.promise.catch(() => undefined);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByText("Couldn't save")).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();
    });

    // Removing the failed unsaved row clears the stale error state because no failed saves remain.
    fireEvent.click(screen.getByRole('button', { name: 'Remove place 2' }));

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(1);
      expect(screen.queryByText("Couldn't save")).not.toBeInTheDocument();
      expect(screen.getByText('Not started yet')).toBeInTheDocument();
    });
  });

  it('resets error state back to saved when removing a failed row while another row is already saved', async () => {
    mocks.log.notes = [
      { id: 'draft-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Somerset County Library' } },
    ];
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);
    mocks.save.mockImplementationOnce(() => ({ unwrap: async () => { throw new Error('Offline'); } }));

    render(<ActivitiesLogTemplate title="CI Log" />);

    fireEvent.click(await screen.findByRole('button', { name: /Target/ }));

    await waitFor(() => {
      expect(screen.getByText("Couldn't save")).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove place 2' }));

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(1);
      expect(screen.queryByText("Couldn't save")).not.toBeInTheDocument();
      expect(screen.getByText('Draft saved')).toBeInTheDocument();
    });
  });

  it('renders suggestion chips with responsive height, truncation, title tooltip, nowrap label, and focus-visible ring', async () => {
    const longAddress = '12345 Very Long Community Center Boulevard, Suite 400, Bridgewater, NJ 08807';
    mocks.log.shiftLocation = { name: longAddress, locationId: null, address: longAddress };
    mocks.log.notes = [
      { id: 'draft-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'YMCA' } },
    ];

    render(<ActivitiesLogTemplate title="CI Log" />);

    const chip = await screen.findByRole('button', { name: new RegExp(longAddress) });
    expect(chip).toHaveClass('min-h-8', 'max-w-full', 'py-1', 'focus-visible:outline-none', 'focus-visible:ring-2', 'focus-visible:ring-[#007679]/30');
    expect(chip).not.toHaveClass('h-8');

    const nameSpan = screen.getByTitle(longAddress);
    expect(nameSpan).toHaveTextContent(longAddress);
    expect(nameSpan).toHaveClass('truncate');

    const sourceSpan = screen.getByText('From shift');
    expect(sourceSpan).toHaveClass('shrink-0', 'whitespace-nowrap');
  });

  it('fetches shiftReports once on unlocked weekly logs and skips listLocations and duplicate shiftReports on locked logs', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ purpose: 'Community outing', destination: 'Target' })]);

    const { unmount } = render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
      expect(screen.getByText('Movement report')).toBeInTheDocument();
      expect(screen.getByText('Community outing · Target')).toBeInTheDocument();
    });
    expect(mocks.shiftReports).toHaveBeenCalledTimes(1);
    expect(mocks.listLocations).toHaveBeenCalledTimes(1);

    unmount();
    mocks.shiftReports.mockClear();
    mocks.listLocations.mockClear();

    mocks.log = {
      ...mocks.log,
      status: 'submitted',
      submittedNotes: [
        { id: 'sub-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: 'Library', units: '2', activities: 'Read', strategies: 'Independent', notes: 'Done' } },
      ],
    };

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getByText('Movement report')).toBeInTheDocument();
      expect(screen.getByText('Community outing · Target')).toBeInTheDocument();
    });
    expect(mocks.listLocations).not.toHaveBeenCalled();
    expect(mocks.shiftReports).toHaveBeenCalledTimes(1);
  });

  it('persists matched locationId when listLocations resolves after an early edit or while a save is in flight', async () => {
    const locationsDeferred = deferred<CiLocation[]>();
    mocks.listLocations.mockReturnValue(locationsDeferred.promise);
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: null, address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    const firstSaveDeferred = deferred<{ data: { id: string } }>();
    mocks.save
      .mockImplementationOnce(() => ({ unwrap: () => firstSaveDeferred.promise }))
      .mockImplementation(() => ({ unwrap: async () => ({ data: { id: 'saved-row-1' } }) }));

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });

    // DSP edits row 1 before listLocations() resolves; initial PUT /notes is still in flight.
    const unitInputs = screen.getAllByRole('spinbutton', { name: 'Units (15 min)' });
    fireEvent.change(unitInputs[0], { target: { value: '4' } });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data).toMatchObject({
      id: '',
      metadata: expect.objectContaining({
        location: 'Somerset County Library',
        locationId: null,
        units: '4',
      }),
    });

    // listLocations() resolves while row 1's initial save is still in flight and row 2 is untouched.
    await act(async () => {
      locationsDeferred.resolve([
        makeLocation('loc-lib', 'Somerset County Library'),
        makeLocation('loc-target', 'Target'),
      ]);
      await locationsDeferred.promise;
    });

    // Complete row 1's first save; the chained backfill save must persist locationId onto the same row id.
    await act(async () => {
      firstSaveDeferred.resolve({ data: { id: 'saved-row-1' } });
      await firstSaveDeferred.promise;
    });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1][0].data).toMatchObject({
      id: 'saved-row-1',
      metadata: expect.objectContaining({
        location: 'Somerset County Library',
        locationId: 'loc-lib',
        units: '4',
      }),
    });

    // Untouched row 2 was backfilled locally without auto-saving and still keeps its remove button.
    expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();
  });

  it('persists matched locationId when listLocations resolves after an early edit already finished saving', async () => {
    const locationsDeferred = deferred<CiLocation[]>();
    mocks.listLocations.mockReturnValue(locationsDeferred.promise);
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: null, address: null };
    mocks.shiftReports.mockResolvedValue([makeReport({ destination: 'Target' })]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(2);
    });

    const unitInputs = screen.getAllByRole('spinbutton', { name: 'Units (15 min)' });
    fireEvent.change(unitInputs[0], { target: { value: '3' } });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0][0].data.metadata).toMatchObject({
      location: 'Somerset County Library',
      locationId: null,
      units: '3',
    });

    await act(async () => {
      locationsDeferred.resolve([
        makeLocation('loc-lib', 'Somerset County Library'),
        makeLocation('loc-target', 'Target'),
      ]);
      await locationsDeferred.promise;
    });

    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1][0].data).toMatchObject({
      id: 'saved-row-1',
      metadata: expect.objectContaining({
        location: 'Somerset County Library',
        locationId: 'loc-lib',
        units: '3',
      }),
    });
    expect(screen.getByRole('button', { name: 'Remove place 2' })).toBeInTheDocument();
  });

  it('moves focus to the remaining row Place input after removing a row', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.shiftReports.mockResolvedValue([
      makeReport({ movementId: 'm1', destination: 'Target', startedAt: '2026-09-12T10:00:00Z' }),
      makeReport({ movementId: 'm2', destination: 'Duke Farms', startedAt: '2026-09-12T11:00:00Z' }),
    ]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    await waitFor(() => {
      expect(screen.getAllByLabelText('Place')).toHaveLength(3);
    });

    // Removing row 3 (index 2) moves focus to row 2's Place input (index 1).
    fireEvent.click(screen.getByRole('button', { name: 'Remove place 3' }));
    await waitFor(() => {
      const inputs = screen.getAllByLabelText('Place');
      expect(inputs).toHaveLength(2);
      expect(inputs[1]).toHaveFocus();
    });

    // Removing row 1 (index 0) moves focus to the first remaining row's Place input.
    fireEvent.click(screen.getByRole('button', { name: 'Remove place 1' }));
    await waitFor(() => {
      const inputs = screen.getAllByLabelText('Place');
      expect(inputs).toHaveLength(1);
      expect(inputs[0]).toHaveValue('Target');
      expect(inputs[0]).toHaveFocus();
    });
  });

  it('moves focus to the target row Units input after picking a suggestion chip', async () => {
    mocks.log.shiftLocation = { name: 'Somerset County Library', locationId: 'loc-lib', address: null };
    mocks.log.notes = [
      { id: 'draft-1', startDate: '2026-09-12', endDate: '2026-09-12', metadata: { location: '' } },
    ];
    mocks.shiftReports.mockResolvedValue([
      makeReport({ movementId: 'm1', destination: 'Target', startedAt: '2026-09-12T10:00:00Z' }),
    ]);

    render(<ActivitiesLogTemplate title="CI Log" />);

    // Clicking a chip when an empty row exists fills that row and focuses its Units input.
    fireEvent.click(await screen.findByRole('button', { name: /Somerset County Library/ }));
    await waitFor(() => {
      const unitInputs = screen.getAllByLabelText('Units (15 min)');
      expect(unitInputs).toHaveLength(1);
      expect(unitInputs[0]).toHaveFocus();
    });

    // Clicking another chip when all rows are filled appends a new row and focuses the new row's Units input.
    fireEvent.click(screen.getByRole('button', { name: /Target/ }));
    await waitFor(() => {
      const unitInputs = screen.getAllByLabelText('Units (15 min)');
      expect(unitInputs).toHaveLength(2);
      expect(unitInputs[1]).toHaveFocus();
    });
  });
});
