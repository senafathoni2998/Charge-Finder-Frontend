import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { act, cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Dialog } from '@mui/material';
import i18n from '../../i18n';
import RootLayout from '../RootLayout';
import * as router from 'react-router';
import * as reduxHooks from '../../app/hooks';
import { noticeSeen } from '../../features/auth/authSlice';
import { updateReady, updateSeen } from '../../hooks/useAppUpdate';

// Mock react-router
vi.mock('react-router', async () => {
    const actual = await vi.importActual('react-router');
    return {
        ...actual,
        useLocation: vi.fn(),
        useNavigate: vi.fn(),
        useNavigation: vi.fn(),
        Outlet: () => <div data-testid="outlet" />,
    };
});

// Mock hooks
vi.mock('../../app/hooks', () => ({
    useAppSelector: vi.fn(),
    useAppDispatch: vi.fn(),
}));

const syncPush = vi.hoisted(() => vi.fn());
vi.mock('../../utils/push', () => ({ syncPush }));

// Mock MUI icons to avoid massive imports issues during test environment setup if any? 
// No, JSDOM handles them fine usually. But let's verify.

describe('RootLayout', () => {
    const mockNavigate = vi.fn();
    const mockDispatch = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        (router.useNavigate as any).mockReturnValue(mockNavigate);
        (router.useNavigation as any).mockReturnValue({ state: 'idle' });
        (reduxHooks.useAppDispatch as any).mockReturnValue(mockDispatch);
    });

    // `behind` is how many pages the person can go back in this tab.
    const setup = (path = '/', authState = {}, behind = 1) => {
        window.history.replaceState({ idx: behind }, '');
        (router.useLocation as any).mockReturnValue({ pathname: path, search: '', hash: '', key: 'k1' });
        (reduxHooks.useAppSelector as any).mockImplementation((selector: any) => {
            const state = {
                auth: { isAuthenticated: false, role: 'user', ...authState },
            };
            return selector(state);
        });
        return render(<RootLayout />);
    };

    // The browser can have another address by now, or the server have forgotten it.
    it('keeps the notifications going for whoever is signed in', () => {
        setup('/');
        expect(syncPush).not.toHaveBeenCalled();
        cleanup();
        setup('/', { isAuthenticated: true });
        expect(syncPush).toHaveBeenCalledTimes(1);
    });

    // They come in the language that the server knows of this browser.
    it('tells the server about another language', async () => {
        setup('/', { isAuthenticated: true });
        await act(() => i18n.changeLanguage('id'));
        expect(syncPush).toHaveBeenCalledTimes(2);
        await act(() => i18n.changeLanguage('en'));
    });

    // On a page that is open to everybody, the page itself does not lead to signing in.
    it('says that a session has ended, and leads to signing in and back again', () => {
        setup('/station/s1', { notice: 'Your session has expired.' });
        expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired.');

        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(mockNavigate).toHaveBeenCalledWith('/login?next=%2Fstation%2Fs1', {
            state: { detour: true },
        });
    });

    describe('a new version', () => {
        const ready = 'A new version is ready.';
        afterEach(() => act(updateSeen));

        it('is there, and waits until somebody loads it', () => {
            setup('/trip');
            expect(screen.queryByText(ready)).not.toBeInTheDocument();
            act(updateReady);
            expect(screen.getByRole('alert')).toHaveTextContent(ready);
            expect(mockNavigate).not.toHaveBeenCalled();

            fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
            expect(mockNavigate).toHaveBeenCalledWith(0);
        });

        // The first page of somebody who opens the app can come later than the news.
        it('is not forgotten before there is a page to say it on', () => {
            updateReady();
            setup('/');
            expect(screen.getByRole('alert')).toHaveTextContent(ready);
        });

        it('can wait until later', async () => {
            setup('/trip');
            act(updateReady);
            fireEvent.click(screen.getByRole('button', { name: 'Close' }));
            await waitFor(() => expect(screen.queryByText(ready)).not.toBeInTheDocument());
        });

        it('lets the end of a session go first', () => {
            setup('/trip', { notice: 'Your session has expired.' });
            act(updateReady);
            expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired.');
        });
    });

    // An open dialog hides the rest of the page from screen readers. It closes when the
    // session ends, but not before this has been said.
    it('says it to a screen reader too while a dialog is open', () => {
        const { rerender } = setup('/station/s1');
        render(<Dialog open>Buy a ticket</Dialog>);
        (reduxHooks.useAppSelector as any).mockImplementation((selector: any) =>
            selector({ auth: { isAuthenticated: false, notice: 'Your session has expired.' } })
        );
        rerender(<RootLayout />);
        expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired.');
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    });

    it('says it until somebody has seen it', () => {
        setup('/', { notice: 'Your session has expired.' });
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(mockDispatch).toHaveBeenCalledWith(noticeSeen());
        cleanup();

        setup('/');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    // The app had no landmarks at all: no <main>, no skip link, no <h1>. A screen
    // reader user had to traverse the entire toolbar on every page to reach the
    // content, and a keyboard user had no way to jump past it.
    it('says goodbye to whoever deleted their account, without asking them to sign in', () => {
        setup('/', { isFarewell: true });
        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Your account is deleted.');
        expect(within(alert).queryByRole('button', { name: 'Sign in' })).toBeNull();
        fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
        expect(mockDispatch).toHaveBeenCalledWith(noticeSeen());
    });

    it('wraps page content in a main landmark', () => {
        setup();
        expect(screen.getByRole('main')).toBeInTheDocument();
    });

    it('offers a skip link as the first focusable element', () => {
        setup();
        const skip = screen.getByRole('link', { name: /skip to main content/i });
        expect(skip).toBeInTheDocument();
        expect(skip.getAttribute('href')).toBe('#main-content');
    });

    it('should render correct title for root path', () => {
        setup('/');
        expect(screen.getByText('ChargeFinder')).toBeInTheDocument();
        expect(screen.getByTestId('outlet')).toBeInTheDocument();
    });

    // Every page was called the same, in the history and between the open tabs.
    it('gives every page its own title', () => {
        setup('/profile');
        expect(document.title).toBe('Profile | Charge Finder Demo');
        cleanup();
        setup('/terms');
        expect(document.title).toBe('Terms and Privacy | Charge Finder Demo');
        cleanup();
        setup('/');
        expect(document.title).toMatch(/^Charge Finder - EV Charging Station Locator/);
    });

    it('should show Back button on non-root path', () => {
        setup('/profile');
        const backButton = screen.getByLabelText('Go back');
        expect(backButton).toBeInTheDocument();
        expect(screen.getByText('Profile')).toBeInTheDocument();

        fireEvent.click(backButton);
        expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it('should navigate back correctly for generic paths', () => {
        setup('/station/123');
        const backButton = screen.getByLabelText('Go back');
        fireEvent.click(backButton);
        expect(mockNavigate).toHaveBeenCalledWith(-1);
    });

    // A shared link opens a station with nothing behind it, and the button did nothing.
    // The same after signing in on the way to a page.
    it.each([
        ['/station/123', '/'],
        ['/station/123/route', '/station/123'],
        ['/route', '/'],
        ['/admin/stations/new', '/admin'],
        ['/profile/cars/new', '/profile'],
    ])('goes one page up from %s when there is nothing to go back to', (path, above) => {
        setup(path, {}, 0);
        fireEvent.click(screen.getByLabelText('Go back'));
        expect(mockNavigate).toHaveBeenCalledWith(above);
    });

    // The page before it is often the form that was just saved.
    it('goes to the map from the admin page', () => {
        setup('/admin', { isAuthenticated: true, role: 'admin' });
        fireEvent.click(screen.getByLabelText('Go back'));
        expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it.each(['/station/s1/route', '/route'])('says that %s is the way to somewhere', (path) => {
        setup(path);
        expect(screen.getByText('Route')).toBeInTheDocument();
    });

    it('says that a car is being edited', () => {
        setup('/profile/cars/c1/edit');
        expect(screen.getByText('Edit Car')).toBeInTheDocument();
    });

    it('should show Admin button for admin users', () => {
        setup('/', { isAuthenticated: true, role: 'admin' });
        const adminButton = screen.getByLabelText('Open admin console');
        expect(adminButton).toBeInTheDocument();
        
        fireEvent.click(adminButton);
        expect(mockNavigate).toHaveBeenCalledWith('/admin');
    });

    it('should not show Admin button for non-admin users', () => {
        setup('/', { isAuthenticated: true, role: 'user' });
        expect(screen.queryByLabelText('Open admin console')).not.toBeInTheDocument();
    });

    // It led to the page that was already open.
    it('leaves the Admin button out on the admin page itself', () => {
        setup('/admin', { isAuthenticated: true, role: 'admin' });
        expect(screen.queryByLabelText('Open admin console')).not.toBeInTheDocument();
    });

    // Every other page has a heading of its own.
    it('is the heading of the map only', () => {
        setup('/');
        expect(
            screen.getByRole('heading', { level: 1, name: 'ChargeFinder' })
        ).toBeInTheDocument();
        cleanup();
        setup('/trip');
        expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    });

    it('should show loading indicator when navigating', () => {
        (router.useNavigation as any).mockReturnValue({ state: 'loading' });
        setup('/');
        expect(screen.getByText('Loading data...')).toBeInTheDocument();
    });

    // It sits next to the search box on the map now. Up here it was the fifth icon in
    // a row that no longer fitted on a small phone.
    it('leaves the filters to the map page', () => {
        setup('/');
        expect(screen.queryByLabelText('Open filters')).not.toBeInTheDocument();
    });
});
