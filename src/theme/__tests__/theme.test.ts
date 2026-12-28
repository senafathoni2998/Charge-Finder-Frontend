import { describe, expect, it } from 'vitest';
import { UI } from '../theme';

type Color = [red: number, green: number, blue: number, alpha: number];

const read = (color: string): Color => {
    if (color.startsWith('#')) {
        const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
        return [red, green, blue, 1];
    }
    const [red, green, blue, alpha = 1] = color.match(/[\d.]+/g)!.map(Number);
    return [red, green, blue, alpha];
};
const luminance = (color: number[]) => {
    const [red, green, blue] = color.map((value) => {
        const share = value / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (text: string, background: string) => {
    const [, , , alpha] = read(text);
    const behind = read(background).slice(0, 3);
    const seen = behind.map((value, i) => read(text)[i] * alpha + value * (1 - alpha));
    const [dark, light] = [luminance(seen), luminance(behind)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
};

// 4.5 is what people with poor eyesight, or in the sun, need for text of a normal size.
describe('the text colours', () => {
    it.each(['text', 'text2', 'text3', 'brand', 'danger'] as const)('%s can be read', (name) => {
        expect(contrast(UI[name], UI.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(UI[name], UI.bg)).toBeGreaterThanOrEqual(4.5);
    });
});
