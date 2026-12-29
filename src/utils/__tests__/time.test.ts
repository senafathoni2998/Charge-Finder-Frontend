import { describe, it, expect, vi, afterEach } from 'vitest';
import i18n from '../../i18n';
import {
    formatDrive,
    formatMonth,
    formatPeriod,
    formatSlot,
    formatTimeAgo,
    minutesAgo,
} from '../time';

describe('time utils', () => {

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('formatDrive', () => {
        afterEach(() => i18n.changeLanguage('en'));

        // Nobody can say to the minute how long a drive of hours takes.
        it.each([
            [0, '1 min', '1 menit'],
            [48, '48 min', '48 menit'],
            [59.8, '1 hr', '1 jam'],
            [62, '1 hr', '1 jam'],
            [63, '1 hr 5 min', '1 jam 5 menit'],
            [567, '9 hr 25 min', '9 jam 25 menit'],
        ])('says %d minutes as "%s"', async (minutes, english, indonesian) => {
            expect(formatDrive(minutes)).toBe(english);
            await i18n.changeLanguage('id');
            expect(formatDrive(minutes)).toBe(indonesian);
        });
    });

    describe('dates to keep', () => {
        const at = (...time: [number, number, number, number, number]) => new Date(...time).toISOString();
        const start = at(2026, 11, 27, 10, 0);
        const plain = (text: string) => text.replace(/\s/g, ' ');

        afterEach(() => i18n.changeLanguage('en'));

        it('have the year in them', async () => {
            expect(plain(formatPeriod(start, at(2026, 11, 27, 10, 45)))).toMatch(
                /^December 27, 2026, 10:00 . 10:45 AM$/
            );
            await i18n.changeLanguage('id');
            expect(plain(formatPeriod(start, at(2026, 11, 27, 10, 45)))).toMatch(
                /^27 Desember 2026.* 10\.00.10\.45$/
            );
        });

        it('name both days of a night', () => {
            expect(formatPeriod(start, at(2026, 11, 28, 0, 15))).toMatch(/December 27.+December 28/);
        });

        it('do with one time, or none', () => {
            expect(plain(formatPeriod(null, start))).toBe('December 27, 2026 at 10:00 AM');
            expect(formatPeriod('soon', undefined)).toBe('');
        });

        // A clock that was put back in between.
        it('do not fail when the end comes first', () => {
            expect(plain(formatPeriod(at(2026, 11, 27, 11, 0), start))).toBe('December 27, 2026 at 10:00 AM');
        });

        it('name a month', async () => {
            expect(formatMonth(new Date(2026, 11, 1))).toBe('December 2026');
            await i18n.changeLanguage('id');
            expect(formatMonth(new Date(2026, 11, 1))).toBe('Desember 2026');
        });
    });

    describe('minutesAgo', () => {
        it('should calculate minutes ago correctly', () => {
             const now = new Date('2023-01-01T12:00:00Z').getTime();
             vi.spyOn(Date, 'now').mockReturnValue(now);

             // 10 minutes ago
             const past = '2023-01-01T11:50:00Z';
             expect(minutesAgo(past)).toBe(10);
        });

        it('should return 0 for future dates (max(0, ...))', () => {
            const now = new Date('2023-01-01T12:00:00Z').getTime();
            vi.spyOn(Date, 'now').mockReturnValue(now);

            const future = '2023-01-01T12:10:00Z';
            expect(minutesAgo(future)).toBe(0);
        });

        it('should return round to nearest minute', () => {
             const now = new Date('2023-01-01T12:00:00Z').getTime();
             vi.spyOn(Date, 'now').mockReturnValue(now);

             // 90 seconds ago = 1.5 minutes -> round to 2? or 1? Math.round(1.5) is 2.
             const past = new Date(now - 90000).toISOString();
             expect(minutesAgo(past)).toBe(2);
        });

        it('should return 0 for missing or malformed timestamps (no "NaNm ago")', () => {
            expect(minutesAgo(undefined as unknown as string)).toBe(0);
            expect(minutesAgo(null as unknown as string)).toBe(0);
            expect(minutesAgo('')).toBe(0);
            expect(minutesAgo('not-a-date')).toBe(0);
        });
    });

    // The app only ever counted minutes, so a station last updated the day before
    // read "Diperbarui 1440m lalu" — and "m" is also how Indonesians write metres.
    describe('formatTimeAgo', () => {
        const NOW = new Date('2026-12-25T12:00:00.000Z').getTime();
        const ago = (ms: number) => new Date(NOW - ms).toISOString();
        const MINUTE = 60_000;
        const HOUR = 60 * MINUTE;
        const DAY = 24 * HOUR;

        it('picks the unit a person would use', async () => {
            await i18n.changeLanguage('id');
            expect(formatTimeAgo(ago(20_000), NOW)).toBe('baru saja');
            expect(formatTimeAgo(ago(5 * MINUTE), NOW)).toBe('5 menit lalu');
            expect(formatTimeAgo(ago(91 * MINUTE), NOW)).toBe('1 jam lalu');
            expect(formatTimeAgo(ago(26 * HOUR), NOW)).toBe('1 hari lalu');
            expect(formatTimeAgo(ago(3 * DAY), NOW)).toBe('3 hari lalu');
        });

        it('follows the active language, including plurals', async () => {
            await i18n.changeLanguage('en');
            expect(formatTimeAgo(ago(5 * MINUTE), NOW)).toBe('5 min ago');
            expect(formatTimeAgo(ago(DAY), NOW)).toBe('1 day ago');
            expect(formatTimeAgo(ago(2 * DAY), NOW)).toBe('2 days ago');
        });

        it('accepts a stored timestamp as well as a server date', async () => {
            await i18n.changeLanguage('id');
            expect(formatTimeAgo(NOW - 2 * HOUR, NOW)).toBe('2 jam lalu');
        });

        it('treats a clock that runs slightly ahead as just now', async () => {
            await i18n.changeLanguage('id');
            expect(formatTimeAgo(ago(-5 * MINUTE), NOW)).toBe('baru saja');
        });

        it('returns an empty string when there is no usable timestamp', () => {
            expect(formatTimeAgo(undefined, NOW)).toBe('');
            expect(formatTimeAgo('not-a-date', NOW)).toBe('');
        });
    });

    describe('formatSlot', () => {
        const NOW = new Date(2026, 11, 25, 12, 0);
        const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

        it('names the days around today', async () => {
            await i18n.changeLanguage('id');
            expect(formatSlot(at(25, 14), at(25, 15), NOW)).toBe('Hari ini, 14.00–15.00');
            expect(formatSlot(at(26, 0), at(26, 1), NOW)).toBe('Besok, 00.00–01.00');
            expect(formatSlot(at(24, 23), null, NOW)).toBe('Kemarin, 23.00');
        });

        it('gives the date for other days, in the active language', async () => {
            await i18n.changeLanguage('id');
            expect(formatSlot(at(28, 9), at(28, 10), NOW)).toBe('Sen, 28 Des, 09.00–10.00');
            await i18n.changeLanguage('en');
            expect(formatSlot(at(28, 9), null, NOW)).toMatch(/^Mon, Dec 28, 09:00\sAM$/);
        });

        it('returns an empty string when there is no usable time', () => {
            expect(formatSlot(null)).toBe('');
            expect(formatSlot('not-a-date', at(25, 15), NOW)).toBe('');
        });
    });
});
