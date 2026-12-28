import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { serverMessage, thrownMessage } from '../messages';

const say = (message: unknown) => serverMessage({ message }, 'fallback');

describe('serverMessage', () => {
    // The server only speaks English, and its words went straight to the screen of an
    // app that is Indonesian for most people.
    it("is in the person's language", async () => {
        const text = 'You need to be at the station to report on it.';
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe('Laporan hanya bisa dikirim dari stasiunnya.');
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

    // The form checks this too, but by the clock of the phone, which can be wrong.
    it('says it like the form does', async () => {
        const late = 'startTime cannot be in the past.';
        expect(say(late)).toBe('That start time has already passed.');
        await i18n.changeLanguage('id');
        expect(say(late)).toBe('Waktu mulai itu sudah lewat.');
        expect(say('Cannot reserve more than 7 days in advance.')).toBe(
            'Anda bisa memesan sampai 7 hari ke depan.'
        );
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
        [
            'There is a station with this name at this address already.',
            'Sudah ada stasiun dengan nama dan alamat itu.',
        ],
        [
            'Checking availability failed, please try again later.',
            'Port yang kosong gagal diperiksa. Coba lagi nanti.',
        ],
        [
            'Updating charging progress failed, please try again.',
            'Perkembangan pengisian gagal dimuat. Coba lagi.',
        ],
    ])('explains a refusal: %s', async (text, translated) => {
        expect(say(text)).toBe(text);
        await i18n.changeLanguage('id');
        expect(say(text)).toBe(translated);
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
