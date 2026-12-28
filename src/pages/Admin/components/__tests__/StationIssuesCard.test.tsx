import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StationIssue, StationIssuesResult } from '../../../../api/adminStations';
import StationIssuesCard from '../StationIssuesCard';

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const onRetry = vi.fn();
const show = (result: StationIssuesResult | null) =>
    render(
        <MemoryRouter>
            <StationIssuesCard result={result} onRetry={onRetry} />
        </MemoryRouter>
    );
const found = (...issues: StationIssue[]): StationIssuesResult => ({
    ok: true,
    checked: 14,
    found: 1,
    stations: [{ id: 's1', name: 'SPKLU Sudirman', address: 'Jl. Sudirman 1', issues }],
});
const card = () => within(screen.getByRole('region', { name: 'Needs a look' }));
const reasons = () =>
    within(card().getByRole('list', { name: 'SPKLU Sudirman' }))
        .getAllByRole('listitem')
        .map((reason) => reason.textContent);

beforeEach(() => onRetry.mockReset());

describe('StationIssuesCard', () => {
    it.each<[StationIssue, string]>([
        [
            { kind: 'reportedBroken', bad: 2, people: 3, latest: ago(2), notes: [] },
            'This week 2 of 3 drivers found it broken or out of reach, the last one 2 hours ago.',
        ],
        [
            { kind: 'closedReserved', reservations: 2, first: '2030-01-07T02:00:00.000Z' },
            expect.stringMatching(/^Offline, but 2 reservations are still to come\. The first: \w{3}, .+\.$/),
        ],
        [{ kind: 'closedInUse', cars: 1 }, 'Offline, but 1 car is charging here.'],
        [{ kind: 'abroad', lat: 106.8, lng: -6.2 }, 'Its place is outside Indonesia: 106.8, -6.2.'],
        [
            { kind: 'notOnMap' },
            'Nobody finds it on the map. Open it, check the pin, and save it.',
        ],
        [
            { kind: 'price', field: 'fastPerKwh', amount: 3.9 },
            expect.stringMatching(/^“Fast, per kWh” is IDR\s3\.9\.$/),
        ],
        [
            { kind: 'serviceFee', field: 'ultraFastServiceFee', amount: 60000, most: 57000 },
            expect.stringMatching(
                /^“Ultra fast, per session” is IDR\s60,000, more than the legal IDR\s57,000\.$/
            ),
        ],
        [
            { kind: 'freePorts', connectorType: 'CCS2', recorded: 5, possible: 3 },
            'CCS2 has 5 free ports on record. It cannot be more than 3.',
        ],
        [
            { kind: 'looksFull', since: ago(72) },
            'Looks full, last changed 3 days ago, while nobody charges here through the app.',
        ],
        [{ kind: 'power', connectorType: 'Type2', powerKW: 5000 }, 'Type2 has 5000 kW on record.'],
        [
            { kind: 'twin', address: 'Jl. Jend. Sudirman 1', distanceKm: 0.33 },
            'Has the same name as the station at Jl. Jend. Sudirman 1, 330 m away.',
        ],
    ])('explains %j', (issue, text) => {
        show(found(issue));
        expect(reasons()).toEqual([text]);
    });

    it('shows what drivers wrote about it', () => {
        show(
            found({
                kind: 'reportedBroken',
                bad: 1,
                people: 1,
                latest: ago(1),
                notes: ['The cable is cut', 'Gate locked'],
            })
        );
        expect(reasons()[0]).toContain('“The cable is cut” “Gate locked”');
    });

    it('leads to the form that changes the station', () => {
        show(found({ kind: 'notOnMap' }));
        expect(card().getByRole('link', { name: 'Edit SPKLU Sudirman' })).toHaveAttribute(
            'href',
            '/admin/stations/s1/edit'
        );
        expect(card().getByText('Jl. Sudirman 1')).toBeInTheDocument();
        expect(card().getByText(/^Data that is probably wrong/)).toBeInTheDocument();
        expect(card().queryByText(/the worst of/)).not.toBeInTheDocument();
    });

    // It has no form: its data comes from Open Charge Map.
    describe('a station that is really there', () => {
        const showReal = (closed: boolean) => {
            const result = found({ kind: 'reportedBroken', bad: 2, people: 2, latest: ago(2), notes: [] });
            show({ ...result, stations: [{ ...result.stations[0], real: true, closed }] });
        };

        it('is opened, not edited', () => {
            showReal(false);
            expect(card().getByRole('link', { name: 'Open SPKLU Sudirman' })).toHaveAttribute(
                'href',
                '/station/s1'
            );
            expect(card().queryByRole('link', { name: /^Edit/ })).not.toBeInTheDocument();
            expect(card().queryByText('Closed')).not.toBeInTheDocument();
        });

        it('says when somebody has closed it already', () => {
            showReal(true);
            expect(card().getByText('Closed')).toBeInTheDocument();
        });
    });

    it('says when it does not list all of them', () => {
        show({ ...found({ kind: 'notOnMap' }), found: 377 });
        expect(card().getByText('These are the worst of 377 stations.')).toBeInTheDocument();
    });

    it('says so when nothing is wrong', () => {
        show({ ok: true, checked: 14, found: 0, stations: [] });
        expect(
            card().getByText('Nothing odd about 14 sample stations. No real station is reported as broken.')
        ).toBeInTheDocument();
        expect(card().queryByText(/probably wrong/)).not.toBeInTheDocument();
    });

    it('can be asked for again when it could not be loaded', () => {
        show({ ok: false, checked: 0, found: 0, stations: [], error: 'No connection.' });
        expect(card().getByRole('alert')).toHaveTextContent('No connection.');
        fireEvent.click(card().getByRole('button', { name: 'Retry' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('holds its place while loading', () => {
        show(null);
        expect(card().queryByText(/Nothing odd/)).not.toBeInTheDocument();
    });

    // A newer server can know more than this page.
    it('leaves out a reason it does not know', () => {
        show(found({ kind: 'haunted' } as never, { kind: 'notOnMap' }));
        expect(reasons()).toHaveLength(1);
    });
});
