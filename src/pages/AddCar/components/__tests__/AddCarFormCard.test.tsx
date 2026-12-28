import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AddCarFormCard from '../AddCarFormCard';
import type { ConnectorType } from '../../../../models/model';

type Overrides = Partial<React.ComponentProps<typeof AddCarFormCard>>;

function renderCard(overrides: Overrides = {}) {
    const props = {
        connectorOptions: ['Type2', 'CCS2'] as ConnectorType[],
        minPower: { min: 0, max: 200, step: 10 },
        serverError: null,
        onSubmit: vi.fn(),
        onCancel: vi.fn(),
        ...overrides,
    };
    render(<AddCarFormCard {...props} />);
    return props;
}

describe('AddCarFormCard', () => {
    it('renders the fields + actions', () => {
        renderCard();
        expect(screen.getByLabelText('Car name')).toBeInTheDocument();
        expect(screen.getByLabelText('Battery capacity (kWh)')).toBeInTheDocument();
        expect(screen.getByText('Connector types')).toBeInTheDocument();
        expect(screen.getByText('Preferred minimum power')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Save car' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });

    it('shows the server error', () => {
        renderCard({ serverError: 'Something went wrong' });
        expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });

    it('calls onCancel', () => {
        const props = renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(props.onCancel).toHaveBeenCalled();
    });

    it('submits the values once a connector is selected', async () => {
        const props = renderCard();
        fireEvent.change(screen.getByLabelText('Car name'), {
            target: { value: 'Test Car' },
        });
        fireEvent.click(screen.getByText('Type2'));
        fireEvent.click(screen.getByRole('button', { name: 'Save car' }));

        await waitFor(() =>
            expect(props.onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ name: 'Test Car', connectorTypes: ['Type2'] })
            )
        );
    });

    // With 100,000 kWh every trip is possible.
    it.each(['100000', '-5'])('does not believe a battery of %s kWh', async (value) => {
        const props = renderCard();
        fireEvent.click(screen.getByText('Type2'));
        const battery = screen.getByLabelText('Battery capacity (kWh)');
        fireEvent.change(battery, { target: { value } });
        fireEvent.click(screen.getByRole('button', { name: 'Save car' }));

        expect(
            await screen.findByText('Enter 0 to 1,000 kWh, or leave it empty.')
        ).toBeInTheDocument();
        expect(battery).toBeInvalid();
        expect(props.onSubmit).not.toHaveBeenCalled();

        fireEvent.change(battery, { target: { value: '57.5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save car' }));
        await waitFor(() => expect(props.onSubmit).toHaveBeenCalled());
    });

    describe('what is in the battery now', () => {
        const now = () => screen.getByLabelText('Battery now (%)');
        const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save car' }));

        it('can be left out', async () => {
            const props = renderCard();
            expect(
                screen.getByText("What the car shows. Leave it empty if you don't know.")
            ).toBeInTheDocument();
            fireEvent.click(screen.getByText('Type2'));
            save();
            await waitFor(() =>
                expect(props.onSubmit).toHaveBeenCalledWith(
                    expect.objectContaining({ batteryPercent: '' })
                )
            );
        });

        // Filled in with an old number, saving a new name would make that number new.
        it('starts empty, and says what was known last', () => {
            renderCard({ knownBattery: '63%, 3 days ago' });
            expect(now()).toHaveValue(null);
            expect(
                screen.getByText('Last known: 63%, 3 days ago. Leave it empty to keep that.')
            ).toBeInTheDocument();
        });

        it('is between empty and full', async () => {
            const props = renderCard();
            fireEvent.click(screen.getByText('Type2'));
            fireEvent.change(now(), { target: { value: '101' } });
            save();
            expect(
                await screen.findByText('Enter 0 to 100, or leave it empty.')
            ).toBeInTheDocument();
            expect(now()).toBeInvalid();
            expect(props.onSubmit).not.toHaveBeenCalled();

            fireEvent.change(now(), { target: { value: '100' } });
            save();
            await waitFor(() => expect(props.onSubmit).toHaveBeenCalled());
        });
    });

    it('blocks submit + shows the connector error when none selected', async () => {
        const props = renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'Save car' }));

        await waitFor(() =>
            expect(
                screen.getByText('Select at least one connector type.')
            ).toBeInTheDocument()
        );
        expect(props.onSubmit).not.toHaveBeenCalled();
    });
});
