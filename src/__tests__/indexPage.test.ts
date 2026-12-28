import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// On a slow phone it takes seconds before the app can show anything. The screen was
// white for all that time.
it('shows the logo until there is a page', () => {
    const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
    document.head.append(...page.querySelectorAll('style'));
    document.body.append(...page.querySelectorAll('body > div'));
    const root = document.getElementById('root')!;
    const splash = document.getElementById('splash')!;

    const logo = splash.querySelector('img')!.getAttribute('src');
    expect(existsSync(`public${logo}`)).toBe(true);
    expect(getComputedStyle(splash).display).toBe('grid');

    // Only comes up when nothing has happened for a long time: the app did not load.
    const help = splash.querySelector('p')!;
    expect(getComputedStyle(help).visibility).toBe('hidden');
    expect(getComputedStyle(help).animation).toMatch(/15s/);
    expect([...help.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
        '',
        '',
    ]);

    root.append(document.createElement('main'));
    expect(getComputedStyle(splash).display).toBe('none');
});
