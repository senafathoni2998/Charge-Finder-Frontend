import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';
import { configure } from '@testing-library/react';

// `waitFor` and `findBy…` give up after 1 s by default. Waiting for a dialog to
// close takes longer than that when every core is busy with other test files.
configure({ asyncUtilTimeout: 10_000 });

// Initialize i18next for the whole test run. Components use react-i18next's
// `useTranslation`, which reads from this global instance, so no per-test
// provider wrapper is needed.
import i18n from './i18n';

// Keep every test deterministic in English regardless of the language detector
// or any language a previous test switched to. Tests that assert Indonesian
// strings opt in explicitly via `await i18n.changeLanguage('id')`.
beforeEach(() => {
  if (i18n.language !== 'en') {
    void i18n.changeLanguage('en');
  }
});
