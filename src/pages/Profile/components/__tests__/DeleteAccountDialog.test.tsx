import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import DeleteAccountDialog from "../DeleteAccountDialog";

const show = (over: Partial<ComponentProps<typeof DeleteAccountDialog>> = {}) => {
  const props = {
    open: true,
    onClose: vi.fn(),
    serverError: null,
    onDismissError: vi.fn(),
    onDownload: vi.fn(async () => ({ text: "Your data is downloaded.", severity: "success" as const })),
    onSubmit: vi.fn(),
    ...over,
  };
  render(<DeleteAccountDialog {...props} />);
  return props;
};
const typePassword = (value: string) =>
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value } });
const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

describe("DeleteAccountDialog", () => {
  it("says what goes, what stays, and that there is no way back", () => {
    show();
    const dialog = screen.getByRole("dialog", { name: "Delete your account?" });
    expect(dialog).toHaveTextContent(/cannot be undone/);
    expect(dialog).toHaveTextContent(/reviews and condition reports stay, without your name/i);
    expect(dialog).toHaveTextContent(/90 days/);
  });

  const download = () =>
    fireEvent.click(screen.getByRole("button", { name: "Download my data first" }));

  // Outside of the dialog a screen reader would not hear about it.
  it.each([
    { text: "Your data is downloaded.", severity: "success" as const },
    { text: "Your data could not be downloaded.", severity: "error" as const },
  ])("offers a copy first, and says here how that went: $text", async (result) => {
    const { onClose, onSubmit } = show({ onDownload: vi.fn(async () => result) });
    download();
    expect(await screen.findByRole("alert")).toHaveTextContent(result.text);
    expect(onClose).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not delete anything while the copy is on its way", async () => {
    let arrive = (_: { text: string; severity: "success" }) => {};
    show({ onDownload: () => new Promise((resolve) => (arrive = resolve)) });
    download();
    const remove = screen.getByRole("button", { name: "Delete account" });
    await waitFor(() => expect(remove).toBeDisabled());
    arrive({ text: "Your data is downloaded.", severity: "success" });
    await waitFor(() => expect(remove).toBeEnabled());
  });

  it("needs the password", async () => {
    const { onSubmit } = show();
    confirm();
    expect(await screen.findByText("Enter your current password.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    typePassword("secret1");
    confirm();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("secret1"));
  });

  // Whoever signs in with Google has none.
  it("needs the address of an account without a password", async () => {
    const { onSubmit } = show({ address: "sari@mail.test" });
    expect(screen.queryByLabelText("Current password")).toBeNull();
    const field = screen.getByLabelText("Your email address");
    expect(field).toHaveAccessibleDescription(/sari@mail\.test/);
    confirm();
    expect(await screen.findByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: " sari@mail.test " } });
    confirm();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("sari@mail.test"));
  });

  it("asks once, and cannot be closed while it is being done", async () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}));
    const { onClose } = show({ onSubmit });
    typePassword("secret1");
    confirm();
    const busy = await screen.findByRole("button", { name: "Deleting…" });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("says what went wrong", () => {
    show({ serverError: "Current password is incorrect." });
    expect(screen.getByRole("alert")).toHaveTextContent("Current password is incorrect.");
  });
});
