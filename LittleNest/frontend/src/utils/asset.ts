/** Resolve a public-folder path against Vite's base URL, so the app also works when hosted under a sub-path. */
export const asset = (path: string) => (path.startsWith("/") ? `${import.meta.env.BASE_URL}${path.slice(1)}` : path);
