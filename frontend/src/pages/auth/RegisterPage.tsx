import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User as UserIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { parseApiError } from "../../api/client";
import { ErrorAlert } from "../../components/Feedback";
import { getRoleHomeRoute, useAuth } from "../../hooks/useAuth";
import { PublicLayout } from "../../layouts/PublicLayout";

const registerSchema = z
  .object({
    first_name: z.string().trim().min(1, "First name is required."),
    last_name: z.string().trim().min(1, "Last name is required."),
    phone_number: z
      .string()
      .trim()
      .min(9, "Enter a valid Ethiopian mobile number (9XX XXX XXX)."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(8, "Min 8 characters."),
    confirmPassword: z.string().min(8, "Please confirm your password."),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "You must agree to the Terms of Service & Privacy Policy.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

function isSafeInternalPath(path: string | null): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//"));
}

function EthiopiaFlag() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="h-4 w-5.5 shrink-0 rounded-[2px] shadow-2xs ring-1 ring-black/10"
      aria-hidden="true"
    >
      <rect width="24" height="5.33" y="0" fill="#078930" />
      <rect width="24" height="5.34" y="5.33" fill="#FCDD09" />
      <rect width="24" height="5.33" y="10.67" fill="#DA121A" />
      <circle cx="12" cy="8" r="3.4" fill="#0F47AF" />
      <circle cx="12" cy="8" r="1.4" fill="none" stroke="#FCDD09" strokeWidth="0.65" />
    </svg>
  );
}

export function RegisterPage() {
  const { user, register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const nextParam = searchParams.get("next");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      phone_number: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  if (user) {
    const dest = isSafeInternalPath(nextParam)
      ? nextParam
      : getRoleHomeRoute(user.role);
    return <Navigate to={dest} replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const created = await registerAccount({
        full_name: `${values.first_name} ${values.last_name}`.trim(),
        email: values.email,
        phone_number: values.phone_number.trim(),
        password: values.password,
      });
      const dest = isSafeInternalPath(nextParam)
        ? nextParam
        : getRoleHomeRoute(created.role);
      navigate(dest, { replace: true });
    } catch (err) {
      setServerError(
        parseApiError(err, "Unable to create account. Check your details.").message
      );
    }
  };

  return (
    <PublicLayout>
      <div className="min-h-[calc(100vh-4.5rem)] bg-slate-50 px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto w-full max-w-[540px] rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-9">
          <div className="flex flex-col items-center text-center">
            <img
              src="/logo-mark.png"
              alt="GatePass"
              className="h-11 w-11 object-contain"
            />
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              Create Account
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Discover Addis Ababa events and get instant QR tickets
            </p>
          </div>

          {serverError && (
            <div className="mt-5">
              <ErrorAlert message={serverError} />
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4" noValidate>
            {/* First & Last Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-first-name"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Contact First Name
                </label>
                <div className="relative mt-1.5">
                  <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-first-name"
                    type="text"
                    autoComplete="given-name"
                    placeholder="e.g. Abebe"
                    {...register("first_name")}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
                {errors.first_name && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.first_name.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-last-name"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Contact Last Name
                </label>
                <div className="relative mt-1.5">
                  <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-last-name"
                    type="text"
                    autoComplete="family-name"
                    placeholder="e.g. Kebede"
                    {...register("last_name")}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
                {errors.last_name && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.last_name.message}
                  </p>
                )}
              </div>
            </div>

            {/* Mobile Phone Number */}
            <div>
              <label
                htmlFor="reg-phone"
                className="block text-[13px] font-semibold text-slate-700"
              >
                Mobile Phone Number <span className="text-rose-600">*</span>
              </label>
              <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/15">
                <span className="flex items-center gap-2 border-r border-slate-200 bg-slate-50/70 px-3.5 text-sm font-bold text-slate-800">
                  <EthiopiaFlag />
                  +251
                </span>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel-national"
                  placeholder="9XX XXX XXX"
                  {...register("phone_number")}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              {errors.phone_number && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.phone_number.message}
                </p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label
                htmlFor="reg-email"
                className="block text-[13px] font-semibold text-slate-700"
              >
                Email Address{" "}
                <span className="font-normal text-slate-400">(for QR ticket delivery)</span>
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="e.g. abebe@example.com"
                  {...register("email")}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.email.message}
                </p>
              )}
            </div>

            {/* Password & Confirm Password */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min 8 characters"
                    {...register("password")}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-2.5 right-3 rounded-md p-0.5 text-slate-400 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    {...register("confirmPassword")}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>

            {/* Terms checkbox */}
            <div>
              <label
                htmlFor="reg-terms"
                className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-600 select-none"
              >
                <input
                  id="reg-terms"
                  type="checkbox"
                  {...register("acceptTerms")}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                <span>
                  I agree to the{" "}
                  <span className="font-bold text-indigo-900">
                    Terms of Service &amp; Privacy Policy
                  </span>
                  .
                </span>
              </label>
              {errors.acceptTerms && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.acceptTerms.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-800 disabled:opacity-60"
            >
              {isSubmitting ? "Creating account..." : "Create Account"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-400">
              Already have an account?
            </span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <p className="mt-4 text-center text-sm">
            <Link
              to={nextParam ? `/login?next=${encodeURIComponent(nextParam)}` : "/login"}
              className="font-semibold text-indigo-700 hover:text-indigo-800"
            >
              Sign in with phone or email
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
