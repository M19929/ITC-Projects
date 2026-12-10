import { Component, type ErrorInfo, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { isChunkLoadError, reloadOnceForNewBuild } from "@/app/lazyPage";

interface Props {
  /** Short name for the fallback text and logs, e.g. "New arrivals". */
  name: string;
  /** "card": a friendly retry card in place of the section. "silent": render nothing (floating widgets). */
  fallback?: "card" | "silent";
  /** When any of these change (e.g. the route), the boundary resets. */
  resetKeys?: unknown[];
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Keeps one broken section from taking down the page. Route-level errors are
 * handled by RouteErrorPage; this wraps sections and widgets inside a page.
 * Chunk-load failures trigger the same one-time reload as lazy routes.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error) && reloadOnceForNewBuild()) return;
    // No stack traces in the UI; a short note for developers only.
    if (import.meta.env.DEV) console.info(`[LittleNest] "${this.props.name}" failed`, error.message, info.componentStack?.split("\n")[1]?.trim());
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && (prev.resetKeys ?? []).some((k, i) => k !== this.props.resetKeys?.[i])) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback === "silent") return null;
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-4xl border border-line bg-paper px-6 py-10 text-center shadow-soft" data-testid="section-error">
        <p className="font-semibold text-ink">{this.props.name} couldn't load.</p>
        <p className="text-sm text-ink-soft">The rest of the page still works.</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
        >
          <RotateCcw className="size-4" aria-hidden /> Try again
        </button>
      </div>
    );
  }
}
