import { act } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('../router/route', async () => {
    const { createMemoryRouter } = await import('react-router');
    return { default: createMemoryRouter([{ path: '*', element: null }]) };
});

// The address of the page for a new password has the code from the email behind the #.
it('keeps that code out of the visitor statistics', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    await act(() => import('../main'));

    const { vaq, siq } = window as unknown as Record<string, [string, (visit: object) => object][]>;
    const visit = { type: 'pageview', url: 'https://app.test/reset-password?a=1#head.body.sign' };
    for (const queue of [vaq, siq]) {
        const beforeSend = queue.find(([name]) => name === 'beforeSend')?.[1];
        expect(beforeSend?.(visit)).toEqual({ ...visit, url: 'https://app.test/reset-password?a=1' });
    }
});
