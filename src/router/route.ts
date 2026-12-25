import { createElement } from "react";
import { createBrowserRouter } from "react-router";
import PageLoading from "../layout/PageLoading";
import RootLayout from "../layout/RootLayout";
import RouteError from "../pages/RouteError";
import { RedirectIfAuth, RequireAdmin, RequireAuth } from "./guards";
import { lazyPage } from "./lazyPage";

const routeErrorElement = createElement(RouteError);

const router = createBrowserRouter([
  {
    path: "/",
    Component: RootLayout,
    HydrateFallback: PageLoading,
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
    HydrateFallback: PageLoading,
    children: [
      {
        index: true,
        lazy: lazyPage(() => import("../pages/Login")),
        errorElement: routeErrorElement,
      },
    ],
  },
  {
    path: "/signup",
    Component: RedirectIfAuth,
    HydrateFallback: PageLoading,
    children: [
      {
        index: true,
        lazy: lazyPage(() => import("../pages/Signup")),
        errorElement: routeErrorElement,
      },
    ],
  },
]);

export default router;
