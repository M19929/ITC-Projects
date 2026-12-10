import { useEffect, useState } from "react";
import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";
import { CloudOff, Home, RotateCcw } from "lucide-react";
import { isChunkLoadError, reloadOnceForNewBuild } from "@/app/lazyPage";
import { paths } from "@/app/paths";

/**
 * Shown instead of React Router's raw "Unexpected Application Error" screen.
 * `inline` renders inside the store layout (header and footer stay); the
 * top-level copy is self-contained in case the layout itself failed.
 */
export default function RouteErrorPage({ inline = false }: { inline?: boolean }) {
  const error = useRouteError();
  const chunk = isChunkLoadError(error);
  // A missing chunk after a new deployment: reload once, quietly.
  const [reloading] = useState(() => chunk && reloadOnceForNewBuild());

  useEffect(() => {
    if (!chunk) console.info("[LittleNest] route error", error); // info, not error: the UI already explains it
  }, [chunk, error]);

  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = reloading ? "Updating LittleNest…" : chunk ? "This page didn't load" : notFound ? "This page wandered off" : "Something went wrong";
  const body = reloading
    ? "A new version is available. Reloading…"
    : chunk
      ? "Your connection may have dropped, or we just released an update. Try again and it should open."
      : notFound
        ? "The link may be old or mistyped."
        : "Sorry about that. Try again, or head back home.";

  return (
    <div className={inline ? "ln-container py-16" : "flex min-h-[100dvh] items-center justify-center bg-cream p-4"}>
      <div role="alert" className="mx-auto flex max-w-lg flex-col items-center rounded-4xl border border-line bg-paper px-6 py-12 text-center shadow-soft" data-testid="route-error">
        <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-brand-mist text-brand-ink">
          {reloading ? <RotateCcw className="size-7 animate-spin" aria-hidden /> : <CloudOff className="size-7" aria-hidden />}
        </span>
        <h1 className="text-3xl">{title}</h1>
        <p className="mb-6 mt-2 max-w-sm text-sm text-ink-soft">{body}</p>
        {!reloading && (
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white shadow-clay transition-colors hover:bg-brand-hover"
            >
              <RotateCcw className="size-4" aria-hidden /> Try again
            </button>
            <Link to={paths.home} reloadDocument className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-paper px-6 text-sm font-semibold text-brand hover:bg-brand-mist">
              <Home className="size-4" aria-hidden /> Go home
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
