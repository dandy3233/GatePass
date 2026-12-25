import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Ticket,
  User as UserIcon,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { parseApiError } from "../api/client";
import { createOrderReservation, payOrder } from "../api/orders";
import { getRoleHomeRoute, useAuth } from "../hooks/useAuth";
import type { Order, PublicEvent } from "../types/api";
import { formatETB } from "../utils/format";
import { ErrorAlert } from "./Feedback";

interface TicketCheckoutModalProps {
  open: boolean;
  event: PublicEvent;
  quantity: number;
  initialOrder: Order | null;
  onClose: () => void;
  onOrderUpdated: () => void;
}

const signInSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const registerSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters."),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

type SignInFormValues = z.infer<typeof signInSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;
type SimulatedMethod = "Telebirr" | "CBE Birr" | "M-Pesa" | "Awash Bank";

const PAYMENT_METHODS: Array<{
  id: SimulatedMethod;
  label: string;
  accent: string;
  icon: typeof Smartphone;
}> = [
  { id: "Telebirr", label: "Telebirr", accent: "text-sky-600", icon: Smartphone },
  { id: "CBE Birr", label: "CBE Birr", accent: "text-amber-700", icon: Building2 },
  { id: "M-Pesa", label: "M-Pesa", accent: "text-emerald-600", icon: Wallet },
  { id: "Awash Bank", label: "Awash Bank", accent: "text-indigo-700", icon: Building2 },
];

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function TicketCheckoutModal({
  open,
  event,
  quantity,
  initialOrder,
  onClose,
  onOrderUpdated,
}: TicketCheckoutModalProps) {
  const { user, login, register: registerAttendee } = useAuth();
  const queryClient = useQueryClient();

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [order, setOrder] = useState<Order | null>(initialOrder);
  const [modalError, setModalError] = useState<string | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<SimulatedMethod>("Telebirr");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const clockOffsetRef = useRef<number>(0);

  const isFreeEvent = Number(event.ticket_price) === 0;
  const totalAmount = Number(event.ticket_price) * quantity;

  const loginForm = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", password: "" },
  });

  useEffect(() => {
    setOrder(initialOrder);
    setModalError(null);
    idempotencyKeyRef.current = crypto.randomUUID();
  }, [initialOrder, open, event.id, quantity]);

  useEffect(() => {
    if (!order) {
      setRemainingSeconds(null);
      return;
    }

    const serverMs = new Date(order.server_time).getTime();
    if (!Number.isNaN(serverMs)) {
      clockOffsetRef.current = serverMs - Date.now();
    }

    const tick = () => {
      const expiresMs = new Date(order.expires_at).getTime();
      const approxNow = Date.now() + clockOffsetRef.current;
      setRemainingSeconds(Math.max(0, Math.floor((expiresMs - approxNow) / 1000)));
    };

    tick();
    if (order.effective_status !== "PENDING") return;

    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [order]);

  const reserveMutation = useMutation({
    mutationFn: () =>
      createOrderReservation({
        event_id: event.id,
        quantity,
        idempotency_key: idempotencyKeyRef.current,
      }),
    onSuccess: (createdOrder) => {
      setModalError(null);
      setOrder(createdOrder);
      idempotencyKeyRef.current = crypto.randomUUID();
      onOrderUpdated();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Unable to reserve tickets.");
      if (parsed.code === "IDEMPOTENCY_CONFLICT") {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      setModalError(parsed.message);
      onOrderUpdated();
    },
  });

  const payMutation = useMutation({
    mutationFn: (outcome: "SUCCEED" | "FAIL") => payOrder(order!.id, outcome),
    onSuccess: (res) => {
      setModalError(null);
      setOrder(res.order);
      queryClient.invalidateQueries({ queryKey: ["attendee", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["attendee", "tickets"] });
      onOrderUpdated();
    },
    onError: (err) => {
      setModalError(parseApiError(err, "Payment request could not be completed.").message);
      onOrderUpdated();
    },
  });

  const isBusy =
    loginForm.formState.isSubmitting ||
    registerForm.formState.isSubmitting ||
    reserveMutation.isPending ||
    payMutation.isPending;

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, isBusy, onClose]);

  if (!open) return null;

  const isExpired =
    order?.effective_status === "EXPIRED" ||
    (order?.effective_status === "PENDING" && remainingSeconds === 0);

  const handleLoginAndReserve = async (values: SignInFormValues) => {
    setModalError(null);
    try {
      const authenticated = await login(values);
      if (authenticated.role !== "ATTENDEE") {
        setModalError(
          `Signed in as ${authenticated.role.replace("_", " ")}. Only Attendee accounts can reserve tickets.`
        );
        return;
      }
      await reserveMutation.mutateAsync();
    } catch (err) {
      setModalError(parseApiError(err, "Invalid email or password.").message);
    }
  };

  const handleRegisterAndReserve = async (values: RegisterFormValues) => {
    setModalError(null);
    try {
      await registerAttendee(values);
      await reserveMutation.mutateAsync();
    } catch (err) {
      setModalError(
        parseApiError(err, "Unable to create attendee account.").message
      );
    }
  };

  const handleRetryReserve = () => {
    setModalError(null);
    idempotencyKeyRef.current = crypto.randomUUID();
    reserveMutation.mutate();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="relative my-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={isBusy}
          aria-label="Close popup"
          className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-40"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center">
          {isFreeEvent && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Free Admission Pass
            </span>
          )}
          <h2
            id="checkout-modal-title"
            className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900"
          >
            {isFreeEvent ? "Claim Free Pass" : "Checkout"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {isFreeEvent
              ? "Get your instant digital QR pass without payment"
              : "Complete your reservation and simulated payment securely"}
          </p>
        </div>

        {/* Event Summary Card */}
        <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
            <span className="truncate font-medium text-slate-700">{event.title}</span>
            <span className="shrink-0 font-semibold text-slate-500">
              {quantity} &times; {isFreeEvent ? "Free Admission" : "General Admission"}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="text-sm font-semibold text-slate-700">Total Due</span>
            <span className="text-lg font-extrabold tracking-tight text-indigo-800 tabular-nums">
              {isFreeEvent ? "FREE PASS" : formatETB(order ? order.total_amount : totalAmount)}
            </span>
          </div>
        </div>

        {modalError && (
          <div className="mt-4">
            <ErrorAlert message={modalError} />
          </div>
        )}

        {/* STEP 1: Unauthenticated Sign In / Quick Register */}
        {!user && !order && (
          <div className="mt-5">
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setAuthTab("login");
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  authTab === "login"
                    ? "bg-white text-indigo-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setAuthTab("register");
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  authTab === "register"
                    ? "bg-white text-indigo-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Attendee
              </button>
            </div>

            {authTab === "login" ? (
              <form
                onSubmit={loginForm.handleSubmit(handleLoginAndReserve)}
                className="mt-4 space-y-3.5"
                noValidate
              >
                <div>
                  <label
                    htmlFor="modal-login-email"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Email <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="modal-login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="attendee@example.com"
                      {...loginForm.register("email")}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>
                  {loginForm.formState.errors.email && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="modal-login-password"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Password <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="modal-login-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      {...loginForm.register("password")}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isBusy}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
                  >
                    {isBusy ? "Reserving..." : "Sign In & Reserve"}
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={registerForm.handleSubmit(handleRegisterAndReserve)}
                className="mt-4 space-y-3.5"
                noValidate
              >
                <div>
                  <label
                    htmlFor="modal-reg-name"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1">
                    <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="modal-reg-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Enter attendee full name"
                      {...registerForm.register("full_name")}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>
                  {registerForm.formState.errors.full_name && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {registerForm.formState.errors.full_name.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="modal-reg-email"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Email <span className="text-slate-400 normal-case">(For QR Ticket Delivery)</span>
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="modal-reg-email"
                      type="email"
                      autoComplete="email"
                      placeholder="Email address"
                      {...registerForm.register("email")}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>
                  {registerForm.formState.errors.email && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {registerForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="modal-reg-password"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Password <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="modal-reg-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      {...registerForm.register("password")}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>
                  {registerForm.formState.errors.password && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {registerForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isBusy}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
                  >
                    {isBusy ? "Creating..." : isFreeEvent ? "Continue to Claim" : "Continue to Pay"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Signed in as non-attendee (Organizer/Door Staff) */}
        {user && user.role !== "ATTENDEE" && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              You are signed in as <strong>{user.role.replace("_", " ")}</strong>. Only
              Attendee accounts can purchase tickets.
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Close
              </button>
              <Link
                to={getRoleHomeRoute(user.role)}
                onClick={onClose}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                Go to Workspace
              </Link>
            </div>
          </div>
        )}

        {/* Authenticated Attendee, reserving or retrying reservation */}
        {user && user.role === "ATTENDEE" && !order && (
          reserveMutation.isPending ? (
            <div className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-700 border-t-transparent" />
              Reserving your tickets...
            </div>
          ) : (
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRetryReserve}
                disabled={isBusy}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
              >
                Reserve Seats
              </button>
            </div>
          )
        )}

        {/* STEP 2: Reservation Active (PENDING) */}
        {order && order.effective_status === "PENDING" && !isExpired && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-900">
              <span className="flex items-center gap-2 text-xs font-semibold">
                <Clock className="h-4 w-4 text-amber-600" />
                5-minute hold expires in
              </span>
              <span className="font-mono text-sm font-extrabold tabular-nums">
                {remainingSeconds !== null ? formatCountdown(remainingSeconds) : "05:00"}
              </span>
            </div>

            {isFreeEvent ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-xs leading-relaxed text-emerald-900">
                <p className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Instant Digital Pass Issuance
                </p>
                <p className="mt-1 text-emerald-800">
                  No payment required. Your unique single-use digital QR pass will be
                  issued immediately to <strong>{user?.email}</strong>.
                </p>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Simulated Payment Method
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {PAYMENT_METHODS.map((method) => {
                    const Icon = method.icon;
                    const active = selectedMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setSelectedMethod(method.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-center transition ${
                          active
                            ? "border-indigo-700 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${method.accent}`} />
                        <span className="text-[11px] font-semibold text-slate-800">
                          {method.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => payMutation.mutate("SUCCEED")}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
              >
                {payMutation.isPending
                  ? "Processing..."
                  : isFreeEvent
                    ? "Claim Free Pass"
                    : `Pay ${formatETB(order.total_amount)}`}
              </button>
            </div>

            {!isFreeEvent && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => payMutation.mutate("FAIL")}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline disabled:opacity-50"
                >
                  Simulate Payment Failure ({selectedMethod} decline)
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP 3A: SUCCESS */}
        {order && order.effective_status === "SUCCESS" && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">
                  {isFreeEvent ? "Free Pass Issued!" : "Payment Confirmed!"}
                </p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  Your {order.tickets.length} unique QR-code ticket
                  {order.tickets.length === 1 ? " is" : "s are"} ready for entry.
                </p>
              </div>
            </div>

            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {order.tickets.map((tkt) => (
                <div
                  key={tkt.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {tkt.code}
                  </span>
                  <Link
                    to={`/tickets/${tkt.id}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    Open QR
                  </Link>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
              <Link
                to="/tickets"
                onClick={onClose}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-800"
              >
                My Tickets
              </Link>
            </div>
          </div>
        )}

        {/* STEP 3B: FAILED */}
        {order && order.effective_status === "FAILED" && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-bold">Payment Declined</p>
                <p className="mt-0.5 text-xs text-rose-800">
                  No tickets were issued and your reserved seats were released.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRetryReserve}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* STEP 3C: EXPIRED */}
        {order && isExpired && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-bold">5-Minute Hold Expired</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  The reservation window ended before payment completed. Reserve again to
                  claim available seats.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRetryReserve}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
              >
                Reserve Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
