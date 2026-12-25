import {
  createContext,
  useContext,
  useEffect,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  phoneCheckoutAuth,
  registerAttendee,
  setAccountPassword,
} from "../api/auth";
import { ensureCsrfCookie } from "../api/client";
import type { User, UserRole } from "../types/api";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (payload: {
    identifier?: string;
    email?: string;
    password: string;
  }) => Promise<User>;
  register: (payload: {
    email: string;
    phone_number?: string;
    full_name: string;
    password: string;
  }) => Promise<User>;
  phoneCheckoutSignIn: (payload: {
    full_name: string;
    email?: string;
    phone_number: string;
    password?: string;
  }) => Promise<User>;
  savePassword: (password: string) => Promise<User>;
  logout: () => Promise<void>;
  isLoggingOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getRoleHomeRoute(role: UserRole): string {
  switch (role) {
    case "ORGANIZER":
      return "/organizer";
    case "DOOR_STAFF":
      return "/staff";
    case "ATTENDEE":
    default:
      return "/tickets";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    ensureCsrfCookie().catch(() => {
      // CSRF endpoint retry happens automatically prior to login/register
    });
  }, []);

  const { data: user = null, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: (authenticatedUser) => {
      queryClient.setQueryData(["auth", "me"], authenticatedUser);
    },
  });

  const registerMutation = useMutation({
    mutationFn: registerAttendee,
    onSuccess: (registeredUser) => {
      queryClient.setQueryData(["auth", "me"], registeredUser);
    },
  });

  const phoneAuthMutation = useMutation({
    mutationFn: phoneCheckoutAuth,
    onSuccess: (authenticatedUser) => {
      queryClient.setQueryData(["auth", "me"], authenticatedUser);
    },
  });

  const savePasswordMutation = useMutation({
    mutationFn: setAccountPassword,
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(["auth", "me"], updatedUser);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
      queryClient.cancelQueries({
        predicate: (query) =>
          query.queryKey[0] !== "public-events" && query.queryKey[0] !== "auth",
      });
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] !== "public-events" && query.queryKey[0] !== "auth",
      });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
    },
  });

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login: loginMutation.mutateAsync,
        register: registerMutation.mutateAsync,
        phoneCheckoutSignIn: phoneAuthMutation.mutateAsync,
        savePassword: savePasswordMutation.mutateAsync,
        logout: logoutMutation.mutateAsync,
        isLoggingOut: logoutMutation.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
