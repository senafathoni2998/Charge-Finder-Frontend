import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SearchField from '../SearchField';

const box = () => screen.getByRole('textbox') as HTMLInputElement;

describe('SearchField', () => {
    // The saved value travels through the address bar and comes back a moment later.
    // Showing that echo while typing moved the caret and swallowed letters.
    it('shows what is being typed even when the saved value lags behind', () => {
        const onChange = vi.fn();
        const { rerender } = render(<SearchField value="" onChange={onChange} />);
        fireEvent.focus(box());
        fireEvent.change(box(), { target: { value: 'pl' } });
        rerender(<SearchField value="p" onChange={onChange} />);

        expect(box().value).toBe('pl');
        expect(onChange).toHaveBeenCalledWith('pl');
    });

    it('follows changes made elsewhere once it is left', () => {
        const { rerender } = render(<SearchField value="plaza" onChange={vi.fn()} />);
        fireEvent.focus(box());
        fireEvent.blur(box());
        rerender(<SearchField value="" onChange={vi.fn()} />);
        expect(box().value).toBe('');
    });

    it('can be emptied with one tap', () => {
        const onChange = vi.fn();
        const { rerender } = render(<SearchField value="" onChange={onChange} />);
        expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();

        rerender(<SearchField value="plaza" onChange={onChange} />);
        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
        expect(onChange).toHaveBeenCalledWith('');
    });
});
