// 1. "use client" makes this page interactive, running React state hooks in the user's browser.
"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "~/context/auth-context";
import { z } from "zod";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { cn } from "~/utils/cn";

// 2. loginSchema validates client-side input before sending requests to the backend.
const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

function LoginForm() {
  // 3. Destructure credentials state and hooks from our AuthContext provider.
  const { login, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams(); // Reads query parameters from the URL (like ?expired=true)
  
  // 4. Define local states for form fields, error messages, and submitting spinner.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [errors, setErrors] = useState<Record<string, string>>({}); // Form validation errors (e.g. invalid email)
  const [apiError, setApiError] = useState<string | null>(null); // Backend/Server errors (e.g. incorrect password)
  const [showSessionExpired, setShowSessionExpired] = useState(false);

  // 5. If the user is already logged in, redirect them to the home page immediately.
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push("/");
    }
  }, [isAuthenticated, isLoading, router]);

  // 6. If the URL contains "?expired=true", show a warning alert explaining they got logged out.
  useEffect(() => {
    if (searchParams.get("expired") === "true") {
      setShowSessionExpired(true);
    }
  }, [searchParams]);

  // 7. Show a loading spinner if the page is currently determining their logged-in state.
  if (isLoading || isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  // 8. Handle form submission when clicking the "Sign In" button.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // Prevent full page reload
    setErrors({});
    setApiError(null);
    setShowSessionExpired(false);
    setIsSubmitting(true);

    try {
      // Step A: Run client-side Zod validation first.
      loginSchema.parse({ email, password });

      // Step B: Submit the login request to the NestJS backend via the AuthProvider.
      await login(email, password);
    } catch (err: unknown) {
      if (err instanceof z.ZodError) {
        // Parse Zod errors and format them nicely under each input field.
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((validationError) => {
          if (validationError.path[0]) {
            fieldErrors[validationError.path[0] as string] = validationError.message;
          }
        });
        setErrors(fieldErrors);
      } else {
        // Show general API errors (e.g. Invalid password, network failure) above the form.
        const message = err instanceof Error ? err.message : "Failed to log in. Please check your credentials.";
        setApiError(message);
      }
    } finally {
      setIsSubmitting(false); // Stop the spinner
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-12 sm:px-6 lg:px-8 transition-colors duration-200">
      {/* Background Gradients */}
      <div className="absolute top-0 left-1/4 h-72 w-72 rounded-full bg-indigo-500/5 dark:bg-indigo-500/10 blur-3xl"></div>
      <div className="absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-emerald-500/5 dark:bg-emerald-500/10 blur-3xl"></div>

      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Task<span className="text-indigo-600 dark:text-indigo-400">Flow</span>
          </span>
        </div>
        <h2 className="mt-6 text-center text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Sign in to your account
        </h2>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400">
          Or{" "}
          <Link href="/signup" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 transition-colors">
            create a new account for free
          </Link>
        </p>
      </div>

      <div className="relative z-10 mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white/80 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 px-4 py-8 shadow-2xl rounded-2xl sm:px-10">
          {/* Expiration warning banner */}
          {showSessionExpired && (
            <div className="mb-4 rounded-lg bg-amber-500/10 border border-amber-500/20 p-4 text-sm text-amber-600 dark:text-amber-400">
              Your session has expired. Please sign in again.
            </div>
          )}

          {/* API Error banner */}
          {apiError && (
            <div className="mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 p-4 text-sm text-rose-600 dark:text-rose-400">
              {apiError}
            </div>
          )}

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email address
              </label>
              <div>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={cn(
                    errors.email && "border-rose-500/50 focus-visible:ring-rose-500"
                  )}
                  placeholder="you@example.com"
                />
                {errors.email && <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">{errors.email}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={cn(
                    errors.password && "border-rose-500/50 focus-visible:ring-rose-500"
                  )}
                  placeholder="••••••••"
                />
                {errors.password && <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">{errors.password}</p>}
              </div>
            </div>

            <div>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                ) : (
                  "Sign In"
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// 9. Export the page wrapped inside a React Suspense Boundary.
// This is required in Next.js when using `useSearchParams` inside a client component
// to prevent compilation errors during site builds.
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
