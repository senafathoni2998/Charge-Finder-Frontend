import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shrinkPhoto } from '../photo';

// jsdom has no canvas, so this only checks the sizes that are asked for.
describe('shrinkPhoto', () => {
    const drawImage = vi.fn();
    let size: [number, number];

    beforeEach(() => {
        drawImage.mockClear();
        vi.stubGlobal(
            'createImageBitmap',
            vi.fn(async () => ({ width: size[0], height: size[1] }))
        );
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
            fillRect: vi.fn(),
            drawImage,
        } as never);
        vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) =>
            done(new Blob(['x'], { type }))
        );
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const drawnSize = () => drawImage.mock.calls[0].slice(3);

    it('brings a phone photo down to 512 px and makes it a JPEG', async () => {
        size = [4032, 3024];
        const result = await shrinkPhoto(new File(['x'], 'IMG_1.heic'));
        expect(drawnSize()).toEqual([512, 384]);
        expect(result.type).toBe('image/jpeg');
        expect(result.name).toBe('photo.jpg');
    });

    // The server takes 500 KB. A detailed photo can still be more than that.
    it('goes on until the photo is small enough to upload', async () => {
        size = [4000, 3000];
        const sizes = [900_000, 600_000, 400_000];
        vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((done, type) =>
            done(new Blob([new Uint8Array(sizes.shift() ?? 0)], { type }))
        );
        const result = await shrinkPhoto(new File(['x'], 'a.jpg'), 1600);
        expect(drawImage.mock.calls.map((call) => call[3])).toEqual([1600, 1200, 900]);
        expect(result.size).toBe(400_000);
    });

    it('does not blow up a small picture', async () => {
        size = [120, 80];
        await shrinkPhoto(new File(['x'], 'a.png'));
        expect(drawnSize()).toEqual([120, 80]);
    });

    it('fails for a file that is not a picture', async () => {
        vi.mocked(createImageBitmap).mockRejectedValue(new Error('no'));
        await expect(shrinkPhoto(new File(['x'], 'a.pdf'))).rejects.toThrow();
    });
});
