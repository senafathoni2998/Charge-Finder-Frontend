import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RowMenu } from '..';

describe('RowMenu', () => {
    it('opens on request, runs what is chosen, and closes', async () => {
        const onClick = vi.fn();
        render(
            <RowMenu
                label="Actions for Tesla"
                actions={[
                    { label: 'Edit', icon: <svg />, onClick },
                    { label: 'Delete', icon: <svg />, danger: true, disabled: true, onClick: vi.fn() },
                ]}
            />
        );
        expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Actions for Tesla' }));
        expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
        expect(onClick).toHaveBeenCalledOnce();
        await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });
});
