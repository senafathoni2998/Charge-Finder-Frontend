import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PasswordField } from '..';

describe('PasswordField', () => {
    it('hides what is typed until asked', () => {
        render(<PasswordField label="Password" name="password" />);
        const field = screen.getByLabelText('Password');
        expect(field).toHaveAttribute('type', 'password');
        expect(field).toHaveAttribute('name', 'password');
        fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
        expect(field).toHaveAttribute('type', 'text');
        fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
        expect(field).toHaveAttribute('type', 'password');
    });

    it('can start with an icon, like the fields around it', () => {
        render(<PasswordField label="Password" startAdornment={<svg data-testid="lock" />} />);
        expect(screen.getByTestId('lock')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument();
    });
});
