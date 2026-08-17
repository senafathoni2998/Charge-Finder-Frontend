import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CheckInDialog from '../CheckInDialog';

const AT = { lat: -6.1754, lng: 106.8272 };

const renderDialog = (overrides: Record<string, any> = {}) =>
    render(
        <CheckInDialog
            open
            connectorTypes={['CCS2', 'Type2']}
            userLocation={AT}
            onClose={vi.fn()}
            onSubmit={vi.fn()}
            {...overrides}
        />
    );

describe('CheckInDialog', () => {
    // The dialog this replaces offered five options, all complaints. A trust score
    // fed only by complaints is systematically biased: the most common real
    // interaction is "I plugged in and it worked", and without a way to say that
    // the only stations with data are the ones that failed someone.
    it('offers a positive outcome, and offers it first', () => {
        renderDialog();

        const options = screen.getAllByRole('radio');
        expect(options[0]).toHaveAttribute('value', 'WORKING');
        expect(screen.getByLabelText('It worked fine')).toBeInTheDocument();
    });

    it('covers each outcome the server accepts', () => {
        renderDialog();

        const values = screen.getAllByRole('radio').map((r) => r.getAttribute('value'));
        expect(values).toEqual(['WORKING', 'OCCUPIED', 'BROKEN', 'INACCESSIBLE']);
    });

    it('defaults to WORKING and submits it', () => {
        const onSubmit = vi.fn();
        renderDialog({ onSubmit });

        fireEvent.click(screen.getByRole('button', { name: 'Send report' }));

        expect(onSubmit).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: 'WORKING', connectorType: null })
        );
    });

    it('submits the chosen outcome, connector and note', () => {
        const onSubmit = vi.fn();
        renderDialog({ onSubmit });

        fireEvent.click(screen.getByLabelText('The charger is broken'));
        fireEvent.change(screen.getByLabelText('Anything else? (optional)'), {
            target: { value: 'cable cut' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send report' }));

        expect(onSubmit).toHaveBeenCalledWith({
            outcome: 'BROKEN',
            connectorType: null,
            note: 'cable cut',
        });
    });

    // Proximity is the server's eligibility rule. Submitting without a real
    // position would be rejected anyway, so blocking here saves the user writing
    // a report that cannot be filed — and stops the UI from ever being tempted to
    // substitute a map centre, which would let anyone report on any station.
    it('blocks submission when there is no real location', () => {
        renderDialog({ userLocation: null });

        expect(screen.getByRole('button', { name: 'Send report' })).toBeDisabled();
        expect(screen.getByText(/Turn on location/i)).toBeInTheDocument();
    });

    it('does not warn about location when it is available', () => {
        renderDialog();
        expect(screen.queryByText(/Turn on location/i)).not.toBeInTheDocument();
    });

    it('surfaces a submit error rather than closing silently', () => {
        renderDialog({ submitError: "You've already reported on this station recently." });
        expect(screen.getByText(/already reported/i)).toBeInTheDocument();
    });

    it('disables the action while submitting', () => {
        renderDialog({ isSubmitting: true });
        expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    });

    it('caps the note at the length the server accepts', () => {
        renderDialog();
        expect(screen.getByLabelText('Anything else? (optional)')).toHaveAttribute(
            'maxlength',
            '500'
        );
    });

    it('labels the dialog for assistive tech', () => {
        renderDialog();
        expect(screen.getByRole('dialog')).toHaveAttribute(
            'aria-labelledby',
            'check-in-dialog-title'
        );
    });
});
