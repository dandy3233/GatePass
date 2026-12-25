import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Ticket,
  X,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { parseApiError } from "../api/client";
import { createOrderReservation, payOrder } from "../api/orders";
import { getRoleHomeRoute, useAuth } from "../hooks/useAuth";
import type { EmailDeliveryStatus, Order, PublicEvent } from "../types/api";
import { formatETB } from "../utils/format";
import {
  AwashBankLogo,
  CbeBirrLogo,
  MPesaLogo,
  TelebirrLogo,
} from "./BankLogos";
import { ErrorAlert } from "./Feedback";

interface TicketCheckoutModalProps {
  open: boolean;
  event: PublicEvent;
  quantity: number;
  initialOrder: Order | null;
  onClose: () => void;
  onOrderUpdated: () => void;
}

type SimulatedBank = "Telebirr" | "CBE Birr" | "M-Pesa" | "Awash Bank";

const BANK_OPTIONS: Array<{
  id: SimulatedBank;
  label: string;
  Logo: () => React.JSX.Element;
}> = [
  { id: "Telebirr", label: "Telebirr", Logo: TelebirrLogo },
  { id: "CBE Birr", label: "CBE Birr", Logo: CbeBirrLogo },
  { id: "M-Pesa", label: "M-Pesa", Logo: MPesaLogo },
  { id: "Awash Bank", label: "Awash Bank", Logo: AwashBankLogo },
];

function stripCountryPrefix(phone: string | null | undefined): string {
  if (!phone) return "";
  if (phone.startsWith("+251")) return phone.slice(4);
  if (phone.startsWith("251")) return phone.slice(3);
  if (phone.startsWith("0")) return phone.slice(1);
  return phone;
}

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
  const { user, login, phoneCheckoutSignIn, savePassword } = useAuth();
  const queryClient = useQueryClient();

  const [order, setOrder] = useState<Order | null>(initialOrder);
  const [selectedBank, setSelectedBank] = useState<SimulatedBank>("Telebirr");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [isExistingLoginMode, setIsExistingLoginMode] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState("");

  const [newAccountPassword, setNewAccountPassword] = useState("");
  const [passwordSavedMessage, setPasswordSavedMessage] = useState<string | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<EmailDeliveryStatus | null>(null);

  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmittingFlow, setIsSubmittingFlow] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const clockOffsetRef = useRef<number>(0);

  const isFreeEvent = Number(event.ticket_price) === 0;
  const totalAmount = Number(event.ticket_price) * quantity;

  useEffect(() => {
    setOrder(initialOrder);
    setModalError(null);
    setShowPasswordPrompt(false);
    setIsExistingLoginMode(false);
    setPasswordInput("");
    setNewAccountPassword("");
    setPasswordSavedMessage(null);
    setEmailDelivery(null);
    idempotencyKeyRef.current = crypto.randomUUID();
  }, [initialOrder, open, event.id, quantity]);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.full_name || "");
      setEmail((prev) =>
        prev || (user.email.endsWith("@attendee.gatepass.et") ? "" : user.email)
      );
      setPhoneInput((prev) => prev || stripCountryPrefix(user.phone_number));
    }
  }, [user, open]);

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

  const payMutation = useMutation({
    mutationFn: ({
      orderId,
      outcome,
      deliveryEmail,
    }: {
      orderId: number;
      outcome: "SUCCEED" | "FAIL";
      deliveryEmail?: string;
    }) => payOrder(orderId, outcome, deliveryEmail),
    onSuccess: (res) => {
      setModalError(null);
      setOrder(res.order);
      setEmailDelivery(res.email_delivery ?? null);
      queryClient.invalidateQueries({ queryKey: ["attendee", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["attendee", "tickets"] });
      onOrderUpdated();
    },
    onError: (err) => {
      setModalError(parseApiError(err, "Payment request could not be completed.").message);
      onOrderUpdated();
    },
  });

  const isBusy = isSubmittingFlow || payMutation.isPending;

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

  const handleCheckoutSubmit = async (outcome: "SUCCEED" | "FAIL") => {
    setModalError(null);
    const trimmedDeliveryEmail = email.trim();

    if (order && order.effective_status === "PENDING" && !isExpired) {
      await payMutation.mutateAsync({
        orderId: order.id,
        outcome,
        deliveryEmail: trimmedDeliveryEmail || undefined,
      });
      return;
    }

    setIsSubmittingFlow(true);
    try {
      let activeUser = user;

      if (!activeUser) {
        if (isExistingLoginMode) {
          if (!loginIdentifier.trim() || !passwordInput) {
            setModalError("Enter your phone number (or email) and password.");
            return;
          }
          activeUser = await login({
            identifier: loginIdentifier.trim(),
            password: passwordInput,
          });
        } else {
          if (fullName.trim().length < 2) {
            setModalError("Please enter attendee full name.");
            return;
          }
          if (!phoneInput.trim()) {
            setModalError("Please enter your Ethiopian mobile number (+251 9...).");
            return;
          }
          activeUser = await phoneCheckoutSignIn({
            full_name: fullName.trim(),
            email: email.trim() || undefined,
            phone_number: phoneInput.trim(),
            password: showPasswordPrompt && passwordInput ? passwordInput : undefined,
          });
        }

        if (activeUser.role !== "ATTENDEE") {
          setModalError(
            `Signed in as ${activeUser.role.replace("_", " ")}. Only Attendee accounts can purchase tickets.`
          );
          return;
        }
      }

      if (isFreeEvent && !phoneInput.trim() && !activeUser.phone_number) {
        setModalError(
          "Please enter your Ethiopian mobile number (+251 9...) to claim a free pass (limit: 1 ticket per phone)."
        );
        return;
      }

      const reservedOrder = await createOrderReservation({
        event_id: event.id,
        quantity: isFreeEvent ? 1 : quantity,
        idempotency_key: idempotencyKeyRef.current,
        phone_number: phoneInput.trim() || undefined,
      });
      idempotencyKeyRef.current = crypto.randomUUID();
      setOrder(reservedOrder);
      onOrderUpdated();

      const paid = await payMutation.mutateAsync({
        orderId: reservedOrder.id,
        outcome,
        deliveryEmail: trimmedDeliveryEmail || undefined,
      });
      setOrder(paid.order);
      setEmailDelivery(paid.email_delivery ?? null);
    } catch (err) {
      const parsed = parseApiError(err, "Unable to complete checkout.");
      if (parsed.code === "IDEMPOTENCY_CONFLICT") {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      if (parsed.code === "PASSWORD_REQUIRED") {
        setShowPasswordPrompt(true);
      }
      setModalError(parsed.message);
      onOrderUpdated();
    } finally {
      setIsSubmittingFlow(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleCheckoutSubmit("SUCCEED");
  };

  const handleRetryAfterFailOrExpire = async () => {
    setModalError(null);
    setIsSubmittingFlow(true);
    try {
      idempotencyKeyRef.current = crypto.randomUUID();
      const reservedOrder = await createOrderReservation({
        event_id: event.id,
        quantity: isFreeEvent ? 1 : quantity,
        idempotency_key: idempotencyKeyRef.current,
        phone_number: phoneInput.trim() || undefined,
      });
      idempotencyKeyRef.current = crypto.randomUUID();
      setOrder(reservedOrder);
      onOrderUpdated();
    } catch (err) {
      setModalError(parseApiError(err, "Unable to reserve tickets.").message);
    } finally {
      setIsSubmittingFlow(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (newAccountPassword.length < 8) {
      setModalError("Password must be at least 8 characters.");
      return;
    }
    try {
      await savePassword(newAccountPassword);
      setPasswordSavedMessage("Password saved! You can now sign in anytime with your phone number.");
      setNewAccountPassword("");
    } catch (err) {
      setModalError(parseApiError(err, "Could not save password.").message);
    }
  };

  const showFormStage =
    !order || (order.effective_status === "PENDING" && !isExpired);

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
              : "Complete your purchase securely"}
          </p>
        </div>

        {/* Event & Total Summary Box */}
        <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
            <span className="truncate font-medium text-slate-700">{event.title}</span>
            <span className="shrink-0 font-semibold text-slate-500">
              {quantity} &times; {isFreeEvent ? "Free Admission" : "General Admission"}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="text-sm font-semibold text-slate-700">Total Due</span>
            <span className="text-xl font-extrabold tracking-tight text-indigo-800 tabular-nums">
              {isFreeEvent
                ? "FREE PASS"
                : formatETB(order ? order.total_amount : totalAmount)}
            </span>
          </div>
        </div>

        {modalError && (
          <div className="mt-4">
            <ErrorAlert message={modalError} />
          </div>
        )}

        {/* Non-Attendee Warning */}
        {user && user.role !== "ATTENDEE" && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              You are signed in as <strong>{user.role.replace("_", " ")}</strong>. Only
              Attendee accounts can claim or purchase tickets.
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

        {/* Active Form: Contact / Phone Login + Bank Cards / Free Pass */}
        {(!user || user.role === "ATTENDEE") && showFormStage && (
          <form onSubmit={handleFormSubmit} className="mt-5 space-y-3.5" noValidate>
            {order && order.effective_status === "PENDING" && !isExpired && (
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-amber-900">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Clock className="h-4 w-4 text-amber-600" />
                  5-minute reservation hold
                </span>
                <span className="font-mono text-sm font-extrabold tabular-nums">
                  {remainingSeconds !== null
                    ? formatCountdown(remainingSeconds)
                    : "05:00"}
                </span>
              </div>
            )}

            {!user && isExistingLoginMode ? (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">
                    Sign In with Phone or Email
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsExistingLoginMode(false);
                      setModalError(null);
                    }}
                    className="text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    Back to Attendee Form
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="modal-existing-id"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Phone Number or Email <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-existing-id"
                    type="text"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="0911000201 or attendee@gatepass.et"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-existing-pw"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Password <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-existing-pw"
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter your password"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="modal-full-name"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    readOnly={Boolean(user)}
                    placeholder="Enter attendee full name"
                    className={`mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none ${
                      user ? "bg-slate-50 text-slate-600" : "bg-white"
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-email"
                    className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Email{" "}
                    <span className="font-normal text-slate-400 normal-case">
                      (For QR &amp; Number Ticket Delivery)
                    </span>
                  </label>
                  <input
                    id="modal-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="modal-phone"
                      className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                    >
                      Phone <span className="text-rose-600">*</span>
                    </label>
                    {isFreeEvent && (
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                        Limit: 1 Ticket Per Phone
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20">
                    <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-600">
                      +251
                    </span>
                    <input
                      id="modal-phone"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      readOnly={Boolean(user && user.phone_number)}
                      placeholder="9..."
                      className={`w-full px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none ${
                        user && user.phone_number ? "bg-slate-50 text-slate-600" : "bg-white"
                      }`}
                    />
                  </div>
                </div>

                {!user && showPasswordPrompt && (
                  <div>
                    <label
                      htmlFor="modal-inline-password"
                      className="block text-[11px] font-bold tracking-wider text-slate-600 uppercase"
                    >
                      Password for Existing Account{" "}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="modal-inline-password"
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Enter your account password"
                        className="w-full rounded-xl border border-indigo-300 bg-indigo-50/40 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Free Event Mint Box OR Paid Bank Logos */}
            {isFreeEvent ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/85 p-4 text-xs leading-relaxed text-emerald-900">
                <p className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  Instant Digital Pass Issuance
                </p>
                <p className="mt-1 text-emerald-800">
                  No payment or banking details needed. Your official single-use digital
                  QR pass will be issued immediately to your GatePass account.
                </p>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-4 gap-2">
                  {BANK_OPTIONS.map(({ id, label, Logo }) => {
                    const active = selectedBank === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedBank(id)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border bg-white px-1.5 py-2.5 text-center transition ${
                          active
                            ? "border-sky-600 ring-2 ring-sky-500/25 shadow-xs"
                            : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <Logo />
                        <span className="text-[11px] font-semibold text-slate-800">
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-center text-[11px] text-slate-400">
                  Simulated local payment gateway ({selectedBank} selected)
                </p>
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
                type="submit"
                disabled={isBusy}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
              >
                {isBusy
                  ? "Processing..."
                  : isFreeEvent
                    ? "Claim Free Pass"
                    : `Pay ${formatETB(order ? order.total_amount : totalAmount)}`}
              </button>
            </div>

            {!isFreeEvent && (
              <div className="flex flex-col items-center gap-1.5 pt-1 text-center">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleCheckoutSubmit("FAIL")}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline disabled:opacity-50"
                >
                  Simulate Payment Failure ({selectedBank} decline)
                </button>
                {!user && !isExistingLoginMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsExistingLoginMode(true);
                      setModalError(null);
                    }}
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    Already have a password account? Sign in with phone/email
                  </button>
                )}
              </div>
            )}

            {isFreeEvent && !user && !isExistingLoginMode && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setIsExistingLoginMode(true);
                    setModalError(null);
                  }}
                  className="text-xs font-medium text-indigo-700 hover:underline"
                >
                  Already have a password account? Sign in with phone/email
                </button>
              </div>
            )}
          </form>
        )}

        {/* SUCCESS Screen */}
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
                {emailDelivery?.sent && emailDelivery.recipient && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-900">
                    {emailDelivery.is_console_backend
                      ? `QR code & ticket number prepared for ${emailDelivery.recipient} (dev console mail; add EMAIL_HOST_PASSWORD in .env for inbox delivery).`
                      : `QR code & ticket number sent to ${emailDelivery.recipient}.`}
                  </p>
                )}
                {emailDelivery && !emailDelivery.sent && emailDelivery.error && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-700">
                    Email delivery to {emailDelivery.recipient} failed ({emailDelivery.error}). Your QR pass is saved in My Tickets.
                  </p>
                )}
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

            {/* Optional Save Password for Phone Login Later */}
            {user && user.has_password === false && !passwordSavedMessage && (
              <form
                onSubmit={handleSavePassword}
                className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5"
              >
                <p className="text-xs font-semibold text-indigo-900">
                  Save a password to log in with {user.phone_number} later (optional)
                </p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="password"
                    value={newAccountPassword}
                    onChange={(e) => setNewAccountPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {passwordSavedMessage && (
              <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                {passwordSavedMessage}
              </p>
            )}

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

        {/* FAILED Screen */}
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
                onClick={handleRetryAfterFailOrExpire}
                className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* EXPIRED Screen */}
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
                onClick={handleRetryAfterFailOrExpire}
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
