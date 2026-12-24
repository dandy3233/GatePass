import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { parseApiError } from "../../api/client";
import {
  createOrganizerEvent,
  fetchOrganizerEventDetail,
  updateOrganizerEvent,
} from "../../api/organizer";
import { ErrorAlert } from "../../components/Feedback";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { EventCategory, EventStatus } from "../../types/api";
import {
  CATEGORY_OPTIONS,
  eatInputToIso,
  toEatInputDateTime,
} from "../../utils/format";

const eventFormSchema = z
  .object({
    title: z.string().min(3, "Title must be at least 3 characters.").max(200),
    description: z.string().min(10, "Description must be at least 10 characters."),
    category: z.enum(["TECH", "MUSIC", "BUSINESS", "WORKSHOP", "EDUCATION", "CULTURE"]),
    venue: z.string().min(2, "Venue is required.").max(200),
    city: z.string().min(2, "City is required.").max(100),
    startsAt: z.string().min(1, "Start date and time are required."),
    endsAt: z.string().min(1, "End date and time are required."),
    ticketPrice: z
      .string()
      .refine((val) => !Number.isNaN(Number(val)) && Number(val) >= 0, {
        message: "Ticket price must be 0 or greater.",
      }),
    quantity: z.number().int().min(1, "Capacity must be at least 1."),
    isFeatured: z.boolean(),
  })
  .refine((data) => data.endsAt > data.startsAt, {
    message: "End time must be after start time.",
    path: ["endsAt"],
  });

type EventFormValues = z.infer<typeof eventFormSchema>;

export function OrganizerEventFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["organizer", "event", id],
    queryFn: () => fetchOrganizerEventDetail(id!),
    enabled: isEditing,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      title: "",
      description: "",
      category: "TECH",
      venue: "",
      city: "Addis Ababa",
      startsAt: "",
      endsAt: "",
      ticketPrice: "500.00",
      quantity: 100,
      isFeatured: false,
    },
  });

  useEffect(() => {
    const evt = detailQuery.data;
    if (!evt) return;
    reset({
      title: evt.title,
      description: evt.description,
      category: evt.category,
      venue: evt.venue,
      city: evt.city,
      startsAt: toEatInputDateTime(evt.starts_at),
      endsAt: toEatInputDateTime(evt.ends_at),
      ticketPrice: evt.ticket_price,
      quantity: evt.quantity,
      isFeatured: evt.is_featured,
    });
  }, [detailQuery.data, reset]);

  const saveMutation = useMutation({
    mutationFn: async ({
      values,
      statusOverride,
    }: {
      values: EventFormValues;
      statusOverride?: EventStatus;
    }) => {
      const payload = {
        title: values.title,
        description: values.description,
        category: values.category as EventCategory,
        venue: values.venue,
        city: values.city,
        starts_at: eatInputToIso(values.startsAt),
        ends_at: eatInputToIso(values.endsAt),
        ticket_price: Number(values.ticketPrice).toFixed(2),
        quantity: values.quantity,
        is_featured: values.isFeatured,
        cover_image: coverFile,
        ...(statusOverride ? { status: statusOverride } : {}),
      };
      if (isEditing && id) {
        return updateOrganizerEvent(id, payload);
      }
      return createOrganizerEvent(payload);
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["organizer"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
      navigate(`/organizer/events/${saved.id}`);
    },
    onError: (err) => {
      setSubmitError(parseApiError(err, "Unable to save event.").message);
    },
  });

  const submitWithStatus = (statusOverride?: EventStatus) =>
    handleSubmit((values) => {
      setSubmitError(null);
      saveMutation.mutate({ values, statusOverride });
    });

  return (
    <OrganizerLayout>
      <Link
        to="/organizer"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {isEditing ? "Edit Event" : "Create New Event"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          All event schedule times are interpreted in Addis Ababa time (EAT, UTC+3).
        </p>
      </div>

      {isEditing && detailQuery.isLoading ? (
        <div className="mt-6 h-96 animate-pulse rounded-2xl bg-slate-200" />
      ) : isEditing && detailQuery.isError ? (
        <div className="mt-6">
          <ErrorAlert
            message={parseApiError(detailQuery.error, "Event not found.").message}
          />
        </div>
      ) : (
        <form
          onSubmit={submitWithStatus()}
          className="mt-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8"
          noValidate
        >
          {submitError && (
            <div className="mb-6">
              <ErrorAlert message={submitError} />
            </div>
          )}

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="evt-title"
                className="block text-sm font-semibold text-slate-700"
              >
                Event Title
              </label>
              <input
                id="evt-title"
                type="text"
                placeholder="e.g., Addis Engineering & Cloud Summit 2026"
                {...register("title")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
              {errors.title && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.title.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="evt-desc"
                className="block text-sm font-semibold text-slate-700"
              >
                Description
              </label>
              <textarea
                id="evt-desc"
                rows={4}
                placeholder="Describe speakers, agenda, and attendee expectations..."
                {...register("description")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
              {errors.description && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.description.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="evt-cat"
                className="block text-sm font-semibold text-slate-700"
              >
                Category
              </label>
              <select
                id="evt-cat"
                {...register("category")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="evt-city"
                className="block text-sm font-semibold text-slate-700"
              >
                City
              </label>
              <input
                id="evt-city"
                type="text"
                {...register("city")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              {errors.city && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.city.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="evt-venue"
                className="block text-sm font-semibold text-slate-700"
              >
                Venue
              </label>
              <input
                id="evt-venue"
                type="text"
                placeholder="e.g., Millennium Hall / Ethiopian Skylight Hotel"
                {...register("venue")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              {errors.venue && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.venue.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="evt-start"
                className="block text-sm font-semibold text-slate-700"
              >
                Starts At (EAT)
              </label>
              <input
                id="evt-start"
                type="datetime-local"
                {...register("startsAt")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              {errors.startsAt && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.startsAt.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="evt-end"
                className="block text-sm font-semibold text-slate-700"
              >
                Ends At (EAT)
              </label>
              <input
                id="evt-end"
                type="datetime-local"
                {...register("endsAt")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              {errors.endsAt && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.endsAt.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="evt-price"
                className="block text-sm font-semibold text-slate-700"
              >
                Ticket Price (ETB)
              </label>
              <input
                id="evt-price"
                type="number"
                step="0.01"
                min="0"
                {...register("ticketPrice")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
              />
              {errors.ticketPrice && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.ticketPrice.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="evt-qty"
                className="block text-sm font-semibold text-slate-700"
              >
                Total Ticket Capacity
              </label>
              <input
                id="evt-qty"
                type="number"
                min="1"
                {...register("quantity", { valueAsNumber: true })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
              />
              {errors.quantity && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.quantity.message}
                </p>
              )}
              {isEditing && detailQuery.data && (
                <p className="mt-1 text-xs text-slate-500">
                  Minimum allowed:{" "}
                  {detailQuery.data.tickets_sold + detailQuery.data.active_reserved}{" "}
                  (sold + active holds)
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="evt-cover"
                className="block text-sm font-semibold text-slate-700"
              >
                Cover Image (optional)
              </label>
              <input
                id="evt-cover"
                type="file"
                accept="image/*"
                onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-sm text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  {...register("isFeatured")}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                Feature this event on the GatePass landing page
              </label>
            </div>
          </div>

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
            <Link
              to="/organizer"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>

            {isEditing ? (
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={submitWithStatus()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={submitWithStatus("DRAFT")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={submitWithStatus("PUBLISHED")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  Create & Publish
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </OrganizerLayout>
  );
}
