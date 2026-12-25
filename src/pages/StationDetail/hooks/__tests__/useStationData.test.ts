import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../../i18n';

const fetchStationById = vi.fn();
vi.mock('../../../../api/stations', () => ({
    fetchStationById: (...args: unknown[]) => fetchStationById(...args),
}));

import { useStationData } from '../useStationData';

const found = (name: string) => ({ ok: true, station: { id: 's1', name } });

describe('useStationData', () => {
    beforeEach(() => fetchStationById.mockReset());

    it('loads the station and can refresh it in place', async () => {
        fetchStationById.mockResolvedValueOnce(found('Plaza'));
        const { result } = renderHook(() => useStationData('s1'));
        expect(result.current.loading).toBe(true);
        await waitFor(() => expect(result.current.station?.name).toBe('Plaza'));
        expect(result.current.loading).toBe(false);

        fetchStationById.mockResolvedValueOnce(found('Plaza 2'));
        await act(() => result.current.refresh());
        expect(result.current.station?.name).toBe('Plaza 2');
        // The browser may answer from its own copy for a while. That one is from before
        // the change that made the page ask again.
        expect(fetchStationById.mock.calls[1][1]).toMatchObject({ fresh: true });

        // A failed refresh leaves what is on screen alone.
        fetchStationById.mockResolvedValueOnce({ ok: false, station: null });
        await act(() => result.current.refresh());
        expect(result.current.station?.name).toBe('Plaza 2');
    });

    // Both used to say "station unavailable", with nothing to do but go back.
    it('tells a station that does not exist from one that did not load', async () => {
        fetchStationById.mockResolvedValueOnce({ ok: false, station: null, notFound: true });
        const missing = renderHook(() => useStationData('s1'));
        await waitFor(() => expect(missing.result.current.problem).toBe('notFound'));

        fetchStationById.mockResolvedValueOnce({ ok: false, station: null });
        const failed = renderHook(() => useStationData('s1'));
        await waitFor(() => expect(failed.result.current.problem).toBe('loadFailed'));

        fetchStationById.mockResolvedValueOnce(found('Plaza'));
        act(() => failed.result.current.retry());
        expect(failed.result.current.loading).toBe(true);
        await waitFor(() => expect(failed.result.current.station?.name).toBe('Plaza'));
        expect(failed.result.current.problem).toBeNull();
    });

    it('does not load again when only the language changes', async () => {
        fetchStationById.mockResolvedValue(found('Plaza'));
        const { result } = renderHook(() => useStationData('s1'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        await act(async () => {
            await i18n.changeLanguage('id');
        });
        expect(result.current.loading).toBe(false);
        expect(fetchStationById).toHaveBeenCalledTimes(1);
        await act(async () => {
            await i18n.changeLanguage('en');
        });
    });

    it('has nothing to load without an id', () => {
        const { result } = renderHook(() => useStationData(undefined));
        expect(result.current).toMatchObject({ loading: false, station: null, problem: 'notFound' });
        expect(fetchStationById).not.toHaveBeenCalled();
    });
});
