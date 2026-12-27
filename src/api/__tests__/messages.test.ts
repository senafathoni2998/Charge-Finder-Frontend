import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { serverMessage, thrownMessage } from '../messages';

const say = (message: unknown) => serverMessage({ message }, 'fallback');

describe('serverMessage', () => {
    // The server only speaks English, and its words went straight to the screen of an
    // app that is Indonesian for most people.
    it("is in the person's language", async () => {
        const text = "You've already reported on this station recently.";
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe('Anda baru saja melaporkan stasiun ini. Coba lagi nanti.');
        expect(say('Invalid credentials, could not log you in.')).toBe(
            'Email atau kata sandi salah.'
        );
    });

    it('keeps the connector that the message is about', async () => {
        const text = 'No CCS2 ports are available for the selected time.';
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe('Port CCS2 sudah penuh di waktu itu. Coba waktu lain.');
    });

    it('does not speak in code, in either language', async () => {
        const text = 'chargeToPercent must be greater than bufferPercent.';
        expect(say(text)).toBe('“Charge up to” must be higher than “Battery reserve”.');
        await i18n.changeLanguage('id');
        expect(say(text)).toBe('“Isi hingga” harus lebih besar dari “Cadangan baterai”.');
    });

    // The app hides these actions on your own account, so only a second admin window
    // or an old page gets to see them.
    it.each([
        ["You can't delete your own account.", 'Anda tidak bisa menghapus akun Anda sendiri.'],
        ["You can't suspend your own account.", 'Anda tidak bisa menangguhkan akun Anda sendiri.'],
        [
            "You can't remove your own admin role.",
            'Anda tidak bisa mencabut peran admin Anda sendiri.',
        ],
    ])('explains why an admin keeps their own account: %s', async (text, translated) => {
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe(translated);
    });

    // Why a ticket cannot be bought or used, or a trip not planned.
    it.each([
        [
            'You already have a charging session in progress at this station.',
            'Anda sudah mengisi daya di stasiun ini. Akhiri sesi itu dulu.',
        ],
        [
            'You already have a paid ticket for this station.',
            'Anda masih punya tiket yang sudah dibayar untuk stasiun ini. Pakai tiket itu dulu.',
        ],
        ['This station is offline.', 'Stasiun ini sedang nonaktif.'],
        [
            "This vehicle doesn't have the selected connector.",
            'Mobil ini tidak punya konektor itu. Pilih konektor atau mobil lain.',
        ],
        [
            "This vehicle's battery is already full.",
            'Baterai mobil ini tercatat penuh. Kalau angkanya salah, isi angka yang benar.',
        ],
        ['Charging is not finished yet.', 'Pengisian daya belum selesai.'],
        [
            'Enter your battery level to plan with this vehicle.',
            'Isi dulu baterai mobil saat berangkat.',
        ],
    ])('explains a refusal: %s', async (text, translated) => {
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe(translated);
    });

    // This is about a car.
    it('does not mix up its words, in either language', async () => {
        const text = 'Creating place failed, please try again.';
        expect(say(text)).toBe('The car could not be saved. Try again.');
        await i18n.changeLanguage('id');
        expect(say(text)).toBe('Mobil gagal disimpan. Coba lagi.');
    });

    it('shows a message it does not know as it is', async () => {
        await i18n.changeLanguage('id');
        expect(say('Something new: a.b {{c}}')).toBe('Something new: a.b {{c}}');
    });

    it('falls back when there is no message', () => {
        for (const data of [null, undefined, {}, 'text', { message: '' }, { message: 5 }]) {
            expect(serverMessage(data, 'fallback')).toBe('fallback');
        }
    });
});

describe('thrownMessage', () => {
    // Browsers word this in their own way: "Failed to fetch", "Load failed".
    it('explains that there is no connection', () => {
        expect(thrownMessage(new TypeError('Failed to fetch'), 'fallback')).toBe(
            'No connection. Check your internet, then try again.'
        );
    });

    it('passes on anything else, or falls back', () => {
        expect(thrownMessage(new Error('Boom'), 'fallback')).toBe('Boom');
        expect(thrownMessage('Boom', 'fallback')).toBe('fallback');
    });
});
