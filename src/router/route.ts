import { createElement } from "react";
import { createBrowserRouter } from "react-router";
import RootLayout from "../layout/RootLayout";
import RouteError from "../pages/RouteError";
import { RedirectIfAuth, RequireAdmin, RequireAuth } from "./guards";
import { lazyPage } from "./lazyPage";

const routeErrorElement = createElement(RouteError);

/** Until the first page is there, index.html shows the logo. */
const NothingYet = () => null;

const router = createBrowserRouter([
  {
    path: "/",
    Component: RootLayout,
    HydrateFallback: NothingYet,
    children: [
      {
        index: true,
        lazy: lazyPage(() => import("../pages/MainPage")),
        errorElement: routeErrorElement,
      },
      {
        path: "station/:id",
        lazy: lazyPage(() => import("../pages/StationDetail")),
        errorElement: routeErrorElement,
      },
      {
        path: "station/:id/route",
        lazy: lazyPage(() => import("../pages/Route")),
        errorElement: routeErrorElement,
      },
      {
        // To a place that is passed on in the state, and is not in the address.
        path: "route",
        lazy: lazyPage(() => import("../pages/Route")),
        errorElement: routeErrorElement,
      },
      {
        path: "terms",
        lazy: lazyPage(() => import("../pages/Terms")),
        errorElement: routeErrorElement,
      },
      {
        Component: RequireAuth,
        children: [
          {
            path: "trip",
            lazy: lazyPage(() => import("../pages/Trip")),
            errorElement: routeErrorElement,
          },
          {
            path: "profile",
            lazy: lazyPage(
              () => import("../pages/Profile"),
              ({ profileLoader, profileAction }) => ({
                loader: profileLoader,
                action: profileAction,
              }),
            ),
            errorElement: routeErrorElement,
          },
          {
            path: "profile/cars/new",
            lazy: lazyPage(() => import("../pages/AddCar")),
            errorElement: routeErrorElement,
          },
          {
            path: "profile/cars/:carId/edit",
            lazy: lazyPage(() => import("../pages/EditCar")),
            errorElement: routeErrorElement,
          },
          {
            Component: RequireAdmin,
            children: [
              {
                path: "admin",
                lazy: lazyPage(() => import("../pages/Admin")),
                errorElement: routeErrorElement,
              },
              {
                path: "admin/stations/new",
                lazy: lazyPage(() => import("../pages/AddStation")),
                errorElement: routeErrorElement,
              },
              {
                path: "admin/stations/:stationId/edit",
                lazy: lazyPage(() => import("../pages/EditStation")),
                errorElement: routeErrorElement,
              },
              {
                path: "admin/users/new",
                lazy: lazyPage(() => import("../pages/AddUser")),
                errorElement: routeErrorElement,
              },
            ],
          },
        ],
      },
      {
        path: "*",
        lazy: lazyPage(() => import("../pages/NotFound")),
        errorElement: routeErrorElement,
      },
    ],
  },
  {
    path: "/login",
    Component: RedirectIfAuth,
    HydrateFallback: NothingYet,
    children: [
      {
        index: true,
        lazy: lazyPage(() => import("../pages/Login")),
        errorElement: routeErrorElement,
      },
    ],
  },
  {
    // Not behind the guard: somebody else can still be signed in on this browser.
    path: "/login/google",
    HydrateFallback: NothingYet,
    lazy: lazyPage(
      () => import("../pages/GoogleReturn"),
      ({ googleReturnLoader }) => ({ loader: googleReturnLoader }),
    ),
    errorElement: routeErrorElement,
  },
  {
    path: "/signup",
    Component: RedirectIfAuth,
    HydrateFallback: NothingYet,
    children: [
      {
        index: true,
        lazy: lazyPage(() => import("../pages/Signup")),
        errorElement: routeErrorElement,
      },
    ],
  },
  {
    path: "/forgot-password",
    HydrateFallback: NothingYet,
    lazy: lazyPage(() => import("../pages/ForgotPassword")),
    errorElement: routeErrorElement,
  },
  {
    path: "/reset-password",
    HydrateFallback: NothingYet,
    lazy: lazyPage(() => import("../pages/ResetPassword")),
    errorElement: routeErrorElement,
  },
]);

export default router;
