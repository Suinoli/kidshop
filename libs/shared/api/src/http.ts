// Read VITE_API_URL. Reference `import.meta.env` literally so Vite can
// statically inject it at build time — reading it off a `const meta = import.meta`
// alias leaves `meta.env` undefined at runtime and forces the localhost fallback.
const env = (
  import.meta as ImportMeta & { env: Record<string, string | undefined> }
).env;

export const API_BASE_URL = env.VITE_API_URL ?? "http://localhost:8000/api/v1";

const AUTH_STORAGE_KEY = "shopkid-seller-auth";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Read the JWT from the persisted Zustand auth session. */
export function getAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { session?: { token?: string } } };
    return parsed.state?.session?.token ?? null;
  } catch {
    return null;
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) {
      const first = body.detail[0] as { msg?: string } | undefined;
      if (first?.msg) return first.msg;
    }
  } catch {
    // ignore malformed error bodies
  }
  return `Request failed (${response.status})`;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      `Cannot reach the API at ${API_BASE_URL}. Is the FastAPI server running?`,
      0,
    );
  }

  if (!response.ok) {
    if (response.status === 401 && token && !path.startsWith("/auth/login")) {
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // ignore storage failures
      }
      window.dispatchEvent(new Event("shopkid:unauthorized"));
    }
    throw new ApiError(await parseError(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
