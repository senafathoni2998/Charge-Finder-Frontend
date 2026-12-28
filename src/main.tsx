import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./i18n";
import { RouterProvider } from "react-router";
import router from "./router/route";
import { Provider } from "react-redux";
import store from "./app/store";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";
import { ThemeProvider } from "@mui/material/styles";
import { muiTheme } from "./theme/muiTheme";
import { updateReady } from "./hooks/useAppUpdate";
import { registerServiceWorker } from "./utils/registerServiceWorker";
import { watchSession } from "./utils/session";

watchSession();

// What comes after the # can be the code from an email about a forgotten password.
const withoutHash = <T extends { url: string }>(event: T): T => ({
  ...event,
  url: event.url.split("#")[0],
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SpeedInsights beforeSend={withoutHash} />
    <Analytics beforeSend={withoutHash} />
    <ThemeProvider theme={muiTheme}>
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>
    </ThemeProvider>
  </StrictMode>,
);

// Enable installability + offline support in production builds. No-ops in dev.
registerServiceWorker({ onUpdate: updateReady });
