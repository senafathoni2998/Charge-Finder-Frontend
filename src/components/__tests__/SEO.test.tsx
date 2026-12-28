import { describe, it, expect, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Link, MemoryRouter } from 'react-router';
import i18n from '../../i18n';
import { SEO } from '..';

const metaContent = (name: string, isProperty = false) =>
  document
    .querySelector(`meta[${isProperty ? 'property' : 'name'}="${name}"]`)
    ?.getAttribute('content');

const canonical = () =>
  document.querySelector('link[rel="canonical"]')?.getAttribute('href');

const show = (seo: ReactNode, at = '/') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      {seo}
      <Link to="/trip?from=map">Away</Link>
    </MemoryRouter>,
  );

describe('SEO', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('applies the English title and meta by default', async () => {
    show(<SEO />);
    await waitFor(() =>
      expect(document.title).toBe(
        'Charge Finder - EV Charging Station Locator | Full-Stack Demo Portfolio Project',
      ),
    );
    expect(metaContent('og:locale', true)).toBe('en_US');
    expect(metaContent('language')).toBe('English');
    expect(metaContent('description')).toContain('full-stack demo web application');
  });

  it('localizes title, description and og:locale for Indonesian', async () => {
    await i18n.changeLanguage('id');
    show(<SEO />);
    await waitFor(() => expect(metaContent('og:locale', true)).toBe('id_ID'));
    expect(document.title).toContain('Pencari Stasiun Pengisian Kendaraan Listrik');
    expect(metaContent('language')).toBe('Indonesian');
    expect(metaContent('description')).toContain('Aplikasi web demo full-stack');
  });

  it('applies a page-provided title with the brand suffix', async () => {
    show(<SEO title="Station Details" />);
    await waitFor(() =>
      expect(document.title).toBe('Station Details | Charge Finder Demo'),
    );
    expect(metaContent('og:title', true)).toBe(
      'Station Details | Charge Finder Demo',
    );
  });

  it('honors the noIndex flag', async () => {
    show(<SEO noIndex />);
    await waitFor(() =>
      expect(metaContent('robots')).toBe('noindex, nofollow'),
    );
  });

  // Every page used to say that it was the home page, so none of the others could be
  // found or shared under its own address.
  it('says which address the page has', () => {
    show(<SEO title="Station" />, '/station/s1?utm=x');
    expect(canonical()).toBe('https://chargefinder.senafathoni.dev/station/s1');
    expect(metaContent('og:url', true)).toBe('https://chargefinder.senafathoni.dev/station/s1');

    fireEvent.click(screen.getByText('Away'));
    expect(canonical()).toBe('https://chargefinder.senafathoni.dev/trip');
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });

  // The app's bar knows what kind of page it is, and the page itself which one.
  it('lets the page say more than what is around it', async () => {
    show(
      <>
        <SEO title="Station" />
        <SEO title="SPKLU Senayan" />
      </>,
    );
    expect(document.title).toBe('SPKLU Senayan | Charge Finder Demo');
    await act(() => i18n.changeLanguage('id'));
    expect(metaContent('language')).toBe('Indonesian');
    expect(document.title).toBe('SPKLU Senayan | Charge Finder Demo');
  });
});
