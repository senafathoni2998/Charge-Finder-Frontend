import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGeoLocation } from '../geolocation-hook';

describe('useGeoLocation', () => {
    beforeEach(() => {
        // Mock navigator.geolocation
        const geolocationMock = {
            getCurrentPosition: vi.fn(),
        };
        Object.defineProperty(global.navigator, 'geolocation', {
            value: geolocationMock,
            writable: true,
        });
    });

    afterEach(() => {
         vi.restoreAllMocks();
    });

    it('should initialize with null state', () => {
        const { result } = renderHook(() => useGeoLocation());
        expect(result.current.loc).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it('should handle successful location retrieval', () => {
        const mockPosition = {
            coords: {
                latitude: 10,
                longitude: 20,
            },
        };
        (navigator.geolocation.getCurrentPosition as any).mockImplementation((success: any) => {
            success(mockPosition);
        });

        const { result } = renderHook(() => useGeoLocation());

        act(() => {
            result.current.request();
        });

        expect(result.current.loc).toEqual({ lat: 10, lng: 20 });
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it('should handle location error', () => {
         const mockError = { message: 'Permission denied' };
         (navigator.geolocation.getCurrentPosition as any).mockImplementation((success: any, error: any) => {
             error(mockError);
         });
 
         const { result } = renderHook(() => useGeoLocation());
 
         act(() => {
             result.current.request();
         });
 
         expect(result.current.loc).toBeNull();
         expect(result.current.loading).toBe(false);
         expect(result.current.error).toBe(
             "We couldn't get your location. Check that this site is allowed to use it, then try again."
         );
     });

    it('should handle not supported environment', () => {
        Object.defineProperty(global.navigator, 'geolocation', {
             value: undefined,
             writable: true
        });
        
        const { result } = renderHook(() => useGeoLocation());
        act(() => {
            result.current.request();
        });

        expect(result.current.error).toBe("This browser can't read your location.");
    });

    // It can take ten seconds. By then the person may have chosen something else.
    it('drops an answer that is not wanted any more', async () => {
        const { result } = renderHook(() => useGeoLocation());
        let found: unknown = 'nothing yet';
        act(() => void result.current.request().then((answer) => (found = answer)));
        expect(result.current.loading).toBe(true);
        act(() => result.current.cancel());
        expect(result.current.loading).toBe(false);

        const [success] = vi.mocked(navigator.geolocation.getCurrentPosition).mock.calls[0];
        await act(async () => success({ coords: { latitude: 10, longitude: 20 } } as never));
        expect(found).toBeNull();
        expect(result.current.loc).toBeNull();
    });

    it('takes a problem back when the location is not needed any more', () => {
        vi.mocked(navigator.geolocation.getCurrentPosition).mockImplementation((_done, fail) =>
            fail?.({} as never)
        );
        const { result } = renderHook(() => useGeoLocation());
        act(() => void result.current.request());
        expect(result.current.error).not.toBeNull();
        act(() => result.current.cancel());
        expect(result.current.error).toBeNull();
    });

    describe('requestIfAllowed', () => {
        const permission = (query: () => Promise<{ state: string }>) =>
            Object.defineProperty(global.navigator, 'permissions', {
                value: { query },
                configurable: true,
            });
        afterEach(() => {
            Reflect.deleteProperty(global.navigator, 'permissions');
        });

        it('reads the location when permission was given before', async () => {
            permission(() => Promise.resolve({ state: 'granted' }));
            const { result } = renderHook(() => useGeoLocation());
            await act(() => result.current.requestIfAllowed());
            expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
        });

        // Opening a page must not greet people with a permission question.
        it('does not make the browser ask', async () => {
            permission(() => Promise.resolve({ state: 'prompt' }));
            const { result } = renderHook(() => useGeoLocation());
            await act(() => result.current.requestIfAllowed());
            permission(() => Promise.reject(new TypeError('unsupported')));
            await act(() => result.current.requestIfAllowed());
            Reflect.deleteProperty(global.navigator, 'permissions');
            await act(() => result.current.requestIfAllowed());
            expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
        });
    });
});
