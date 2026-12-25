import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Read from disk: Vitest replaces imported CSS with an empty string.
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('global stylesheet', () => {
    let style: HTMLStyleElement;

    beforeEach(() => {
        style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
    });

    afterEach(() => {
        style.remove();
        document.body.innerHTML = '';
    });

    // Leaflet draws every station on a <canvas> inside panes that are zero pixels
    // wide. A percentage max-width resolves against that zero, which squashed the
    // canvas to nothing: the map had tiles but not a single marker.
    it('does not limit the width of the Leaflet marker canvas', () => {
        document.body.innerHTML =
            '<div class="leaflet-container"><canvas class="leaflet-zoom-animated"></canvas></div><canvas id="plain"></canvas>';

        const markers = document.querySelector('.leaflet-container canvas')!;
        expect(getComputedStyle(markers).maxWidth).toBe('none');

        // The reset still protects every other canvas from overflowing its column.
        const plain = document.querySelector('#plain')!;
        expect(getComputedStyle(plain).maxWidth).toBe('100%');
    });
});
