import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { AppProviders } from "./app/AppProviders";
import { isChunkLoadError, prefetchPages, reloadOnceForNewBuild } from "./app/lazyPage";
import { router } from "./app/router";
import "./styles/globals.css";

// Vite reports a failed <link rel="modulepreload"> (e.g. an old chunk after a deploy) here.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadOnceForNewBuild()) event.preventDefault();
});
// Any other stale-chunk rejection that escaped a route.
window.addEventListener("unhandledrejection", (event) => {
  if (isChunkLoadError(event.reason) && reloadOnceForNewBuild()) event.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </AppProviders>
  </StrictMode>,
);

// Load the other pages' code in the background once the home page is idle.
prefetchPages();
