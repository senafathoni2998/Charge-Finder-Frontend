import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import NotFoundPage from '../index';

describe('NotFoundPage', () => {
    it('says which address does not exist, and leads to the map', () => {
        render(
            <MemoryRouter initialEntries={['/invalid-page']}>
                <Routes>
                    <Route path="/" element={<p>The map</p>} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </MemoryRouter>
        );
        expect(
            screen.getByRole('heading', { level: 1, name: '404 - Page not found' })
        ).toBeInTheDocument();
        expect(screen.getByText('Requested path: /invalid-page')).toBeInTheDocument();
        expect(document.title).toMatch(/^404 - Page not found/);
        // The hosting answers every address with 200, so this is all that search engines
        // have to go by.
        expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
            'content',
            'noindex, nofollow'
        );
        // The bar above has a button to go back, and that one works on a shared link.
        expect(screen.queryByText('Go back')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('link', { name: 'Back to map' }));
        expect(screen.getByText('The map')).toBeInTheDocument();
    });
});
