import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AddUserHeader from '../AddUserHeader';

describe('AddUserHeader', () => {
    it('should render default title', () => {
        render(<AddUserHeader />);
        expect(screen.getByRole('heading', { level: 1, name: 'Add user' })).toBeInTheDocument();
        // Nothing is sent to the new user.
        expect(screen.getByText(/Tell its owner this email and password/)).toBeInTheDocument();
    });

    it('should render custom props', () => {
        render(<AddUserHeader title="New Title" subtitle="Subtitle" />);
        expect(screen.getByText('New Title')).toBeInTheDocument();
        expect(screen.getByText('Subtitle')).toBeInTheDocument();
    });
});
