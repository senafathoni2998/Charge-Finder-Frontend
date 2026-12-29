import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TestCardDialog from '../TestCardDialog';

const setup = () => {
    const props = { onClose: vi.fn(), onPay: vi.fn() };
    render(<TestCardDialog open {...props} />);
    return props;
};

describe('TestCardDialog', () => {
    afterEach(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
    });

    // They are on another page by the time that Midtrans asks for it.
    it('has all that Midtrans asks for', () => {
        setup();
        const rows = [...document.querySelectorAll('dt')].map(
            (name) => `${name.textContent}: ${name.nextElementSibling?.textContent}`
        );
        expect(rows).toEqual([
            'Card number: 4811 1111 1111 1114',
            'Expires: 12/35',
            'CVV: 123',
            'One-time code, if asked: 112233',
        ]);
    });

    it('says not to use a card of your own', () => {
        setup();
        expect(screen.getByText(/don't use your own/)).toBeInTheDocument();
    });

    it('copies the number', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        setup();
        fireEvent.click(screen.getByRole('button', { name: 'Copy card number' }));
        expect(writeText).toHaveBeenCalledWith('4811111111111114');
        expect(await screen.findByText('Copied')).toHaveAttribute('role', 'status');
    });

    it('goes on, or waits until later', () => {
        const { onPay, onClose } = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Later' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onPay).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Go to Midtrans' }));
        expect(onPay).toHaveBeenCalledTimes(1);
    });
});
