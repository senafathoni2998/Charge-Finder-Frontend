import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { makeCar, makeStation } from '../../__tests__/fixtures';
import { buildTicketFromServer } from '../../parsing';
import StartChargingDialog from '../StartChargingDialog';

const ticket = (chargingSpeed: string) =>
    buildTicketFromServer({ id: 't1', ticketKwh: 20, chargingSpeed });

const setup = (over: Partial<ComponentProps<typeof StartChargingDialog>> = {}) => {
    const onStart = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const cars = over.cars ?? [makeCar()];
    const Page = () => {
        const [carId, setCarId] = useState<string | null>(over.carId ?? cars[0]?.id ?? null);
        return (
            <StartChargingDialog
                open
                connectors={makeStation().connectors}
                ticket={ticket('NORMAL')}
                onClose={onClose}
                onStart={onStart}
                {...over}
                cars={cars}
                carId={carId}
                onCarChange={setCarId}
            />
        );
    };
    render(<Page />);
    return { onStart: (over.onStart as typeof onStart) ?? onStart, onClose };
};
const startButton = () => screen.getByRole('button', { name: 'Start charging' });

describe('StartChargingDialog', () => {
    it('asks nothing when there is nothing to choose', async () => {
        const { onStart, onClose } = setup();
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
        expect(screen.getByText('Ioniq 5')).toBeInTheDocument();
        expect(screen.getByText('Battery 40%')).toBeInTheDocument();
        expect(screen.getByText('CCS2')).toBeInTheDocument();
        fireEvent.click(startButton());
        expect(onStart).toHaveBeenCalledWith({
            connectorType: 'CCS2',
            vehicleId: 'v1',
            notifyAtPercent: 80,
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('stays open until charging has started', () => {
        const { onClose } = setup({ onStart: vi.fn(() => new Promise(() => {})) });
        fireEvent.click(startButton());
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    // The server is told the type and picks the port. Two rows for one type were both
    // selected at once, and choosing between them did nothing.
    it('lists a connector type once', () => {
        const [ccs, type2] = makeStation().connectors;
        setup({
            cars: [makeCar({ connectorTypes: ['CCS2', 'Type2'] })],
            connectors: [
                { ...ccs, powerKW: 60, ports: 2, availablePorts: 0 },
                { ...ccs, powerKW: 150, ports: 2, availablePorts: 1 },
                type2,
            ],
        });
        expect(screen.getAllByRole('radio')).toHaveLength(2);
        expect(
            screen.getByRole('radio', { name: /CCS2.*60–150 kW, 1 of 4 free/ })
        ).toBeChecked();
    });

    // A new car counts as full. Its first session was over at once, and so was the ticket.
    it('warns that a full battery uses the ticket up for nothing', () => {
        setup({ cars: [makeCar({ batteryPercent: 100 })] });
        expect(screen.getByText(/battery is already full/)).toBeInTheDocument();
        expect(startButton()).toBeEnabled();
    });

    it('does not warn while there is room in the battery', () => {
        setup();
        expect(screen.queryByText(/already full/)).not.toBeInTheDocument();
    });

    it('shows which cars can charge here now', () => {
        setup({
            carId: 'v1',
            cars: [
                makeCar(),
                makeCar({ id: 'v2', name: 'Kona', chargingStatus: 'CHARGING' }),
                makeCar({ id: 'v3', name: 'Leaf', connectorTypes: ['CHAdeMO'] }),
            ],
        });
        expect(screen.getByRole('radio', { name: /Ioniq 5/ })).toBeChecked();
        expect(screen.getByRole('radio', { name: /Kona.*Already charging/ })).toBeDisabled();
        expect(screen.getByRole('radio', { name: /Leaf.*Doesn't fit here/ })).toBeDisabled();
    });

    it('falls back to a car that can charge when the active one cannot', () => {
        setup({
            carId: 'v3',
            cars: [makeCar({ id: 'v3', name: 'Leaf', connectorTypes: ['CHAdeMO'] }), makeCar()],
        });
        expect(screen.getByRole('radio', { name: /Ioniq 5/ })).toBeChecked();
        expect(startButton()).toBeEnabled();
    });

    // Every connector was on offer, also ones the car cannot use or that are too weak
    // for the ticket. The server then refused to start.
    it('offers the connectors that suit the car and the ticket', () => {
        const cars = [makeCar({ connectorTypes: ['CCS2', 'Type2'] })];
        setup({ cars });
        expect(screen.getByRole('radio', { name: /CCS2.*100 kW, 2 of 4 free/ })).toBeChecked();
        expect(screen.getByRole('radio', { name: /Type2/ })).toBeInTheDocument();
    });

    it('leaves out connectors that are too weak for the ticket', () => {
        setup({ cars: [makeCar({ connectorTypes: ['CCS2', 'Type2'] })], ticket: ticket('FAST') });
        expect(screen.getByText('CCS2')).toBeInTheDocument();
        expect(screen.queryByText('Type2')).not.toBeInTheDocument();
    });

    it('does not pick a connector that is full', () => {
        setup({
            cars: [makeCar({ connectorTypes: ['CCS2', 'Type2'] })],
            connectors: [
                { type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 0 },
                { type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 },
            ],
        });
        expect(screen.getByRole('radio', { name: /CCS2.*full/ })).toBeDisabled();
        expect(screen.getByRole('radio', { name: /Type2/ })).toBeChecked();
    });

    it('explains when no connector can deliver the ticket', () => {
        setup({ cars: [makeCar({ connectorTypes: ['Type2'] })], ticket: ticket('FAST') });
        expect(screen.getByText(/No connector here can deliver Fast/)).toBeInTheDocument();
        expect(startButton()).toBeDisabled();
    });

    // It closed first and then showed the reason in small print on the page behind it.
    it('stays open and says why when starting fails', async () => {
        const { onClose } = setup({
            onStart: vi.fn().mockResolvedValue({ ok: false, error: 'No free port' }),
        });
        fireEvent.click(startButton());
        expect(await screen.findByText('No free port')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        expect(startButton()).toBeEnabled();
    });

    it('lets the reminder be switched off', async () => {
        const { onStart } = setup();
        fireEvent.click(screen.getByRole('switch'));
        fireEvent.click(startButton());
        expect(onStart.mock.calls[0][0].notifyAtPercent).toBeNull();
        await act(async () => {});
    });

    // At 85% a reminder "at 80%" went off the moment charging began.
    it('only offers reminders the battery has yet to reach', async () => {
        const { onStart } = setup({ cars: [makeCar({ batteryPercent: 85 })] });
        fireEvent.click(startButton());
        expect(onStart.mock.calls[0][0].notifyAtPercent).toBe(90);
        await act(async () => {});
    });

    it('offers no reminder when the battery is nearly full', () => {
        setup({ cars: [makeCar({ batteryPercent: 96 })] });
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });
});
