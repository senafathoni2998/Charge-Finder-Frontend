import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginFormCard from '../LoginFormCard';

type Overrides = Partial<React.ComponentProps<typeof LoginFormCard>>;

function renderCard(overrides: Overrides = {}) {
    const props = {
        defaultEmail: 'test@example.com',
        serverError: null,
        notice: null,
        onDismissError: vi.fn(),
        onSubmit: vi.fn(),
        onNavigateToSignup: vi.fn(),
        ...overrides,
    };
    render(<LoginFormCard {...props} />);
    return props;
}

describe('LoginFormCard', () => {
    it('should render the login card', () => {
        renderCard();
        expect(screen.getByText('Welcome back')).toBeInTheDocument();
        expect(
            screen.getByText('Sign in to access your car profile and tickets.')
        ).toBeInTheDocument();
    });

    it('should render email input with the default value', () => {
        renderCard();
        expect(screen.getByLabelText('Email')).toHaveValue('test@example.com');
    });

    // The card no longer accepts a default password: a password field has no
    // legitimate prefill, and the one it shipped with was a demo credential.
    it('should render the password input empty', () => {
        renderCard();
        expect(screen.getByLabelText('Password')).toHaveValue('');
    });

    it('should show the server error alert when provided', () => {
        renderCard({ serverError: 'Invalid credentials' });
        expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
    });

    it('should not show an error alert when serverError is null', () => {
        renderCard();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('should call onDismissError when the alert close button is clicked', () => {
        const props = renderCard({ serverError: 'Invalid credentials' });
        fireEvent.click(screen.getByLabelText('Close'));
        expect(props.onDismissError).toHaveBeenCalled();
    });

    it('should render "New here?" text', () => {
        renderCard();
        expect(screen.getByText(/New here?/)).toBeInTheDocument();
    });

    it('should render terms and privacy text', () => {
        renderCard();
        expect(
            screen.getByText(/By signing in, you agree to the demo Terms and Privacy./)
        ).toBeInTheDocument();
    });

    // It fills in the email next time. It does not keep the person signed in.
    it('should say what is remembered', () => {
        renderCard();
        expect(screen.getByRole('checkbox', { name: 'Remember my email' })).toBeChecked();
    });

    it('should bring up the keyboard with the @ on it', () => {
        renderCard();
        expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    });

    // It used to be a message at the bottom of the screen that was gone after three
    // seconds.
    it('should keep saying why the person has to sign in again', () => {
        renderCard({ notice: 'Your session has expired.' });
        expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired.');
    });

    it('should show a failed sign-in next to the button that was just pressed', () => {
        renderCard({ serverError: 'Invalid credentials' });
        expect(
            screen
                .getByLabelText('Password')
                .compareDocumentPosition(screen.getByText('Invalid credentials'))
        ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('should toggle password visibility when the eye icon is clicked', () => {
        renderCard();
        const passwordInput = screen.getByLabelText('Password');
        expect(passwordInput).toHaveAttribute('type', 'password');

        fireEvent.click(screen.getByLabelText('Show password'));
        expect(passwordInput).toHaveAttribute('type', 'text');
    });

    it('should say that a password cannot be reset yet when asked', () => {
        renderCard();
        fireEvent.click(screen.getByText('Forgot password?'));
        expect(
            // Was a developer note shown to users: "Forgot password (demo). Wire to
            // reset flow." Whatever the copy says, it must not leak implementation
            // status as if it were a message for the person locked out of their account.
            screen.getByText("Password reset isn't available yet. We're working on it.")
        ).toBeInTheDocument();
    });

    it('should call onNavigateToSignup when the create-account link is clicked', () => {
        const props = renderCard();
        fireEvent.click(screen.getByText('Create an account'));
        expect(props.onNavigateToSignup).toHaveBeenCalled();
    });

    it('should call onSubmit with the validated values + remember flag on a valid submit', async () => {
        const props = renderCard();
        fireEvent.change(screen.getByLabelText('Password'), {
            target: { value: 'password123' },
        });
        fireEvent.click(screen.getByText('Sign in'));

        await waitFor(() =>
            expect(props.onSubmit).toHaveBeenCalledWith(
                { email: 'test@example.com', password: 'password123' },
                true
            )
        );
    });

    it('should block submit and show a validation error for an invalid email', async () => {
        const props = renderCard({ defaultEmail: 'not-an-email' });
        fireEvent.click(screen.getByText('Sign in'));

        await waitFor(() =>
            expect(
                screen.getByText('Please enter a valid email address.')
            ).toBeInTheDocument()
        );
        expect(props.onSubmit).not.toHaveBeenCalled();
    });
});
