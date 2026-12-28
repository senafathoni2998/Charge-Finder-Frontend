import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { hasSeenDemoHint, markDemoHintSeen } from '../mainPageStorage';

describe('mainPageStorage', () => {
    const originalLocalStorage = globalThis.localStorage;

    beforeEach(() => {
        // Create a fresh localStorage mock for each test
        const localStorageMock = (() => {
            let store: Record<string, string> = {};
            return {
                getItem: (key: string) => store[key] ?? null,
                setItem: (key: string, value: string) => {
                    store[key] = value.toString();
                },
                removeItem: (key: string) => {
                    delete store[key];
                },
                clear: () => {
                    store = {};
                },
            };
        })();

        Object.defineProperty(globalThis, 'localStorage', {
            value: localStorageMock,
            writable: true,
        });
    });

    afterEach(() => {
        // Restore original localStorage
        Object.defineProperty(globalThis, 'localStorage', {
            value: originalLocalStorage,
            writable: true,
        });
    });

    describe('demo hint flag', () => {
        it('is false until marked, true afterwards', () => {
            expect(hasSeenDemoHint()).toBe(false);
            markDemoHintSeen();
            expect(hasSeenDemoHint()).toBe(true);
            expect(localStorage.getItem('cf_demo_hint_seen')).toBe('1');
        });

        it('treats a missing window as already seen (SSR-safe)', () => {
            const originalWindow = globalThis.window;
            delete (globalThis as any).window;

            expect(hasSeenDemoHint()).toBe(true);
            expect(() => markDemoHintSeen()).not.toThrow();

            (globalThis as any).window = originalWindow;
        });
    });
});
