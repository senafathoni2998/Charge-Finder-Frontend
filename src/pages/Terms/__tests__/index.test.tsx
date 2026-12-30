import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../i18n";
import en from "../../../i18n/locales/en/terms.json";
import id from "../../../i18n/locales/id/terms.json";
import TermsPage from "..";

type Section = { title: string; body?: string; items?: string[] };
const sectionsOf = ({ terms, privacy }: typeof en): Section[] => [
  ...terms.sections,
  ...privacy.sections,
];

describe("TermsPage", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await act(() => i18n.changeLanguage("en"));
  });

  it.each([
    ["en", en, "December 30, 2026"],
    ["id", id, "30 Desember 2026"],
  ])("shows every word of it in %s", async (language, text, since) => {
    await act(() => i18n.changeLanguage(language));
    render(<TermsPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(text.title);
    expect(screen.getByText(new RegExp(since))).toBeVisible();
    for (const { title } of [text.terms, text.privacy]) {
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeVisible();
    }
    for (const { title, body, items = [] } of sectionsOf(text)) {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeVisible();
      if (body) expect(screen.getByText(body)).toBeVisible();
      for (const item of items) expect(screen.getByText(item)).toBeVisible();
    }
  });

  // Somebody would agree to something else, depending on the language.
  it("promises the same in both languages", () => {
    const shape = (text: typeof en) =>
      sectionsOf(text).map(({ body, items }) => [Boolean(body), items?.length ?? 0]);
    expect(shape(id)).toEqual(shape(en));
  });

  it("says where to ask for a copy, or to have the account deleted", () => {
    vi.stubEnv("VITE_CONTACT_EMAIL", " hello@example.test ");
    render(<TermsPage />);
    expect(screen.getByRole("link", { name: "hello@example.test" })).toHaveAttribute(
      "href",
      "mailto:hello@example.test",
    );
  });

  it.each(["", "not an address", 'x"><b>@example.test'])(
    "says nothing about writing when the address is %j",
    (value) => {
      vi.stubEnv("VITE_CONTACT_EMAIL", value);
      const { container } = render(<TermsPage />);
      expect(screen.queryByRole("link")).toBeNull();
      expect(container).not.toHaveTextContent(/undefined|\{\{|send an email to/i);
    },
  );
});
