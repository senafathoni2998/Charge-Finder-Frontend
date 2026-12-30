import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StationPicture } from '../../../../models/model';
import { makeStation } from '../../__tests__/fixtures';
import StationPhotos from '../StationPhotos';

const add = vi.fn();
const change = vi.fn();
const remove = vi.fn();
vi.mock('../../../../api/adminStations', () => ({
    addStationPicture: (...args: unknown[]) => add(...args),
    changeStationPicture: (...args: unknown[]) => change(...args),
    removeStationPicture: (...args: unknown[]) => remove(...args),
}));

const large = new File(['large'], 'photo.jpg', { type: 'image/jpeg' });
const small = new File(['small'], 'photo.jpg', { type: 'image/jpeg' });
vi.mock('../../../../utils/photo', () => ({
    shrinkPhoto: vi.fn(async (_file: File, side: number) => (side > 1000 ? large : small)),
}));

const photo = (id: string, label?: string): StationPicture => ({
    id,
    path: `uploads/${id}.jpeg`,
    thumb: `uploads/${id}-small.jpeg`,
    label,
});

const onChanged = vi.fn();
const onStale = vi.fn(async () => {});
const show = (pictures: StationPicture[] = []) =>
    render(<StationPhotos station={makeStation({ id: 's1', pictures })} onChanged={onChanged} onStale={onStale} />);

const press = (name: string | RegExp, within_: HTMLElement = document.body) =>
    act(async () => {
        fireEvent.click(within(within_).getByRole('button', { name }));
    });
const pick = () =>
    act(async () => {
        fireEvent.change(screen.getByLabelText('Add a photo'), {
            target: { files: [new File(['original'], 'IMG.jpg', { type: 'image/jpeg' })] },
        });
    });
const rows = () => screen.queryAllByRole('listitem');
/** What the server says there is afterwards. */
const after = [photo('z')];

describe('StationPhotos', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        for (const request of [add, change, remove]) {
            request.mockResolvedValue({ ok: true, pictures: after });
        }
        vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    });

    it('uploads a photo in two sizes, with its caption', async () => {
        show();
        expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
        await pick();
        fireEvent.change(screen.getByLabelText('Caption (optional)'), { target: { value: 'Gate 2' } });
        await press('Upload');
        expect(add).toHaveBeenCalledExactlyOnceWith('s1', { picture: large, thumb: small }, 'Gate 2');
        // Asking for the station again can fail, and then it looks as if nothing was uploaded.
        expect(onChanged).toHaveBeenCalledExactlyOnceWith(after);
        expect(onStale).not.toHaveBeenCalled();
        // Ready for the next one.
        expect(screen.queryByLabelText('Caption (optional)')).not.toBeInTheDocument();
        await pick();
        expect(screen.getByLabelText('Caption (optional)')).toHaveValue('');
    });

    it('keeps the photo and the caption when the upload fails', async () => {
        add.mockResolvedValue({ ok: false, error: 'No connection.' });
        show();
        await pick();
        fireEvent.change(screen.getByLabelText('Caption (optional)'), { target: { value: 'Gate 2' } });
        await press('Upload');
        expect(screen.getByRole('alert')).toHaveTextContent('No connection.');
        expect(screen.getByLabelText('Caption (optional)')).toHaveValue('Gate 2');
        expect(onChanged).not.toHaveBeenCalled();
    });

    // Somebody else took it away already, or added the fifth one.
    it('looks at what there is now when the server says no', async () => {
        change.mockResolvedValue({ ok: false, error: 'This photo is not there any more.' });
        show([photo('a'), photo('b')]);
        await press(/^Make it the main one/, rows()[1]);
        expect(screen.getByRole('alert')).toHaveTextContent('This photo is not there any more.');
        expect(onStale).toHaveBeenCalledTimes(1);
    });

    it('sends nothing twice while an upload is on its way', async () => {
        let done: (answer: object) => void = () => {};
        add.mockReturnValue(new Promise((resolve) => (done = resolve)));
        show([photo('a'), photo('b')]);
        await pick();
        await press('Upload');
        expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Remove: Photo 1' })).toBeDisabled();
        await act(async () => done({ ok: true, pictures: after }));
        expect(screen.getByRole('button', { name: 'Remove: Photo 1' })).toBeEnabled();
    });

    it('says which one is in the list, and can take another one for that', async () => {
        show([photo('a', 'Gate'), photo('b')]);
        const [first, second] = rows();
        expect(within(first).getByText('Main photo')).toBeInTheDocument();
        expect(within(first).queryByRole('button', { name: /^Make it the main one/ })).not.toBeInTheDocument();
        expect(within(second).getByText('Photo 2')).toBeInTheDocument();
        // Each row has the same buttons, so they say which photo they are about.
        await press('Make it the main one: Photo 2', second);
        expect(change).toHaveBeenCalledExactlyOnceWith('s1', 'b', { first: true });
        expect(onChanged).toHaveBeenCalledExactlyOnceWith(after);
    });

    it('can change a caption', async () => {
        show([photo('a', 'Gat')]);
        await press('Change the caption: Gat', rows()[0]);
        const field = screen.getByLabelText('Caption (optional)');
        expect(field).toHaveValue('Gat');
        expect(field).toHaveFocus();
        fireEvent.change(field, { target: { value: 'Gate' } });
        await press('Save');
        expect(change).toHaveBeenCalledExactlyOnceWith('s1', 'a', { label: 'Gate' });
        expect(screen.queryByLabelText('Caption (optional)')).not.toBeInTheDocument();
    });

    it('asks before it removes one', async () => {
        show([photo('a'), photo('b')]);
        await press('Remove: Photo 2', rows()[1]);
        expect(remove).not.toHaveBeenCalled();
        const dialog = screen.getByRole('dialog', { name: 'Remove this photo?' });
        await press('Remove', dialog);
        expect(remove).toHaveBeenCalledExactlyOnceWith('s1', 'b');
        expect(onChanged).toHaveBeenCalledExactlyOnceWith(after);
    });

    it('takes no more than five', () => {
        show(['a', 'b', 'c', 'd', 'e'].map((id) => photo(id)));
        expect(rows()).toHaveLength(5);
        expect(screen.getByText(/There are five photos already/)).toBeInTheDocument();
        expect(screen.queryByLabelText('Add a photo')).not.toBeInTheDocument();
    });
});
