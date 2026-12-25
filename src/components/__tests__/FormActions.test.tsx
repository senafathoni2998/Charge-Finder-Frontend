import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormActions } from '..';

const onCancel = vi.fn();
const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
const show = (props: { isSubmitting?: boolean; error?: string | null } = {}) =>
    render(
        <form onSubmit={onSubmit}>
            <FormActions
                submitLabel="Save car"
                submittingLabel="Saving…"
                isSubmitting={false}
                onCancel={onCancel}
                {...props}
            />
        </form>
    );

describe('FormActions', () => {
    it('sends the form or leaves it', () => {
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Save car' }));
        expect(onSubmit).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onCancel).toHaveBeenCalledOnce();
        expect(onSubmit).toHaveBeenCalledOnce();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('cannot send it twice', () => {
        show({ isSubmitting: true });
        expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    });

    // It was a small red line that could be off the screen.
    it('says what went wrong where it can be seen', () => {
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        show({ error: 'No connection.' });
        expect(screen.getByRole('alert')).toHaveTextContent('No connection.');
        expect(scrollIntoView).toHaveBeenCalled();
    });
});
