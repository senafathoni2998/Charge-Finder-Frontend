import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRequest } from '../useRequest';

type Answer = { ok: boolean; items: string[] };

describe('useRequest', () => {
    it('has nothing until the answer is in', async () => {
        const request = vi.fn(async (): Promise<Answer> => ({ ok: true, items: ['a'] }));
        const { result } = renderHook(() => useRequest(request));
        expect(result.current.result).toBeNull();
        await waitFor(() => expect(result.current.result).toEqual({ ok: true, items: ['a'] }));
        expect(request).toHaveBeenCalledTimes(1);
    });

    it('keeps what it has on screen while it asks again', async () => {
        const request = vi
            .fn<() => Promise<Answer>>()
            .mockResolvedValueOnce({ ok: true, items: ['a'] });
        const { result } = renderHook(() => useRequest(request));
        await waitFor(() => expect(result.current.result).not.toBeNull());

        let answer: (value: Answer) => void = () => {};
        request.mockReturnValueOnce(new Promise((done) => (answer = done)));
        let again: Promise<void> = Promise.resolve();
        act(() => {
            again = result.current.reload();
        });
        expect(result.current.result?.items).toEqual(['a']);
        await act(async () => {
            answer({ ok: true, items: ['b'] });
            await again;
        });
        expect(result.current.result?.items).toEqual(['b']);
    });

    it('clears a failure while it tries again', async () => {
        const request = vi
            .fn<() => Promise<Answer>>()
            .mockResolvedValueOnce({ ok: false, items: [] })
            .mockReturnValue(new Promise(() => {}));
        const { result } = renderHook(() => useRequest(request));
        await waitFor(() => expect(result.current.result?.ok).toBe(false));
        act(() => void result.current.reload());
        expect(result.current.result).toBeNull();
    });

    it('drops an answer that comes after it is gone', async () => {
        let signal: AbortSignal | undefined;
        const request = (given?: AbortSignal) => {
            signal = given;
            return new Promise<Answer>(() => {});
        };
        const { unmount } = renderHook(() => useRequest(request));
        unmount();
        expect(signal?.aborted).toBe(true);
    });
});
