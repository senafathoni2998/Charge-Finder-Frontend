import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const shrinkPhoto = vi.fn();
vi.mock('../../utils/photo', () => ({
    shrinkPhoto: (...args: unknown[]) => shrinkPhoto(...args),
}));

import { PhotoPicker } from '..';
import { usePhoto } from '../../hooks/usePhoto';

const photo = (name = 'me.heic') => new File(['x'.repeat(10)], name, { type: 'image/heic' });
const small = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });

function Form({ current }: { current?: string }) {
    const photo = usePhoto();
    return (
        <>
            <PhotoPicker current={current} photo={photo} />
            <output>{photo.preparing ? 'preparing' : (photo.file?.name ?? 'no photo')}</output>
        </>
    );
}
/** What the form around it would send. */
const picked = () => document.querySelector('output')?.textContent;

const pick = async (file: File) => {
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
        target: { files: [file] },
    });
    await act(async () => {});
};
const picture = () => document.querySelector('img');

describe('PhotoPicker', () => {
    beforeEach(() => {
        shrinkPhoto.mockReset().mockResolvedValue(small);
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
    });

    it('starts from the photo that is there already', () => {
        render(<Form current="https://x.test/now.jpg" />);
        expect(picture()).toHaveAttribute('src', 'https://x.test/now.jpg');
        expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
        expect(picked()).toBe('no photo');
    });

    // The server takes 500 KB. Almost every photo from a phone is several MB, and
    // was refused after the whole form had been filled in.
    it('hands over a version that is small enough to upload', async () => {
        render(<Form />);
        expect(screen.getByRole('button', { name: 'Choose photo' })).toBeInTheDocument();
        const file = photo();
        await pick(file);
        expect(shrinkPhoto.mock.lastCall?.[0]).toBe(file);
        expect(picked()).toBe(small.name);
        expect(picture()).toHaveAttribute('src', 'blob:preview');
    });

    it('says that it is busy with a photo', async () => {
        let ready: (photo: File) => void = () => {};
        shrinkPhoto.mockReturnValue(new Promise((resolve) => (ready = resolve)));
        render(<Form />);
        await pick(photo());
        expect(picked()).toBe('preparing');
        expect(screen.getByRole('button', { name: 'Preparing photo…' })).toBeDisabled();
        await act(async () => ready(small));
        expect(picked()).not.toBe('preparing');
        expect(screen.getByRole('button', { name: 'Change photo' })).toBeEnabled();
    });

    it('goes back to how it was when the choice is undone', async () => {
        render(<Form current="https://x.test/now.jpg" />);
        await pick(photo());
        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(picked()).toBe('no photo');
        expect(picture()).toHaveAttribute('src', 'https://x.test/now.jpg');
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    });

    it('says so when a file is not a picture it can open', async () => {
        render(<Form />);
        shrinkPhoto.mockRejectedValue(new Error('cannot decode'));
        await pick(photo('letter.pdf'));
        expect(
            screen.getByText('This file cannot be opened as a photo. Choose another one.')
        ).toBeInTheDocument();
        expect(picked()).toBe('no photo');
    });

    // The one chosen before is still the one that will be sent.
    it('keeps the last good photo when the next file is no use', async () => {
        render(<Form />);
        await pick(photo());
        shrinkPhoto.mockRejectedValue(new Error('cannot decode'));
        await pick(photo('letter.pdf'));
        expect(picked()).toBe(small.name);
        expect(picture()).toHaveAttribute('src', 'blob:preview');
    });
});
