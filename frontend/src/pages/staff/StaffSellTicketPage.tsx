import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Mail,
  Minus,
  Plus,
  QrCode,
  ScanLine,
  Ticket,
  User as UserIcon,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import {
  fetchAssignedStaffEvents,
  submitTicketCheckIn,
  submitWalkUpSale,
} from "../../api/staff";
import { ErrorAlert, SuccessBanner } from "../../components/Feedback";
import { PublicLayout } from "../../layouts/PublicLayout";
import type { WalkUpPaymentMethod, WalkUpSaleResponse } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

const PAYMENT_METHODS: Array<{ id: WalkUpPaymentMethod; label: string }> = [
  { id: "CASH", label: "Cash" },
  { id: "TELEBIRR", label: "Telebirr" },
  { id: "CBE_BIRR", label: "CBE Birr" },
  { id: "MPESA", label: "M-Pesa" },
  { id: "AWASH_BANK", label: "Awash Bank" },
];

export function StaffSellTicketPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const numericEventId = Number(eventId);
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<WalkUpPaymentMethod>("CASH");
  const [formError, setFormError] = useState<string | null>(null);
  const [saleResult, setSaleResult] = useState<WalkUpSaleResponse | null>(null);
  const [checkedInCodes, setCheckedInCodes] = useState<Record<string, boolean>>({});
  const [checkInMessage, setCheckInMessage] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: ["staff", "events"],
    queryFn: fetchAssignedStaffEvents,
  });

  const event = (eventsQuery.data ?? []).find((e) => e.id === numericEventId);
  const isFree = event ? Number(event.ticket_price) === 0 : false;
  const maxQty = event ? (isFree ? 1 : Math.min(10, Math.max(1, event.available_tickets))) : 1;
  const totalAmount = event ? Number(event.ticket_price) * (isFree ? 1 : quantity) : 0;

  const sellMutation = useMutation({
    mutationFn: () =>
      submitWalkUpSale(numericEventId, {
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim(),
        email: email.trim() || undefined,
        quantity: isFree ? 1 : quantity,
        payment_method: paymentMethod,
      }),
    onSuccess: (res) => {
      setFormError(null);
      setSaleResult(res);
      setCheckedInCodes({});
      setCheckInMessage(null);
      queryClient.invalidateQueries({ queryKey: ["staff", "events"] });
      queryClient.invalidateQueries({ queryKey: ["organizer"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
    },
    onError: (err) => {
      setFormError(parseApiError(err, "Unable to issue walk-up ticket.").message);
    },
  });

  const checkInMutation = useMutation({
    mutationFn: (code: string) =>
      submitTicketCheckIn({ event_id: numericEventId, code }),
    onSuccess: (res, code) => {
      if (res.admitted) {
        setCheckedInCodes((prev) => ({ ...prev, [code]: true }));
        setCheckInMessage(`Ticket ${code} admitted!`);
        queryClient.invalidateQueries({ queryKey: ["staff", "events"] });
      } else {
        setFormError(res.message);
      }
    },
    onError: (err) => {
      setFormError(parseApiError(err, "Unable to check in ticket.").message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError("Enter the guest's full name.");
      return;
    }
    if (!phoneNumber.trim()) {
      setFormError("Enter the guest's Ethiopian phone number.");
      return;
    }
    sellMutation.mutate();
  };

  const handleSellAnother = () => {
    setSaleResult(null);
    setFullName("");
    setPhoneNumber("");
    setEmail("");
    setQuantity(1);
    setFormError(null);
    setCheckInMessage(null);
    setCheckedInCodes({});
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/staff"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Assigned Events
          </Link>
          <Link
            to={`/staff/events/${numericEventId}/scan`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <QrCode className="h-4 w-4 text-indigo-700" />
            Open Scanner
          </Link>
        </div>

        <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <Ticket className="h-3.5 w-3.5" />
            Door Box Office Sale
          </span>

          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
            {event ? event.title : "Sell Walk-Up Ticket"}
          </h1>
          {event && (
            <p className="mt-1 text-sm text-slate-500">
              {formatEatDateTime(event.starts_at)} &middot; {event.venue} &middot;{" "}
              <span className="font-semibold text-slate-800 tabular-nums">
                {event.available_tickets} seat{event.available_tickets === 1 ? "" : "s"} left
              </span>
            </p>
          )}

          {formError && (
            <div className="mt-5">
              <ErrorAlert message={formError} />
            </div>
          )}

          {checkInMessage && (
            <div className="mt-5">
              <SuccessBanner message={checkInMessage} />
            </div>
          )}

          {!event && !eventsQuery.isLoading ? (
            <div className="mt-6">
              <ErrorAlert message="You are not assigned to this event, so walk-up sales are disabled." />
            </div>
          ) : saleResult ? (
            /* Issued Ticket Result Screen */
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  {saleResult.detail}
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  Issued to <strong>{saleResult.attendee.full_name}</strong> (
                  {saleResult.attendee.phone_number || saleResult.attendee.email})
                </p>
                {saleResult.email_delivery?.sent && (
                  <p className="mt-1 text-xs text-emerald-700">
                    {saleResult.email_delivery.is_console_backend
                      ? `QR & ticket number prepared for ${saleResult.email_delivery.recipient} (dev console mail; set EMAIL_HOST_PASSWORD in .env for inbox delivery).`
                      : `QR code & ticket number sent to ${saleResult.email_delivery.recipient}.`}
                  </p>
                )}
              </div>

              <div className="space-y-4">
                {saleResult.order.tickets.map((tkt) => {
                  const alreadyAdmitted = Boolean(checkedInCodes[tkt.code]);
                  return (
                    <div
                      key={tkt.id}
                      className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 text-center sm:flex-row sm:text-left"
                    >
                      <div className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                        <QRCodeSVG value={tkt.code} size={132} />
                      </div>
                      <div className="flex-1">
                        <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                          Ticket Number
                        </p>
                        <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                          {tkt.code}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Order #{saleResult.order.id} &middot;{" "}
                          {formatETB(saleResult.order.total_amount)}
                        </p>
                        <div className="mt-3">
                          {alreadyAdmitted ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white">
                              <CheckCircle2 className="h-4 w-4" />
                              Admitted at Door
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={checkInMutation.isPending}
                              onClick={() => checkInMutation.mutate(tkt.code)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-60"
                            >
                              <ScanLine className="h-4 w-4" />
                              Check In Now
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSellAnother}
                  className="flex-1 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-800"
                >
                  Sell Next Ticket
                </button>
                <Link
                  to={`/staff/events/${numericEventId}/scan`}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Scanner
                </Link>
              </div>
            </div>
          ) : (
            /* Sale Form */
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="walkup-name"
                  className="block text-xs font-bold tracking-wider text-slate-600 uppercase"
                >
                  Guest Full Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative mt-1.5">
                  <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="walkup-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter attendee full name"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="walkup-phone"
                    className="block text-xs font-bold tracking-wider text-slate-600 uppercase"
                  >
                    Phone Number <span className="text-rose-600">*</span>
                  </label>
                  {isFree && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                      Limit: 1 Ticket Per Phone
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-indigo-600">
                  <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-600">
                    +251
                  </span>
                  <input
                    id="walkup-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="9XX XXX XXX"
                    className="w-full px-3.5 py-2.5 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="walkup-email"
                  className="block text-xs font-bold tracking-wider text-slate-600 uppercase"
                >
                  Email{" "}
                  <span className="font-normal text-slate-400 normal-case">
                    (For QR &amp; Number Delivery — recommended)
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="walkup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Quantity */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Quantity</p>
                  <p className="text-xs text-slate-500">
                    {isFree ? "1 free pass per phone number" : `Max ${maxQty} per sale`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isFree || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center text-base font-bold text-slate-900 tabular-nums">
                    {isFree ? 1 : quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isFree || quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Payment Method */}
              {!isFree && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-600 uppercase">
                    <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                    Payment Received Via
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                          paymentMethod === pm.id
                            ? "border-indigo-700 bg-indigo-700 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-5 py-4 text-white">
                <span className="text-xs font-semibold text-slate-300 uppercase">
                  Total Due
                </span>
                <span className="text-xl font-extrabold tabular-nums">
                  {isFree ? "FREE PASS" : formatETB(totalAmount)}
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  sellMutation.isPending ||
                  !event ||
                  event.available_tickets <= 0
                }
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-700 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-800 disabled:opacity-50"
              >
                <Ticket className="h-4 w-4" />
                {sellMutation.isPending
                  ? "Issuing Ticket..."
                  : event && event.available_tickets <= 0
                    ? "Event Sold Out"
                    : isFree
                      ? "Issue Free Pass & Send QR"
                      : "Issue Ticket & Send QR"}
              </button>
            </form>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
