import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import CheckInDialog from '../CheckInDialog';

const AT = { lat: -6.1754, lng: 106.8272 };

const setup = (over: Partial<ComponentProps<typeof CheckInDialog>> = {}) => {
    const props = {
        open: true,
        connectorTypes: ['CCS2', 'Type2'] as ComponentProps<typeof CheckInDialog>['connectorTypes'],
        userLocation: AT,
        locating: false,
        distanceKm: 0.05,
        onRetryLocation: vi.fn(),
        onClose: vi.fn(),
        onSubmit: vi.fn().mockResolvedValue({ ok: true }),
        ...over,
    };
    render(<CheckInDialog {...props} />);
    return props;
};
const sendButton = () => screen.getByRole('button', { name: 'Send report' });

describe('CheckInDialog', () => {
    // The dialog this replaces offered five options, all complaints. A trust score
    // fed only by complaints is systematically biased: the most common real
    // interaction is "I plugged in and it worked", and without a way to say that
    // the only stations with data are the ones that failed someone.
    it('offers a positive outcome first, then every outcome the server accepts', () => {
        setup();
        expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
            'WORKING',
            'OCCUPIED',
            'BROKEN',
            'INACCESSIBLE',
        ]);
        expect(screen.getByLabelText('It worked fine')).toBeChecked();
    });

    it('sends the chosen outcome, connector and note, then closes', async () => {
        const { onSubmit, onClose } = setup();
        fireEvent.click(screen.getByLabelText('The charger is broken'));
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Connector/ }));
        fireEvent.click(screen.getByRole('option', { name: 'Type2' }));
        fireEvent.change(screen.getByLabelText('Anything else? (optional)'), {
            target: { value: 'cable cut' },
        });
        fireEvent.click(sendButton());
        expect(onSubmit).toHaveBeenCalledWith({
            outcome: 'BROKEN',
            connectorType: 'Type2',
            note: 'cable cut',
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('stays open and says why when the report is refused', async () => {
        const { onClose } = setup({
            onSubmit: vi
                .fn()
                .mockResolvedValue({ ok: false, error: 'You reported this station recently.' }),
        });
        fireEvent.click(sendButton());
        expect(await screen.findByText('You reported this station recently.')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('waits while the location is being read', () => {
        setup({ locating: true, userLocation: null, distanceKm: null });
        expect(screen.getByText("Checking that you're at the station…")).toBeInTheDocument();
        expect(screen.queryByText(/couldn't get your location/)).not.toBeInTheDocument();
        expect(sendButton()).toBeDisabled();
    });

    // Reports could not be sent at all: the page never asked for the location, and the
    // dialog offered no way to do it.
    it('says how to go on without a location, and can try again', () => {
        const { onRetryLocation } = setup({ userLocation: null, distanceKm: null });
        expect(screen.getByText(/couldn't get your location/)).toBeInTheDocument();
        expect(sendButton()).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
        expect(onRetryLocation).toHaveBeenCalledTimes(1);
    });

    // The server decides, but it is kinder to say so before the report is written.
    it('warns when the driver does not seem to be at the station', () => {
        const { onRetryLocation } = setup({ distanceKm: 3.46 });
        expect(screen.getByText(/You seem to be 3\.5 km from this station/)).toBeInTheDocument();
        expect(sendButton()).toBeEnabled();
        fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
        expect(onRetryLocation).toHaveBeenCalledTimes(1);
    });

    it('stays quiet about the location when it is fine', () => {
        setup();
        expect(screen.queryByRole('button', { name: 'Check again' })).not.toBeInTheDocument();
    });

    it('stays open until the report is sent', () => {
        const { onClose } = setup({ onSubmit: vi.fn(() => new Promise<never>(() => {})) });
        fireEvent.click(sendButton());
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('caps the note at the length the server accepts', () => {
        setup();
        expect(screen.getByLabelText('Anything else? (optional)')).toHaveAttribute(
            'maxlength',
            '500'
        );
    });

    it('is named for assistive tech', () => {
        setup();
        expect(screen.getByRole('dialog', { name: 'How was it?' })).toBeInTheDocument();
    });
});
