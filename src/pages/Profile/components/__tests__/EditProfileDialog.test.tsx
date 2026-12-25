import { describe, it, expect, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";

const photo = new File(["x"], "photo.jpg", { type: "image/jpeg" });
const shrinkPhoto = vi.fn(async () => photo);
vi.mock("../../../../utils/photo", () => ({ shrinkPhoto: () => shrinkPhoto() }));

import EditProfileDialog from "../EditProfileDialog";

type Overrides = Partial<React.ComponentProps<typeof EditProfileDialog>>;

function renderDialog(overrides: Overrides = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    email: "jane@example.com",
    initialName: "Jane Doe",
    initialRegion: "Jakarta",
    serverError: null,
    onDismissError: vi.fn(),
    onSubmit: vi.fn(),
    ...overrides,
  };
  render(<EditProfileDialog {...props} />);
  return props;
}

describe("EditProfileDialog", () => {
  it("renders the dialog when open", () => {
    renderDialog();
    expect(screen.getByText("Edit profile")).toBeInTheDocument();
  });

  it("does not render when closed", () => {
    renderDialog({ open: false });
    expect(screen.queryByText("Edit profile")).not.toBeInTheDocument();
  });

  it("pre-fills the name + region and disables the email", () => {
    renderDialog();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Jane Doe");
    expect(screen.getByLabelText("Region")).toHaveValue("Jakarta");
    const emailField = screen.getByLabelText("Email");
    expect(emailField).toHaveValue("jane@example.com");
    expect(emailField).toBeDisabled();
  });

  it("shows the current photo and sends a new one along", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    const props = renderDialog({ avatarUrl: "https://x.test/now.jpg" });
    expect(document.querySelector("img")).toHaveAttribute("src", "https://x.test/now.jpg");

    fireEvent.change(screen.getByLabelText("Profile photo (optional)"), {
      target: { files: [new File(["x"], "IMG_1.heic")] },
    });
    await waitFor(() =>
      expect(document.querySelector("img")).toHaveAttribute("src", "blob:preview"),
    );
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() =>
      expect(props.onSubmit).toHaveBeenCalledWith(
        { name: "Jane Doe", region: "Jakarta" },
        photo,
      ),
    );
  });

  // It was saved without the photo when the button was pressed too soon.
  it("waits for a photo that is still being made smaller", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    let ready: (photo: File) => void = () => {};
    shrinkPhoto.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
    renderDialog();
    fireEvent.change(screen.getByLabelText("Profile photo (optional)"), {
      target: { files: [new File(["x"], "IMG_1.heic")] },
    });
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await act(async () => ready(photo));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("does not send the form twice", async () => {
    const props = renderDialog({ onSubmit: vi.fn(() => new Promise<void>(() => {})) });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const button = await screen.findByRole("button", { name: "Saving…" });
    expect(button).toBeDisabled();
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("cannot be closed while it is being saved", async () => {
    const props = renderDialog({ onSubmit: vi.fn(() => new Promise<void>(() => {})) });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByRole("button", { name: "Saving…" });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("starts from the profile again when it is opened again", async () => {
    const props = {
      onClose: vi.fn(),
      email: "jane@example.com",
      initialName: "Jane Doe",
      initialRegion: "",
      serverError: null,
      onDismissError: vi.fn(),
      onSubmit: vi.fn(),
    };
    const { rerender } = render(<EditProfileDialog {...props} open />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Other" } });
    rerender(<EditProfileDialog {...props} open={false} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<EditProfileDialog {...props} open />);
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Jane Doe");
  });

  it("shows the server error alert + calls onDismissError on close", () => {
    const props = renderDialog({ serverError: "Could not update profile." });
    expect(screen.getByText("Could not update profile.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(props.onDismissError).toHaveBeenCalled();
  });

  it("calls onClose when Cancel is clicked", () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText("Cancel"));
    expect(props.onClose).toHaveBeenCalled();
  });

  it("submits the values + image (null) on Save changes", async () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText("Save changes"));

    await waitFor(() =>
      expect(props.onSubmit).toHaveBeenCalledWith(
        { name: "Jane Doe", region: "Jakarta" },
        null,
      ),
    );
  });

  // The server keeps the old one. It looked removed until the next time somebody signed in.
  it("does not pretend that a region can be removed", async () => {
    const props = renderDialog();
    fireEvent.change(screen.getByLabelText("Region"), { target: { value: " " } });
    fireEvent.click(screen.getByText("Save changes"));
    expect(
      await screen.findByText("A region can be changed, but not removed."),
    ).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("does not ask for a region that was never given", async () => {
    const props = renderDialog({ initialRegion: "" });
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalled());
  });

  it("blocks submit + shows an error when the name is empty", async () => {
    const props = renderDialog({ initialName: "" });
    fireEvent.click(screen.getByText("Save changes"));

    await waitFor(() =>
      expect(screen.getByText("Name is required.")).toBeInTheDocument(),
    );
    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});
