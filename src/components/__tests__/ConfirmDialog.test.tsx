import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from '../ConfirmDialog';

const setup = (onConfirm: () => Promise<string | null | void> | void) => {
    const onClose = vi.fn();
    render(
        <ConfirmDialog
            open
            title="Delete your review?"
            message="This cannot be undone."
            confirmLabel="Delete"
            onConfirm={onConfirm}
            onClose={onClose}
        />
    );
    return onClose;
};

describe('ConfirmDialog', () => {
    it('does nothing until the person confirms', () => {
        const onConfirm = vi.fn();
        const onClose = setup(onConfirm);
        expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onConfirm).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes once the action is done', async () => {
        const onClose = setup(() => Promise.resolve());
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    // It could be closed with Escape while it was working, and a refusal was never seen.
    it('stays open until it is known how it went', async () => {
        let answer: (problem: string | null) => void = () => {};
        const onClose = setup(() => new Promise<string | null>((resolve) => (answer = resolve)));
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();

        answer('Server busy');
        expect(await screen.findByText('Server busy')).toBeInTheDocument();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('stays open and says what went wrong when the action fails', async () => {
        const onClose = setup(() => Promise.resolve('Server busy'));
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(await screen.findByText('Server busy')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
        expect(onClose).not.toHaveBeenCalled();
    });
});
