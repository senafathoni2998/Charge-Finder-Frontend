import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthPage } from '..';

const show = () =>
    render(
        <MemoryRouter>
            <AuthPage title="Sign in">
                <p>The form</p>
            </AuthPage>
        </MemoryRouter>
    );

describe('AuthPage', () => {
    it('holds the form in the main part of the page', () => {
        show();
        expect(within(screen.getByRole('main')).getByText('The form')).toBeInTheDocument();
        expect(document.title).toBe('Sign in | Charge Finder Demo');
    });

    // Signing up had no way back to the map at all.
    it('leads back to the map', () => {
        show();
        expect(screen.getByRole('link', { name: /ChargeFinder/ })).toHaveAttribute('href', '/');
    });

    // These were the only two pages where the language could not be changed.
    it('can be read in the other language', async () => {
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Change language' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Indonesia' }));
        expect(await screen.findByRole('button', { name: 'Ubah bahasa' })).toBeInTheDocument();
    });
});
