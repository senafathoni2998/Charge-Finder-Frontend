import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProfileOverviewCard from '../ProfileOverviewCard';

describe('ProfileOverviewCard', () => {
    it('says who is signed in', () => {
        render(
            <ProfileOverviewCard
                name="John Doe"
                email="john@example.com"
                region="Bandung"
                avatarUrl={null}
            />
        );
        expect(screen.getByRole('heading', { level: 1, name: 'John Doe' })).toBeInTheDocument();
        expect(screen.getAllByText('john@example.com')).toHaveLength(1);
        expect(screen.getByText('Bandung')).toBeInTheDocument();
        expect(screen.getByText('J')).toBeInTheDocument();
    });

    // Someone who never filled in a region was shown "Jakarta, ID", and an account
    // without an address a made-up one.
    it('does not make up what it does not know', () => {
        render(
            <ProfileOverviewCard name="John Doe" email={null} region={null} avatarUrl={null} />
        );
        expect(screen.queryByText(/Jakarta/)).not.toBeInTheDocument();
        expect(screen.queryByText(/@/)).not.toBeInTheDocument();
    });

    it('shows the photo', () => {
        render(
            <ProfileOverviewCard
                name="John Doe"
                email={null}
                region={null}
                avatarUrl="https://x.test/me.jpg"
            />
        );
        expect(document.querySelector('img')).toHaveAttribute('src', 'https://x.test/me.jpg');
    });
});
