import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useElementHeight } from '../useElementHeight';

function Probe({ shown }: { shown: boolean }) {
    const [ref, height] = useElementHeight();
    return (
        <>
            <output>{height}</output>
            {shown ? <div ref={ref} data-testid="box" /> : null}
        </>
    );
}

describe('useElementHeight', () => {
    let measure: () => void;
    const disconnect = vi.fn();

    beforeEach(() => {
        disconnect.mockClear();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: () => void) {
                    measure = callback;
                }
                observe() {}
                disconnect = disconnect;
            }
        );
    });
    afterEach(() => vi.unstubAllGlobals());

    it('follows the height of the element and forgets it once it is gone', () => {
        const { container, getByTestId, rerender } = render(<Probe shown />);
        Object.defineProperty(getByTestId('box'), 'offsetHeight', { value: 88 });
        act(() => measure());
        expect(container.querySelector('output')).toHaveTextContent('88');

        rerender(<Probe shown={false} />);
        expect(disconnect).toHaveBeenCalled();
        expect(container.querySelector('output')).toHaveTextContent('0');
    });
});
