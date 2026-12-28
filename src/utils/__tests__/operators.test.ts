import { describe, expect, it } from 'vitest';
import { operatorApp } from '../operators';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/131.0 Mobile';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0';

const stores = (operator: string | undefined, userAgent: string, maxTouchPoints = 0) =>
    operatorApp(operator, { userAgent, maxTouchPoints })?.links.map(({ store }) => store);

describe('the app of an operator', () => {
    it('comes from the store of the phone', () => {
        expect(operatorApp('PLN', { userAgent: ANDROID, maxTouchPoints: 5 })).toEqual({
            name: 'PLN Mobile',
            showsFreePorts: true,
            links: [
                {
                    store: 'android',
                    href: 'https://play.google.com/store/apps/details?id=com.icon.pln123',
                },
            ],
        });
        expect(operatorApp('PLN', { userAgent: IPHONE, maxTouchPoints: 5 })?.links).toEqual([
            { store: 'ios', href: 'https://apps.apple.com/id/app/id1299581030' },
        ]);
    });

    // An iPad says that it is a Mac. No Mac has a touch screen.
    it('knows an iPad', () => {
        expect(stores('PLN', MAC, 5)).toEqual(['ios']);
    });

    it('can be either on a computer, because the phone is somewhere else', () => {
        expect(stores('Voltron', WINDOWS)).toEqual(['android', 'ios']);
        expect(stores('Voltron', MAC)).toEqual(['android', 'ios']);
    });

    it.each(['PLN', 'Voltron', 'Starvo', 'Charge+'])('is known of %s', (operator) => {
        expect(stores(operator, WINDOWS)).toHaveLength(2);
    });

    it('shows which ports are free, except where nobody says so', () => {
        const shown = (operator: string) => operatorApp(operator)?.showsFreePorts;
        expect(['PLN', 'Voltron', 'Starvo', 'Charge+'].map(shown)).toEqual([true, true, true, false]);
    });

    it.each([undefined, 'Shell Recharge', 'toString'])('is not made up for %s', (operator) => {
        expect(operatorApp(operator, { userAgent: ANDROID, maxTouchPoints: 5 })).toBeNull();
    });
});
