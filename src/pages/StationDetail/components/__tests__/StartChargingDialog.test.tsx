import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { makeCar, makeStation } from '../../__tests__/fixtures';
import { buildTicketFromServer } from '../../parsing';
const push = vi.hoisted(() => ({ isPushPossible: vi.fn(() => false), fetchPushKey: vi.fn() }));
const permission = vi.hoisted(() => ({ now: 'default' }));
vi.mock('../../../../utils/notifications', () => ({ getNotificationPermission: () => permission.now }));
vi.mock('../../../../utils/push', () => push);
vi.mock('../../../../api/push', () => push);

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
const battery = () => screen.getByRole('textbox', { name: 'Battery now (%)' });
const type = (text: string) => fireEvent.change(battery(), { target: { value: text } });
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
            batteryPercent: null,
            notifyAtPercent: 80,
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('stays open until charging has started', () => {
        const { onClose } = setup({ onStart: vi.fn(() => new Promise<never>(() => {})) });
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

    describe('the news that charging is done', () => {
        const CLOSED = /also when the app is closed/;
        const OPEN = /as long as Charge Finder stays open/;

        it('comes with the app closed, where that is possible', async () => {
            push.isPushPossible.mockReturnValue(true);
            push.fetchPushKey.mockResolvedValue({ ok: true, key: 'key' });
            setup();
            expect(await screen.findByText(CLOSED)).toBeInTheDocument();
            expect(screen.queryByText(OPEN)).not.toBeInTheDocument();
        });

        // Neither the server nor this page can show anything then.
        it('is not promised to somebody who blocked notifications', async () => {
            permission.now = 'denied';
            push.isPushPossible.mockReturnValue(true);
            push.fetchPushKey.mockResolvedValue({ ok: true, key: 'key' });
            setup();
            await act(async () => {});
            expect(screen.getByText(/are blocked in this browser/)).toBeInTheDocument();
            expect(screen.queryByText(CLOSED)).not.toBeInTheDocument();
            expect(screen.queryByText(OPEN)).not.toBeInTheDocument();
            permission.now = 'default';
        });

        it.each([
            ['the browser has none', false, 'key'],
            ['the server sends none', true, null],
        ])('needs the page when %s', async (_why, possible, key) => {
            push.isPushPossible.mockReturnValue(possible);
            push.fetchPushKey.mockResolvedValue({ ok: true, key });
            setup();
            await act(async () => {});
            expect(screen.getByText(OPEN)).toBeInTheDocument();
            expect(screen.queryByText(CLOSED)).not.toBeInTheDocument();
        });
    });

    describe('the battery level', () => {
        it('starts from what is known about the car', () => {
            setup({ cars: [makeCar({ batteryPercent: 41.6 })] });
            expect(battery()).toHaveValue('42');
        });

        // They have driven here since.
        it('is asked for when what is known is from hours ago', async () => {
            const lastBatteryUpdatedAt = new Date(Date.now() - 50 * 3_600_000).toISOString();
            const { onStart } = setup({ cars: [makeCar({ lastBatteryUpdatedAt })] });
            expect(battery()).toHaveValue('');
            expect(screen.getByText(/the last known is used: 40%, 2 days ago/)).toBeInTheDocument();
            expect(screen.getByText('Battery 40%, 2 days ago')).toBeInTheDocument();
            type('30');
            expect(screen.getByText('Battery 30%')).toBeInTheDocument();
            fireEvent.click(startButton());
            expect(onStart.mock.calls[0][0].batteryPercent).toBe(30);
            await act(async () => {});
        });

        it('can be put right', async () => {
            const { onStart } = setup();
            type('85');
            expect(screen.getByText('Battery 85%')).toBeInTheDocument();
            expect(screen.getByText(/reaches 90%/)).toBeInTheDocument();
            fireEvent.click(startButton());
            expect(onStart.mock.calls[0][0]).toMatchObject({
                batteryPercent: 85,
                notifyAtPercent: 90,
            });
            await act(async () => {});
        });

        // Nobody can say when a battery reaches 80% without knowing where it starts.
        it('may stay unknown, and then there is no reminder', async () => {
            const { onStart } = setup({ cars: [makeCar({ batteryPercent: null })] });
            expect(battery()).toHaveValue('');
            expect(screen.getByText(/Leave it empty if you don't know/)).toBeInTheDocument();
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
            fireEvent.click(startButton());
            expect(onStart.mock.calls[0][0]).toMatchObject({
                batteryPercent: null,
                notifyAtPercent: null,
            });
            await act(async () => {});
        });

        // The hint said to empty it when in doubt. That hid the level the server went on
        // to use, and a car saved as full was refused after all.
        it('stays at what is known when it is emptied', async () => {
            const { onStart } = setup();
            type('');
            expect(screen.getByText('Battery 40%')).toBeInTheDocument();
            expect(screen.getByText(/Left empty, the last known is used: 40%/)).toBeInTheDocument();
            fireEvent.click(startButton());
            expect(onStart.mock.calls[0][0]).toMatchObject({
                batteryPercent: null,
                notifyAtPercent: 80,
            });
            await act(async () => {});
        });

        it('can be typed with a decimal comma', async () => {
            const { onStart } = setup();
            type('35,5');
            fireEvent.click(startButton());
            expect(onStart.mock.calls[0][0].batteryPercent).toBe(35.5);
            await act(async () => {});
        });

        it('belongs to the car it was typed for', () => {
            setup({ cars: [makeCar(), makeCar({ id: 'v2', name: 'Kona', batteryPercent: 60 })] });
            type('35');
            fireEvent.click(screen.getByRole('radio', { name: /Kona/ }));
            expect(battery()).toHaveValue('60');
        });

        // Cars from before the level could be unknown were all saved as full.
        it('holds a full car back until it is put right', () => {
            setup({ cars: [makeCar({ batteryPercent: 100 })] });
            expect(screen.getByText(/battery is full/)).toBeInTheDocument();
            expect(startButton()).toBeDisabled();
            type('');
            expect(startButton()).toBeDisabled();
            // The server rounds, and would call this full.
            type('99.6');
            expect(startButton()).toBeDisabled();
            type('60');
            expect(screen.queryByText(/battery is full/)).not.toBeInTheDocument();
            expect(startButton()).toBeEnabled();
        });

        // The ticket was bought for another level, and the rest of it is lost.
        it('says so when the ticket has more than still fits', async () => {
            const { onStart } = setup();
            const warning = () => screen.queryByText(/^Your battery only has room for/);
            // 20 kWh into a battery of 60.
            type('66');
            expect(warning()).not.toBeInTheDocument();
            // The server rounds this to 67.
            type('66,7');
            expect(warning()).toHaveTextContent(/about 19.8 kWh/);
            type('90');
            expect(warning()).toHaveTextContent(
                'Your battery only has room for about 6 kWh. The rest of the ticket would be lost.'
            );
            fireEvent.click(startButton());
            await waitFor(() => expect(onStart).toHaveBeenCalled());
            type('100');
            expect(warning()).not.toBeInTheDocument();
        });

        it.each(['140', '-1', '-', 'abc'])('cannot be %s', (text) => {
            setup();
            type(text);
            expect(screen.getByText('Enter a number from 0 to 100.')).toBeInTheDocument();
            expect(screen.queryByText(/battery is full/)).not.toBeInTheDocument();
            expect(startButton()).toBeDisabled();
        });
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
