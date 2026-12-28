import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import i18n from '../../i18n';
import { LanguageToggle } from '..';

describe('LanguageToggle', () => {
  it('marks the current language', () => {
    render(<LanguageToggle />);
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Indonesia' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('switches the language of the app', async () => {
    render(<LanguageToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Indonesia' }));
    await waitFor(() => expect(i18n.language).toBe('id'));
    expect(screen.getByRole('group', { name: 'Ubah bahasa' })).toBeInTheDocument();
  });

  it('keeps the language when the current one is pressed again', () => {
    render(<LanguageToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(i18n.language).toBe('en');
  });
});
