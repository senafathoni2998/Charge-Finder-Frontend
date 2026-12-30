import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StationPicture } from '../../../../models/model';
import { makeStation } from '../../__tests__/fixtures';
import StationPictures from '../StationPictures';

const photo = (id: string, label?: string): StationPicture => ({
    id,
    path: `uploads/images/2026/12/${id}.jpeg`,
    thumb: `uploads/images/2026/12/${id}-small.jpeg`,
    label,
});

const setup = (over: Parameters<typeof makeStation>[0] = {}) =>
    render(<StationPictures station={makeStation(over)} />);

const names = () => screen.getAllByRole('img').map((image) => image.getAttribute('alt'));

describe('StationPictures', () => {
    afterEach(() => vi.restoreAllMocks());

    it('draws the place, the charger and the plug when there are no photos', () => {
        setup();
        expect(names()).toEqual([
            'Illustration: a shopping centre with chargers in front of it',
            'Illustration: very fast chargers under a roof, 100 kW or more',
            'What a CCS2 plug looks like',
        ]);
    });

    // Nobody should look for a building that is not there.
    it('says on the pictures themselves that they are illustrations', () => {
        setup();
        const [place, charger, plug] = screen.getAllByRole('listitem');
        expect(within(place).getByText('Illustration of the place')).toBeVisible();
        expect(within(charger).getByText('Illustration of the charger')).toBeVisible();
        expect(within(plug).getByText('CCS2 plug')).toBeVisible();
    });

    it('shows photos instead, with their captions', () => {
        setup({ pictures: [photo('a', 'Basement B1'), photo('b')] });
        expect(names()).toEqual(['Basement B1', 'Photo of Central Plaza']);
        expect(screen.getByText('Basement B1')).toBeVisible();
        expect(screen.queryByText(/illustration/i)).not.toBeInTheDocument();
        expect(screen.getAllByRole('img')[0]).toHaveAttribute(
            'src',
            expect.stringMatching(/\/uploads\/images\/2026\/12\/a\.jpeg$/),
        );
    });

    // A bad connection must not turn a photo into something made up.
    it('keeps the place of a photo that does not load, and its name', () => {
        setup({ pictures: [photo('a', 'Basement B1')] });
        fireEvent.error(screen.getByAltText('Basement B1'));
        expect(screen.getByRole('img', { name: 'Basement B1' })).not.toHaveAttribute('src');
        expect(screen.getByText('Basement B1')).toBeVisible();
        expect(screen.queryByText(/illustration/i)).not.toBeInTheDocument();
    });

    it('tries again when the connection is back', () => {
        setup({ pictures: [photo('a', 'Basement B1')] });
        fireEvent.error(screen.getByAltText('Basement B1'));
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        fireEvent(window, new Event('offline'));
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
        fireEvent(window, new Event('online'));
        expect(screen.getByAltText('Basement B1')).toHaveAttribute('src');
    });

    it('only loads the first one right away', () => {
        setup();
        expect(screen.getAllByRole('img').map((image) => image.getAttribute('loading'))).toEqual([
            'eager',
            'lazy',
            'lazy',
        ]);
    });

    describe('with more than there is room for', () => {
        const five = ['a', 'b', 'c', 'd', 'e'].map((id) => photo(id, `Photo ${id}`));

        const scrollTo = (list: HTMLElement, left: number) => {
            Object.defineProperties(list, {
                scrollWidth: { value: 1000, configurable: true },
                clientWidth: { value: 600, configurable: true },
                scrollLeft: { value: left, configurable: true },
            });
            fireEvent.scroll(list);
        };

        it('has buttons to get to the others', () => {
            const scrollBy = vi.fn();
            Element.prototype.scrollBy = scrollBy as never;
            setup({ pictures: five });
            const list = screen.getByRole('list', { name: 'Pictures of Central Plaza' });
            const next = screen.getByRole('button', { name: 'Next picture' });
            const previous = screen.getByRole('button', { name: 'Previous picture' });
            scrollTo(list, 0);
            fireEvent.click(next);
            expect(scrollBy).toHaveBeenLastCalledWith({ left: 200 });
            scrollTo(list, 400);
            fireEvent.click(previous);
            expect(scrollBy).toHaveBeenLastCalledWith({ left: -200 });
        });

        // A button that goes away takes the focus of a keyboard with it.
        it('keeps both buttons at the ends, where one of them does nothing', () => {
            const scrollBy = vi.fn();
            Element.prototype.scrollBy = scrollBy as never;
            setup({ pictures: five });
            const list = screen.getByRole('list', { name: 'Pictures of Central Plaza' });
            const next = screen.getByRole('button', { name: 'Next picture' });
            const previous = screen.getByRole('button', { name: 'Previous picture' });
            scrollTo(list, 0);
            expect(previous).toHaveAttribute('aria-disabled', 'true');
            expect(next).toHaveAttribute('aria-disabled', 'false');
            fireEvent.click(previous);
            expect(scrollBy).not.toHaveBeenCalled();

            next.focus();
            scrollTo(list, 400);
            expect(next).toHaveAttribute('aria-disabled', 'true');
            expect(next).toHaveFocus();
            fireEvent.click(next);
            expect(scrollBy).not.toHaveBeenCalled();
        });

        it('has none when they all fit', () => {
            setup({ pictures: five.slice(0, 3) });
            expect(screen.queryByRole('button')).not.toBeInTheDocument();
        });
    });
});
