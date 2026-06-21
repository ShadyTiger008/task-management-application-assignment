// 1. "use client" tells Next.js this file contains React state/interactive hooks and runs in the user's browser, not just on the server.
"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "~/utils/api-client";

// 2. Interface User represents the shape of the user profile we receive from our backend.
interface User {
  id: string;
  name: string;
  email: string;
  role?: 'USER' | 'ADMIN';
  avatarUrl?: string | null;
}

// 3. Interface AuthContextType outlines the public features shared with components tuning in to this context.
interface AuthContextType {
  user: User | null; // The logged-in user details (or null if logged out)
  isAuthenticated: boolean; // Helper true/false flag if user is logged in
  isLoading: boolean; // Helper true/false flag if we are still checking local storage
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, role?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string) => Promise<void>;
  generateAvatar: () => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
}

// 4. Create the Context (the "radio station broadcast channel"). It is empty (undefined) by default.
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// 5. AuthProvider is the wrapper component that provides all authentication state and methods to child components.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter(); // Allows us to programmatically redirect users to different pages (e.g. to Dashboard on login)

  // 6. useEffect runs once when the app starts up to check if the user was already logged in previously.
  useEffect(() => {
    // We check the browser's "sticky notes" (localStorage) for saved credentials.
    const storedUser = localStorage.getItem("user");
    const accessToken = localStorage.getItem("accessToken");

    if (storedUser && accessToken) {
      try {
        // Parse the stored JSON string back into a JavaScript user object.
        setUser(JSON.parse(storedUser) as User);
      } catch {
        // If the saved data is corrupted, wipe it clean to start fresh.
        localStorage.removeItem("user");
        localStorage.removeItem("accessToken");
      }
    }
    // We are done checking! Remove the loading screen spinner.
    setIsLoading(false);
  }, []);

  // Shape of the response from register/login API.
  interface AuthResponse {
    user: User;
    accessToken: string;
  }

  // 7. login sends email/password to backend, gets back JWT token, saves it, and redirects to homepage.
  const login = async (email: string, password: string) => {
    const data = await apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    // Write tokens and user profiles to the browser's local storage.
    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.setItem("accessToken", data.accessToken);
    setUser(data.user); // Update React state
    router.push("/"); // Redirect to home/dashboard
  };

  // 8. signup registers a new account, automatically logging them in.
  const signup = async (name: string, email: string, password: string, role?: string) => {
    const data = await apiRequest<AuthResponse>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, password, role }),
    });

    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.setItem("accessToken", data.accessToken);
    setUser(data.user);
    router.push("/");
  };

  // 9. logout informs the backend to revoke token, clears localStorage, resets state, and redirects to login screen.
  const logout = async () => {
    try {
      await apiRequest<{ message: string }>("/auth/logout", {
        method: "POST",
      });
    } catch (e) {
      console.error("Failed logout request to API", e);
    } finally {
      // Always clear localStorage and state even if the backend call fails so the user is not stuck.
      localStorage.removeItem("user");
      localStorage.removeItem("accessToken");
      setUser(null);
      router.push("/login");
    }
  };

  // 10. updateProfile updates the user's name.
  const updateProfile = async (name: string) => {
    const data = await apiRequest<User>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    localStorage.setItem("user", JSON.stringify(data));
    setUser(data);
  };

  // 11. generateAvatar triggers AI to generate an avatar.
  const generateAvatar = async () => {
    const data = await apiRequest<{ avatarUrl: string }>("/auth/profile/avatar/generate", {
      method: "POST",
    });
    if (user) {
      const updatedUser = { ...user, avatarUrl: data.avatarUrl };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
  };

  // 12. uploadAvatar uploads a local image file.
  const uploadAvatar = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file); // Use FormData for multipart/form-data upload.

    const data = await apiRequest<{ avatarUrl: string }>("/auth/profile/avatar/upload", {
      method: "POST",
      body: formData,
    });

    if (user) {
      const updatedUser = { ...user, avatarUrl: data.avatarUrl };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
  };

  // 13. Expose all values to children wrapped inside our provider.
  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        signup,
        logout,
        updateProfile,
        generateAvatar,
        uploadAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// 14. useAuth is our custom Hook to fetch auth status easily in any child component.
export function useAuth() {
  const context = useContext(AuthContext);
  // Guard check: if a developer tries to call useAuth() outside the <AuthProvider> tree, raise a friendly error.
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
