import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import ChangeEmailDialog from "../ChangeEmailDialog";

const show = (over: Partial<ComponentProps<typeof ChangeEmailDialog>> = {}) => {
  const props = {
    open: true,
    current: "old@example.test",
    onClose: vi.fn(),
    serverError: null,
    onDismissError: vi.fn(),
    onSubmit: vi.fn(),
    ...over,
  };
  render(<ChangeEmailDialog {...props} />);
  return props;
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Change email" }));

describe("ChangeEmailDialog", () => {
  it("sends the new address and the password", async () => {
    const { onSubmit } = show();
    expect(screen.getByText(/old@example\.test/)).toBeInTheDocument();
    type("New email", " new@example.test ");
    type("Current password", "secret1");
    save();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: "new@example.test",
        currentPassword: "secret1",
      }),
    );
  });

  it("says what happens to signing in with Google, to whoever does", () => {
    show();
    expect(screen.queryByText(/Google/)).toBeNull();
    cleanup();
    show({ hasGoogle: true });
    expect(screen.getByText(/Google as before no longer opens this account/)).toBeInTheDocument();
  });

  it.each([
    ["no address", "secret1", "Please enter a valid email address."],
    ["new@example.test", "", "Enter your current password."],
  ])("needs both: %j, %j", async (email, password, problem) => {
    const { onSubmit } = show();
    type("New email", email);
    type("Current password", password);
    save();
    expect(await screen.findByText(problem)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("says what went wrong", () => {
    show({ serverError: "Email is already in use." });
    expect(screen.getByRole("alert")).toHaveTextContent("Email is already in use.");
  });
});
