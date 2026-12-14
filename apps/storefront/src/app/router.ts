import { useEffect, useState } from "react";

export function useLocation(): string {
  const [location, setLocation] = useState(
    () => window.location.pathname + window.location.search,
  );

  useEffect(() => {
    const onChange = () =>
      setLocation(window.location.pathname + window.location.search);
    window.addEventListener("popstate", onChange);
    return () => window.removeEventListener("popstate", onChange);
  }, []);

  return location;
}

export function navigate(to: string) {
  window.history.pushState({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0 });
}

export function parseLocation(location: string) {
  const url = new URL(location, window.location.origin);
  return { pathname: url.pathname, searchParams: url.searchParams };
}

export function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "" || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
