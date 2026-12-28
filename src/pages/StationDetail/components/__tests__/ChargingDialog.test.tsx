import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { applyMessage, sessionFromHistory, sessionFromTicket } from '../../chargingSession';
import ChargingDialog from '../ChargingDialog';

const running = sessionFromTicket({
    id: '6b2de56063c3229288b3f22a',
    chargingStatus: 'IN_PROGRESS',
    progressPercent: 40,
    batteryPercentage: 55,
    ticketKwh: 20,
    deliveredKwh: 8,
    estimatedCompletionAt: new Date(Date.now() + 4.5 * 60_000).toISOString(),
});
const completed = applyMessage(running, {
    type: 'completed',
    completedTicket: {
        batteryPercentage: 80,
        ticketKwh: 20,
        deliveredKwh: 20,
        amountIdr: 85_000,
        pricePerKwhIdr: 3000,
        serviceFeeIdr: 25_000,
    },
});
const cancelled = applyMessage(running, { type: 'cancelled', cancelledTicket: {} });

const setup = (over: Partial<ComponentProps<typeof ChargingDialog>> = {}) => {
    const props = {
        open: true,
        session: running,
        stale: false,
        onClose: vi.fn(),
        onStop: vi.fn().mockResolvedValue({ ok: true }),
        onReview: vi.fn(),
        ...over,
    };
    render(<ChargingDialog {...props} />);
    return props;
};

describe('ChargingDialog', () => {
    it('shows the battery, what was delivered and the time left', () => {
        setup();
        expect(screen.getByRole('heading', { name: 'Charging' })).toBeInTheDocument();
        expect(screen.getByText('Battery 55%')).toBeInTheDocument();
        expect(screen.getByText('8 kWh of 20 kWh')).toBeInTheDocument();
        expect(screen.getByText('about 5 minutes left')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
        // The ticket's database id used to be the most prominent thing here.
        expect(screen.queryByText(/6b2de560/)).not.toBeInTheDocument();
    });

    it('says when the numbers may be old', () => {
        setup({ stale: true });
        expect(screen.getByText(/Connection lost/)).toBeInTheDocument();
    });

    it('announces progress to screen readers without interrupting', () => {
        setup();
        const live = screen.getByText('40 percent of your ticket used.');
        expect(live).toHaveAttribute('aria-live', 'polite');
    });

    it('stops only after confirming', async () => {
        const { onStop } = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Stop charging' }));
        const confirm = screen.getByRole('dialog', { name: 'Stop charging?' });
        fireEvent.click(within(confirm).getByRole('button', { name: 'Keep charging' }));
        expect(onStop).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: 'Stop charging?' })).not.toBeInTheDocument()
        );

        fireEvent.click(screen.getByRole('button', { name: 'Stop charging' }));
        fireEvent.click(
            within(screen.getByRole('dialog', { name: 'Stop charging?' })).getByRole('button', {
                name: 'Stop charging',
            })
        );
        expect(onStop).toHaveBeenCalledTimes(1);
        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: 'Stop charging?' })).not.toBeInTheDocument()
        );
    });

    // One tap away from cancelling a session that had only just begun.
    it('does not bring the question back in the next session', async () => {
        const props = {
            open: true,
            stale: false,
            onClose: vi.fn(),
            onStop: vi.fn(),
            onReview: vi.fn(),
        };
        const { rerender } = render(<ChargingDialog {...props} session={running} />);
        fireEvent.click(screen.getByRole('button', { name: 'Stop charging' }));
        expect(screen.getByRole('dialog', { name: 'Stop charging?' })).toBeInTheDocument();

        rerender(<ChargingDialog {...props} session={completed} />);
        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: 'Stop charging?' })).not.toBeInTheDocument()
        );
        const next = sessionFromTicket({ id: 't2', chargingStatus: 'IN_PROGRESS' });
        rerender(<ChargingDialog {...props} session={next} />);
        expect(screen.getByRole('button', { name: 'Stop charging' })).toBeInTheDocument();
        expect(screen.queryByRole('dialog', { name: 'Stop charging?' })).not.toBeInTheDocument();
    });

    // The reason ended up on the page behind the dialog, where nobody could see it.
    it('says so when stopping fails', async () => {
        setup({ onStop: vi.fn().mockResolvedValue({ ok: false, error: 'Server busy' }) });
        fireEvent.click(screen.getByRole('button', { name: 'Stop charging' }));
        fireEvent.click(
            within(screen.getByRole('dialog', { name: 'Stop charging?' })).getByRole('button', {
                name: 'Stop charging',
            })
        );
        expect(await screen.findByText('Server busy')).toBeInTheDocument();
    });

    it('shows the result when the ticket is used up', () => {
        const { onReview, onClose } = setup({ session: completed });
        expect(screen.getByRole('heading', { name: 'Charging complete' })).toBeInTheDocument();
        expect(screen.getByText('Battery 80%')).toBeInTheDocument();
        expect(screen.getByText(/85,000/)).toBeInTheDocument();
        expect(screen.getByText('Service fee')).toBeInTheDocument();
        // The receipt says it already.
        expect(screen.queryByText('20 kWh of 20 kWh')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Stop charging' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Write a review' }));
        expect(onReview).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    // A stopped session was announced as "Charging complete".
    it('does not call a stopped session complete', () => {
        setup({ session: cancelled });
        expect(screen.getByRole('heading', { name: 'Charging stopped' })).toBeInTheDocument();
        expect(screen.getByText('8 kWh of 20 kWh')).toBeInTheDocument();
        expect(screen.queryByText(/complete/i)).not.toBeInTheDocument();
        // Reviews are only open to those who finished a session.
        expect(screen.queryByRole('button', { name: 'Write a review' })).not.toBeInTheDocument();
    });

    it('admits it when the result is unknown', () => {
        setup({ session: sessionFromHistory(running, []) });
        expect(screen.getByRole('heading', { name: 'Session ended' })).toBeInTheDocument();
        expect(screen.getByText(/lost the connection/)).toBeInTheDocument();
    });
});
