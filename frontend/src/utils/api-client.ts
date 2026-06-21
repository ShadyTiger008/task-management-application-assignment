import { config } from "~/config";

// 1. We read the API base URL from our application config.
const API_URL = config.apiUrl;

// 2. RequestOptions extends standard fetch options to support query parameters.
interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | (string | number | boolean)[] | undefined>;
}

// 3. ApiError is a custom Error class that holds the HTTP status code (e.g. 400, 401, 404, 500)
// and specific validation errors sent by Zod from our backend.
export class ApiError extends Error {
  status: number;
  errors?: unknown;

  constructor(message: string, status: number, errors?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

interface RefreshResponse {
  accessToken: string;
}

interface ErrorResponse {
  message?: string;
  errors?: unknown;
}

// 4. Thread-safe Token Refresh Queue variables:
// If our page fires multiple API calls simultaneously and the access token expires,
// they will all fail with a 401 Unauthorized status. Instead of sending 10 refresh requests to the backend,
// we set 'isRefreshing' to true, send ONLY ONE refresh request, and queue up the rest of the calls in 'refreshSubscribers'.
let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

// 5. Adds a pending API call to the waitlist queue.
function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb);
}

// 6. Runs all waitlisted API calls after receiving the new token.
function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

// 7. handleTokenRefresh sends a POST request to '/auth/refresh' to swap the secure cookie refresh token for a fresh access token.
async function handleTokenRefresh(): Promise<string> {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    // Credentials: "include" makes sure browser cookies (our HTTP-only refreshToken) are sent along.
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to refresh token");
  }

  const data = (await response.json()) as RefreshResponse;
  // Save the new access token in localStorage.
  localStorage.setItem("accessToken", data.accessToken);
  return data.accessToken;
}

// 8. apiRequest is our wrapper function around the browser's raw 'fetch' method.
export async function apiRequest<T = unknown>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers, ...rest } = options;

  let url = `${API_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  // 9. Append query parameters (e.g. ?page=2&limit=10) to the URL string.
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      // Skip undefined or empty filter values.
      if (val !== undefined && val !== null && val !== "") {
        if (Array.isArray(val)) {
          // If it is an array, append each value separately under the same key name
          val.forEach((item) => {
            if (item !== undefined && item !== null && item !== "") {
              searchParams.append(key, String(item));
            }
          });
        } else {
          // Otherwise, append it normally
          searchParams.append(key, String(val));
        }
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  // 10. Helper function to compile headers (Content-Type, Authorization tokens, etc.).
  const getHeaders = () => {
    // Access token is loaded from client browser localStorage.
    const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
    const defaultHeaders: Record<string, string> = {};

    // Don't override Content-Type if uploading file attachments (FormData handles its own boundaries).
    if (!(options.body instanceof FormData)) {
      defaultHeaders["Content-Type"] = "application/json";
    }

    // Attach our Badge (JWT) as a 'Bearer' Authorization header.
    if (token) {
      defaultHeaders.Authorization = `Bearer ${token}`;
    }

    return {
      ...defaultHeaders,
      ...headers,
    };
  };

  // 11. Helper to run the fetch call.
  const executeRequest = async (): Promise<Response> => {
    return fetch(url, {
      ...rest,
      headers: getHeaders(),
      credentials: "include", // Ensure cookies are sent (crucial for refresh token cookie!).
    });
  };

  let response = await executeRequest();

  // 12. If the backend responds with 401 (Unauthorized), and we are in the browser and have a token,
  // we attempt to refresh the token automatically.
  if (
    response.status === 401 &&
    typeof window !== "undefined" &&
    localStorage.getItem("accessToken") &&
    !endpoint.includes("/auth/login") &&
    !endpoint.includes("/auth/signup") &&
    !endpoint.includes("/auth/refresh")
  ) {
    if (!isRefreshing) {
      isRefreshing = true;
      try {
        // Trigger the refresh API.
        const newAccessToken = await handleTokenRefresh();
        isRefreshing = false;
        // Wake up all waitlisted requests and tell them the new token!
        onRefreshed(newAccessToken);
        // Re-execute the original request that failed.
        response = await executeRequest();
      } catch {
        isRefreshing = false;
        onRefreshed("");
        // If refresh fails, clear storage (logout the user) and redirect to login screen.
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        window.location.href = "/login?expired=true";
        throw new ApiError("Session expired. Please log in again.", 401);
      }
    } else {
      // If a refresh is already running, create a Promise that waits until the refresh finishes.
      const retryPromise = new Promise<Response>((resolve, reject) => {
        subscribeTokenRefresh((token) => {
          if (!token) {
            reject(new ApiError("Session expired. Please log in again.", 401));
          } else {
            resolve(executeRequest()); // Re-run fetch
          }
        });
      });

      response = await retryPromise;
    }
  }

  // 13. Parse the response text.
  const responseText = await response.text();
  let data: ErrorResponse;
  try {
    data = (responseText ? JSON.parse(responseText) : {}) as ErrorResponse;
  } catch {
    data = { message: responseText };
  }

  // 14. If the request was not successful (status is not in 200-299 range), throw an ApiError.
  if (!response.ok) {
    throw new ApiError(
      data.message ?? "Something went wrong",
      response.status,
      data.errors
    );
  }

  return data as unknown as T;
}
