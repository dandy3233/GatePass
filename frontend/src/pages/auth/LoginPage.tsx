import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Lock, Phone, Ticket } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { parseApiError } from "../../api/client";
import { ErrorAlert } from "../../components/Feedback";
import { getRoleHomeRoute, useAuth } from "../../hooks/useAuth";
import { PublicLayout } from "../../layouts/PublicLayout";

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(4, "Enter your email address or Ethiopian phone number."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function isSafeInternalPath(path: string | null): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//"));
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);

  const nextParam = searchParams.get("next");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  if (user) {
    const dest = isSafeInternalPath(nextParam)
      ? nextParam
      : getRoleHomeRoute(user.role);
    return <Navigate to={dest} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const authenticated = await login({
        identifier: values.identifier,
        password: values.password,
      });
      const dest = isSafeInternalPath(nextParam)
        ? nextParam
        : getRoleHomeRoute(authenticated.role);
      navigate(dest, { replace: true });
    } catch (err) {
      setServerError(parseApiError(err, "Invalid email/phone or password.").message);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm sm:p-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-700 text-white">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Sign in to GatePass</h1>
              <p className="text-xs text-slate-500">
                Sign in with your phone number or email address
              </p>
            </div>
          </div>

          {serverError && (
            <div className="mt-5">
              <ErrorAlert message={serverError} />
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-sm font-semibold text-slate-700"
              >
                Phone Number or Email
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="0911000201 or you@example.com"
                  {...register("identifier")}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                />
              </div>
              {errors.identifier && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.identifier.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register("password")}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-60"
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            New to GatePass?{" "}
            <Link
              to={
                nextParam
                  ? `/register?next=${encodeURIComponent(nextParam)}`
                  : "/register"
              }
              className="font-semibold text-indigo-700 hover:text-indigo-800"
            >
              Create an attendee account
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
