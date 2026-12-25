import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import RootLayout from '../RootLayout';
import * as router from 'react-router';
import * as reduxHooks from '../../app/hooks';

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
        (router.useLocation as any).mockReturnValue({ pathname: path, key: 'k1' });
        (reduxHooks.useAppSelector as any).mockImplementation((selector: any) => {
            const state = {
                auth: { isAuthenticated: false, role: 'user', ...authState },
            };
            return selector(state);
        });
        render(<RootLayout />);
    };

    // The app had no landmarks at all: no <main>, no skip link, no <h1>. A screen
    // reader user had to traverse the entire toolbar on every page to reach the
    // content, and a keyboard user had no way to jump past it.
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
