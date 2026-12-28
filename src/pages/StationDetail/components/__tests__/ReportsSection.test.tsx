import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StationReports } from '../../../../api/checkIns';
import ReportsSection from '../ReportsSection';

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const reports = (over: Partial<StationReports> = {}): StationReports => ({
    days: 7,
    people: 2,
    outcomes: { WORKING: 1, OCCUPIED: 0, BROKEN: 1, INACCESSIBLE: 0 },
    latest: [
        { outcome: 'WORKING', connectorType: 'CCS2', createdAt: ago(2) },
        { outcome: 'BROKEN', connectorType: null, createdAt: ago(50) },
    ],
    ...over,
});
const onRetry = vi.fn();
const show = (result: { ok: boolean; reports: StationReports | null; error?: string } | null) =>
    render(<ReportsSection result={result} onRetry={onRetry} />);
const card = () => screen.getByRole('region', { name: 'Driver reports' });
const rows = () => within(card()).getAllByRole('listitem').map((row) => row.textContent);

beforeEach(() => onRetry.mockReset());

describe('ReportsSection', () => {
    it('says what drivers found, at which plug, and when', () => {
        show({ ok: true, reports: reports() });
        expect(card()).toHaveTextContent('Last 7 days');
        expect(rows()).toEqual([
            'It worked fine (CCS2)2 hours ago',
            'The charger is broken2 days ago',
        ]);
        // The list is complete, so counting it again adds nothing.
        expect(card()).not.toHaveTextContent('2 drivers');
    });

    it('counts them when there are more than it lists', () => {
        show({
            ok: true,
            reports: reports({
                people: 12,
                outcomes: { WORKING: 9, OCCUPIED: 2, BROKEN: 1, INACCESSIBLE: 0 },
            }),
        });
        const counts = within(card()).getByRole('list', { name: '12 drivers reported' });
        expect(within(counts).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            'It worked fine: 9',
            'All ports were busy: 2',
            'The charger is broken: 1',
        ]);
        expect(within(card()).getByRole('list', { name: 'Latest' })).toBeInTheDocument();
    });

    it('says so when nobody reported', () => {
        show({ ok: true, reports: reports({ people: 0, latest: [] }) });
        expect(card()).toHaveTextContent('Nobody has reported in the last 7 days.');
        expect(card()).not.toHaveTextContent('Last 7 days');
        expect(within(card()).queryByRole('list')).not.toBeInTheDocument();
    });

    it('can be asked for again when it could not be loaded', () => {
        show({ ok: false, reports: null, error: 'No connection.' });
        expect(card()).toHaveTextContent('No connection.');
        fireEvent.click(within(card()).getByRole('button', { name: 'Try again' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('holds its place while loading', () => {
        show(null);
        expect(card()).toBeInTheDocument();
        expect(card()).not.toHaveTextContent('Nobody has reported');
    });

    // An outcome that a newer server knows and this page does not.
    it('leaves out what it does not know', () => {
        show({
            ok: true,
            reports: reports({
                latest: [
                    { outcome: 'ON_FIRE' as never, connectorType: null, createdAt: ago(1) },
                    { outcome: 'WORKING', connectorType: null, createdAt: ago(2) },
                ],
            }),
        });
        expect(rows()).toHaveLength(1);
    });
});
