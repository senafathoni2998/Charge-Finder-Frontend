import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeStation } from '../../__tests__/fixtures';
import { getSharePayload } from '../../utils';
import ShareDialog from '../ShareDialog';

const station = makeStation();
const link = getSharePayload(station).url;
const setup = () => {
    const onClose = vi.fn();
    render(<ShareDialog open station={station} onClose={onClose} />);
    return onClose;
};
const mockClipboard = (writeText: () => Promise<void>) =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

describe('ShareDialog', () => {
    afterEach(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
    });

    // It only said that the browser cannot share, with nothing to copy.
    it('gives a link to pass on', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        mockClipboard(writeText);
        setup();
        expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue(link);
        fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
        expect(writeText).toHaveBeenCalledWith(link);
        expect(await screen.findByRole('button', { name: 'Link copied' })).toBeInTheDocument();
    });

    it('selects the link so it can be copied by hand', () => {
        setup();
        const field = screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement;
        fireEvent.focus(field);
        expect(field.selectionStart).toBe(0);
        expect(field.selectionEnd).toBe(link.length);
    });

    it('names the station and can be closed', () => {
        const onClose = setup();
        expect(screen.getByText(station.name)).toBeInTheDocument();
        expect(screen.getByText(station.address)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
