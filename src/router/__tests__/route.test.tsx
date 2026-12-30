import { describe, it, expect, vi } from 'vitest';
import * as router from 'react-router';

// Mock dependencies
vi.mock('react-router', async () => {
    const actual = await vi.importActual('react-router');
    return {
        ...actual,
        createBrowserRouter: vi.fn(),
    };
});

// Mock Layouts and Guards
vi.mock('../../layout/RootLayout', () => ({ default: () => 'RootLayout' }));
vi.mock('../guards', () => ({
    RequireAuth: () => 'RequireAuth',
    RedirectIfAuth: () => 'RedirectIfAuth',
    RequireAdmin: () => 'RequireAdmin',
}));
vi.mock('../../pages/RouteError', () => ({ default: () => 'RouteError' }));

// Mock Pages
vi.mock('../../pages/MainPage', () => ({ default: () => 'MainPage' }));
vi.mock('../../pages/StationDetail', () => ({ default: () => 'StationDetail' }));
vi.mock('../../pages/Profile', () => ({ 
    default: () => 'Profile', 
    profileLoader: () => 'profileLoader', 
    profileAction: () => 'profileAction' 
}));
vi.mock('../../pages/AddCar', () => ({
    default: () => 'AddCar',
    addCarAction: () => 'addCarAction'
}));
vi.mock('../../pages/Trip', () => ({ default: () => 'Trip' }));
vi.mock('../../pages/EditCar', () => ({ 
    default: () => 'EditCar', 
    editCarAction: () => 'editCarAction' 
}));
vi.mock('../../pages/Admin', () => ({ default: () => 'Admin' }));
vi.mock('../../pages/AddStation', () => ({
    default: () => 'AddStation',
}));
vi.mock('../../pages/EditStation', () => ({
    default: () => 'EditStation',
}));
vi.mock('../../pages/AddUser', () => ({ 
    default: () => 'AddUser', 
    addUserAction: () => 'addUserAction' 
}));
vi.mock('../../pages/Login', () => ({ 
    default: () => 'Login', 
    loginAction: () => 'loginAction' 
}));
vi.mock('../../pages/GoogleReturn', () => ({
    default: () => 'GoogleReturn',
    googleReturnLoader: () => 'googleReturnLoader',
}));
vi.mock('../../pages/Signup', () => ({ 
    default: () => 'Signup', 
    signupAction: () => 'signupAction' 
}));
vi.mock('../../pages/ForgotPassword', () => ({ default: () => 'ForgotPassword' }));
vi.mock('../../pages/ResetPassword', () => ({ default: () => 'ResetPassword' }));
vi.mock('../../pages/Terms', () => ({ default: () => 'Terms' }));
vi.mock('../../pages/NotFound', () => ({ default: () => 'NotFound' }));

// Import the router after mocks
import '../route';

// The router is built once, at import time. Vitest 5 clears mock call history
// before every test (clearMocks defaults to true), so capture that call now.
const createBrowserRouterCall = (router.createBrowserRouter as any).mock.calls[0];

describe('Router Configuration', () => {
    const getRouteConfig = () => createBrowserRouterCall[0];

    const findRoute = (routes: any[], path?: string) => {
        return routes.find(r => r.path === path);
    };

    const findIndexRoute = (routes: any[]) => {
        return routes.find(r => r.index === true);
    };

    const findComponentRoute = (routes: any[], componentName: string) => {
        return routes.find(r => r.Component && r.Component() === componentName);
    }

    it('should create browser router with correct configuration', () => {
        expect(createBrowserRouterCall).toBeDefined();
        const routeConfig = getRouteConfig();
        expect(routeConfig.map((route: any) => route.path)).toEqual([
            '/',
            '/login',
            '/login/google',
            '/signup',
            '/forgot-password',
            '/reset-password',
        ]);
    });

    // The screen stayed empty until the code of the first page had arrived.
    it('has something to show while the first page is on its way', () => {
        for (const route of getRouteConfig()) expect(route.HydrateFallback).toBeDefined();
    });

    it('should configure public routes properly', async () => {
        const routes = getRouteConfig();
        const rootRoute = findRoute(routes, '/');
        expect(rootRoute).toBeDefined();

        // Main Page
        const mainPage = findIndexRoute(rootRoute.children);
        const mainPageLoaded = await mainPage.lazy();
        expect(mainPageLoaded.Component()).toBe('MainPage');

        // Station Detail
        const stationDetail = findRoute(rootRoute.children, 'station/:id');
        const stationDetailLoaded = await stationDetail.lazy();
        expect(stationDetailLoaded.Component()).toBe('StationDetail');

        // What people agree to, before they have an account
        const terms = findRoute(rootRoute.children, 'terms');
        const termsLoaded = await terms.lazy();
        expect(termsLoaded.Component()).toBe('Terms');

        // Not Found
        const notFound = findRoute(rootRoute.children, '*');
        const notFoundLoaded = await notFound.lazy();
        expect(notFoundLoaded.Component()).toBe('NotFound');
    });

    it('should configure protected routes properly', async () => {
        const routes = getRouteConfig();
        const rootRoute = findRoute(routes, '/');
        
        const protectedWrapper = findComponentRoute(rootRoute.children, 'RequireAuth');
        expect(protectedWrapper).toBeDefined();

        // Trip planner
        const trip = findRoute(protectedWrapper.children, 'trip');
        const tripLoaded = await trip.lazy();
        expect(tripLoaded.Component()).toBe('Trip');

        // Profile
        const profile = findRoute(protectedWrapper.children, 'profile');
        const profileLoaded = await profile.lazy();
        expect(profileLoaded.Component()).toBe('Profile');
        expect(profileLoaded.loader()).toBe('profileLoader');
        expect(profileLoaded.action()).toBe('profileAction');

        // Add Car
        const addCar = findRoute(protectedWrapper.children, 'profile/cars/new');
        const addCarLoaded = await addCar.lazy();
        expect(addCarLoaded.Component()).toBe('AddCar');
        // Car forms are now client-side react-hook-form forms — no route actions.
        expect(addCarLoaded.action).toBeUndefined();

        // Edit Car
        const editCar = findRoute(protectedWrapper.children, 'profile/cars/:carId/edit');
        const editCarLoaded = await editCar.lazy();
        expect(editCarLoaded.Component()).toBe('EditCar');
        expect(editCarLoaded.action).toBeUndefined();
    });

    it('should configure admin routes properly', async () => {
        const routes = getRouteConfig();
        const rootRoute = findRoute(routes, '/');
        const protectedWrapper = findComponentRoute(rootRoute.children, 'RequireAuth');
        
        const adminWrapper = findComponentRoute(protectedWrapper.children, 'RequireAdmin');
        expect(adminWrapper).toBeDefined();

        // Admin Dashboard
        const adminDash = findRoute(adminWrapper.children, 'admin');
        const adminDashLoaded = await adminDash.lazy();
        expect(adminDashLoaded.Component()).toBe('Admin');

        // Add Station
        const addStation = findRoute(adminWrapper.children, 'admin/stations/new');
        const addStationLoaded = await addStation.lazy();
        expect(addStationLoaded.Component()).toBe('AddStation');
        expect(addStationLoaded.action).toBeUndefined();

        // Edit Station
        const editStation = findRoute(adminWrapper.children, 'admin/stations/:stationId/edit');
        const editStationLoaded = await editStation.lazy();
        expect(editStationLoaded.Component()).toBe('EditStation');
        expect(editStationLoaded.action).toBeUndefined();

        // Add User
        const addUser = findRoute(adminWrapper.children, 'admin/users/new');
        const addUserLoaded = await addUser.lazy();
        expect(addUserLoaded.Component()).toBe('AddUser');
        // AddUser is now a client-side react-hook-form form — no route action.
        expect(addUserLoaded.action).toBeUndefined();
    });

    // Not behind the guard: it signs somebody in, also when somebody else was before.
    it('should let somebody in who comes back from Google', async () => {
        const page = findRoute(getRouteConfig(), '/login/google');
        const loaded = await page.lazy();
        expect(loaded.Component()).toBe('GoogleReturn');
        expect(loaded.loader()).toBe('googleReturnLoader');
        expect(page.errorElement).toBeDefined();
    });

    // Somebody who is still signed in on this device can have forgotten it as well.
    it('should let everybody set a new password', async () => {
        const routes = getRouteConfig();
        const pages = ['/forgot-password', '/reset-password'].map((path) => findRoute(routes, path));
        const loaded = await Promise.all(pages.map((page) => page.lazy()));
        expect(loaded.map((page) => page.Component())).toEqual(['ForgotPassword', 'ResetPassword']);
        expect(pages.map((page) => page.errorElement)).not.toContain(undefined);
    });

    it('should configure auth routes (login/signup) properly', async () => {
        const routes = getRouteConfig();
        
        // Login
        const loginRoute = findRoute(routes, '/login');
        expect(loginRoute).toBeDefined();
        expect(loginRoute.Component()).toBe('RedirectIfAuth');
        
        const loginPage = findIndexRoute(loginRoute.children);
        const loginPageLoaded = await loginPage.lazy();
        expect(loginPageLoaded.Component()).toBe('Login');
        // Login is now a client-side react-hook-form form — no route action.
        expect(loginPageLoaded.action).toBeUndefined();

        // Signup
        const signupRoute = findRoute(routes, '/signup');
        expect(signupRoute).toBeDefined();
        expect(signupRoute.Component()).toBe('RedirectIfAuth');

        const signupPage = findIndexRoute(signupRoute.children);
        const signupPageLoaded = await signupPage.lazy();
        expect(signupPageLoaded.Component()).toBe('Signup');
        // Signup is now a client-side react-hook-form form — no route action.
        expect(signupPageLoaded.action).toBeUndefined();
    });
});
