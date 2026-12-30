import { describe, it, expect, vi } from "vitest";
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";

const small = new File(["x"], "photo.jpg", { type: "image/jpeg" });
const shrinkPhoto = vi.fn(async () => small);
vi.mock("../../../../utils/photo", () => ({ shrinkPhoto: () => shrinkPhoto() }));

import { MemoryRouter } from "react-router";
import * as session from "../../../../api/session";
import SignupFormCard from "../SignupFormCard";

type Overrides = Partial<React.ComponentProps<typeof SignupFormCard>>;

function renderCard(overrides: Overrides = {}) {
  const props = {
    serverError: null,
    onDismissError: vi.fn(),
    onSubmit: vi.fn(),
    onNavigateToLogin: vi.fn(),
    ...overrides,
  };
  render(<SignupFormCard {...props} />, { wrapper: MemoryRouter });
  return props;
}

const fillValid = () => {
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Jane Doe" },
  });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "jane@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "password123" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "password123" },
  });
};

describe("SignupFormCard", () => {
  // Somebody who has filled in the whole form already does not need it any more.
  it("offers Google before the form", async () => {
    vi.spyOn(session, "canSignInWithGoogle").mockResolvedValue(true);
    renderCard();
    const google = await screen.findByRole("link", { name: "Continue with Google" });
    const position = google.compareDocumentPosition(screen.getByLabelText("Name"));
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // In this tab, what they had typed would be gone when they come back.
  it("lets people read what they agree to, in a tab of its own", () => {
    renderCard();
    const link = screen.getByRole("link", { name: "Terms and Privacy" });
    expect(link).toHaveAttribute("href", "/terms");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.parentElement).toHaveTextContent(
      "By creating an account, you agree to the Terms and Privacy.",
    );
  });

  it("should render the title + subtitle", () => {
    renderCard();
    expect(screen.getByText("Create your account")).toBeInTheDocument();
    expect(
      screen.getByText("Save your cars, report how a station is doing, and try charging at the sample stations."),
    ).toBeInTheDocument();
  });

  it("should render all the fields", () => {
    renderCard();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Region (optional)")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
  });

  it("should send along a photo that is small enough to upload", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    const props = renderCard();
    fillValid();
    fireEvent.change(screen.getByLabelText("Profile photo (optional)"), {
      target: { files: [new File(["x"], "me.heic")] },
    });
    await act(async () => {});
    fireEvent.click(screen.getByText("Create account"));
    await waitFor(() =>
      expect(props.onSubmit).toHaveBeenCalledWith(expect.anything(), {
        remember: true,
        image: small,
      }),
    );
  });

  it("should wait for a photo that is still being made smaller", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    let ready: (photo: File) => void = () => {};
    shrinkPhoto.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
    renderCard();
    fireEvent.change(screen.getByLabelText("Profile photo (optional)"), {
      target: { files: [new File(["x"], "me.heic")] },
    });
    expect(screen.getByText("Create account")).toBeDisabled();
    await act(async () => ready(small));
    expect(screen.getByText("Create account")).toBeEnabled();
  });

  it("should not judge a password before there is one", () => {
    renderCard();
    expect(screen.queryByText(/Strength:/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Password123" },
    });
    expect(screen.getByText("Strength: Strong")).toBeInTheDocument();
  });

  it("should say what a password needs before it is refused", () => {
    renderCard();
    expect(
      screen.getByText("At least 7 characters, including a number"),
    ).toBeInTheDocument();
  });

  // The server refuses an account without a name, with a message that does not say so.
  it("should ask for a name", async () => {
    const props = renderCard();
    fillValid();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " " } });
    fireEvent.click(screen.getByText("Create account"));
    expect(await screen.findByText("Name is required.")).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("should bring up the keyboard with the @ on it", () => {
    renderCard();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
  });

  // The form is taller than a phone. At the top, a message was out of sight.
  it("should show why it failed next to the button that was just pressed", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderCard({ serverError: "Email already exists" });
    expect(
      screen
        .getByLabelText("Confirm password")
        .compareDocumentPosition(screen.getByText("Email already exists")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole("alert")]);
  });

  it("should render the remember checkbox, submit button and sign-in link", () => {
    renderCard();
    expect(screen.getByText("Remember my email")).toBeInTheDocument();
    expect(screen.getByText("Create account")).toBeInTheDocument();
    expect(screen.getByText("Already have an account?")).toBeInTheDocument();
    expect(screen.getByText("Sign in")).toBeInTheDocument();
  });

  it("should call onNavigateToLogin when the Sign in link is clicked", () => {
    const props = renderCard();
    fireEvent.click(screen.getByText("Sign in"));
    expect(props.onNavigateToLogin).toHaveBeenCalledTimes(1);
  });

  it("should show the server error alert + call onDismissError on close", () => {
    const props = renderCard({ serverError: "Email already exists" });
    expect(screen.getByText("Email already exists")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(props.onDismissError).toHaveBeenCalledTimes(1);
  });

  it("should toggle password visibility", () => {
    renderCard();
    const passwordField = screen.getByLabelText("Password");
    expect(passwordField).toHaveAttribute("type", "password");
    fireEvent.click(screen.getAllByLabelText("Show password")[0]);
    expect(passwordField).toHaveAttribute("type", "text");
  });

  it("should call onSubmit with the values + options on a valid submit", async () => {
    const props = renderCard();
    fillValid();
    fireEvent.click(screen.getByText("Create account"));

    await waitFor(() => expect(props.onSubmit).toHaveBeenCalled());
    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Jane Doe",
        email: "jane@example.com",
        password: "password123",
        confirm: "password123",
      }),
      { remember: true, image: null },
    );
  });

  it("should block submit + show an error for an invalid email", async () => {
    const props = renderCard();
    fillValid();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByText("Create account"));

    await waitFor(() =>
      expect(
        screen.getByText("Please enter a valid email address."),
      ).toBeInTheDocument(),
    );
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("should block submit + show a mismatch error when passwords differ", async () => {
    const props = renderCard();
    fillValid();
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "different123" },
    });
    fireEvent.click(screen.getByText("Create account"));

    await waitFor(() =>
      expect(screen.getByText("Passwords do not match.")).toBeInTheDocument(),
    );
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("should render within a Card component", () => {
    const { container } = render(
      <SignupFormCard
        serverError={null}
        onDismissError={vi.fn()}
        onSubmit={vi.fn()}
        onNavigateToLogin={vi.fn()}
      />,
      { wrapper: MemoryRouter },
    );
    expect(container.querySelector(".MuiCard-root")).toBeInTheDocument();
  });
});
