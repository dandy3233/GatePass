import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  MapPin,
  Save,
  Send,
  Sparkles,
  Ticket,
  Trash2,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { parseApiError } from "../../api/client";
import { fetchPublicCategories } from "../../api/events";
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
  formatETB,
  formatEatDateTime,
  toEatInputDateTime,
} from "../../utils/format";

const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function buildEventSchema(isEditing: boolean) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(3, "Title must be at least 3 characters.")
        .max(200, "Title cannot exceed 200 characters."),
      description: z
        .string()
        .trim()
        .min(10, "Description must be at least 10 characters."),
      category: z.string().trim().min(1, "Select a category."),
      venue: z.string().trim().min(2, "Venue is required.").max(200),
      venueMapUrl: z
        .string()
        .trim()
        .max(500, "Map link is too long.")
        .refine(
          (val) =>
            !val || val.startsWith("https://") || val.startsWith("http://"),
          { message: "Enter a valid URL starting with https:// (e.g. Google Maps link)." }
        ),
      city: z.string().trim().min(2, "City is required.").max(100),
      startsAt: z.string().min(1, "Start date and time are required."),
      endsAt: z.string().min(1, "End date and time are required."),
      ticketPrice: z
        .string()
        .refine((val) => val.trim() !== "" && !Number.isNaN(Number(val)) && Number(val) >= 0, {
          message: "Ticket price must be 0 or greater.",
        }),
      quantity: z
        .number({ error: "Enter a whole number capacity." })
        .int("Capacity must be a whole number.")
        .min(1, "Capacity must be at least 1."),
      isFeatured: z.boolean(),
    })
    .superRefine((data, ctx) => {
      if (!isEditing && data.startsAt) {
        const startMs = new Date(eatInputToIso(data.startsAt)).getTime();
        if (!Number.isNaN(startMs) && startMs <= Date.now()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Start time must be in the future.",
            path: ["startsAt"],
          });
        }
      }
      if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "End time must be after start time.",
          path: ["endsAt"],
        });
      }
    });
}

type EventFormValues = z.infer<ReturnType<typeof buildEventSchema>>;

export function OrganizerEventFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"DRAFT" | "PUBLISHED" | "SAVE" | null>(
    null
  );

  const schema = useMemo(() => buildEventSchema(isEditing), [isEditing]);

  const categoriesQuery = useQuery({
    queryKey: ["public-categories"],
    queryFn: fetchPublicCategories,
  });

  const categoryOptions = useMemo(() => {
    if (categoriesQuery.data && categoriesQuery.data.length > 0) {
      return categoriesQuery.data.map((cat) => ({ value: cat.slug, label: cat.name }));
    }
    return CATEGORY_OPTIONS;
  }, [categoriesQuery.data]);

  const detailQuery = useQuery({
    queryKey: ["organizer", "event", id],
    queryFn: () => fetchOrganizerEventDetail(id!),
    enabled: isEditing,
  });

  const savedDefaults = useMemo(() => {
    try {
      const raw = localStorage.getItem("gatepass_organizer_defaults");
      if (!raw) return null;
      return JSON.parse(raw) as {
        defaultCity?: string;
        defaultCategory?: EventCategory;
        defaultCapacity?: number;
      };
    } catch {
      return null;
    }
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      title: "",
      description: "",
      category: savedDefaults?.defaultCategory || "TECH",
      venue: "",
      venueMapUrl: "",
      city: savedDefaults?.defaultCity || "Addis Ababa",
      startsAt: "",
      endsAt: "",
      ticketPrice: "500.00",
      quantity:
        typeof savedDefaults?.defaultCapacity === "number" &&
        savedDefaults.defaultCapacity >= 1
          ? savedDefaults.defaultCapacity
          : 100,
      isFeatured: false,
    },
  });

  const watched = useWatch({ control });
  const isFreeMode = Number(watched.ticketPrice ?? 0) === 0;
  const titleLength = (watched.title ?? "").length;
  const descLength = (watched.description ?? "").length;

  useEffect(() => {
    const evt = detailQuery.data;
    if (!evt) return;
    reset({
      title: evt.title,
      description: evt.description,
      category: evt.category,
      venue: evt.venue,
      venueMapUrl: evt.venue_map_url ?? "",
      city: evt.city,
      startsAt: toEatInputDateTime(evt.starts_at),
      endsAt: toEatInputDateTime(evt.ends_at),
      ticketPrice: evt.ticket_price,
      quantity: evt.quantity,
      isFeatured: evt.is_featured,
    });
  }, [detailQuery.data, reset]);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const handleCoverChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCoverError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setCoverFile(null);
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setCoverError("Please upload a JPG, PNG, or WebP image.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setCoverError("Cover image must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    setCoverFile(file);
  };

  const clearSelectedCover = () => {
    setCoverFile(null);
    setCoverError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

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
        venue_map_url: values.venueMapUrl,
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
      setPendingAction(null);
      queryClient.invalidateQueries({ queryKey: ["organizer"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
      navigate(`/organizer/events/${saved.id}`);
    },
    onError: (err) => {
      setPendingAction(null);
      setSubmitError(parseApiError(err, "Unable to save event.").message);
    },
  });

  const submitWithStatus = (
    statusOverride?: EventStatus,
    actionKey: "DRAFT" | "PUBLISHED" | "SAVE" = "SAVE"
  ) =>
    handleSubmit((values) => {
      if (coverError) return;
      setSubmitError(null);
      setPendingAction(actionKey);
      saveMutation.mutate({ values, statusOverride });
    });

  const activePreviewImage = coverPreviewUrl ?? detailQuery.data?.cover_image ?? null;
  const categoryLabel =
    categoryOptions.find((opt) => opt.value === watched.category)?.label ??
    watched.category ??
    "Technology";
  const previewPriceNum = Number(watched.ticketPrice ?? 0);

  return (
    <OrganizerLayout>
      <Link
        to="/organizer"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {isEditing ? "Edit Event" : "Create New Event"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          All schedule times are interpreted in Addis Ababa time.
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
        <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Main Form */}
          <form
            onSubmit={submitWithStatus(undefined, "SAVE")}
            className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8 lg:col-span-8"
            noValidate
          >
            {submitError && (
              <div className="mb-6">
                <ErrorAlert message={submitError} />
              </div>
            )}

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Title */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="evt-title"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Event Title <span className="text-rose-600">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      titleLength > 190 ? "text-amber-700" : "text-slate-400"
                    }`}
                  >
                    {titleLength} / 200
                  </span>
                </div>
                <input
                  id="evt-title"
                  type="text"
                  maxLength={200}
                  placeholder="e.g., Addis Engineering & Cloud Summit 2026"
                  {...register("title")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                />
                {errors.title && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.title.message}
                  </p>
                )}
              </div>

              {/* Description */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="evt-desc"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Description <span className="text-rose-600">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      descLength > 0 && descLength < 10
                        ? "text-rose-600"
                        : "text-slate-400"
                    }`}
                  >
                    {descLength} chars (min 10)
                  </span>
                </div>
                <textarea
                  id="evt-desc"
                  rows={4}
                  placeholder="Describe speakers, agenda, highlights, and what attendees should expect..."
                  {...register("description")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                />
                {errors.description && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.description.message}
                  </p>
                )}
              </div>

              {/* Category */}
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
                  {categoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* City */}
              <div>
                <label
                  htmlFor="evt-city"
                  className="block text-sm font-semibold text-slate-700"
                >
                  City <span className="text-rose-600">*</span>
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

              {/* Venue */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="evt-venue"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Venue <span className="text-rose-600">*</span>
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

              {/* Venue Map Link */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="evt-map-url"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Google Maps Link{" "}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <a
                    href={
                      watched.venueMapUrl?.trim()?.startsWith("http")
                        ? watched.venueMapUrl.trim()
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${watched.venue?.trim() || "Addis Ababa"} ${watched.city?.trim() || "Ethiopia"}`
                          )}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Test Map Link
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <input
                  id="evt-map-url"
                  type="url"
                  placeholder="https://maps.google.com/?q=..."
                  {...register("venueMapUrl")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
                {errors.venueMapUrl ? (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.venueMapUrl.message}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Paste an exact Google Maps pin URL. If left blank, the event page automatically searches by venue and city.
                  </p>
                )}
              </div>

              {/* Starts At */}
              <div>
                <label
                  htmlFor="evt-start"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Starts At <span className="text-rose-600">*</span>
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

              {/* Ends At */}
              <div>
                <label
                  htmlFor="evt-end"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Ends At <span className="text-rose-600">*</span>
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

              {/* Paid / Free Pass Toggle */}
              <div className="sm:col-span-2">
                <span className="block text-sm font-semibold text-slate-700">
                  Admission Type
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 sm:w-72">
                  <button
                    type="button"
                    onClick={() => {
                      if (isFreeMode) {
                        setValue("ticketPrice", "500.00", { shouldValidate: true });
                      }
                    }}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      !isFreeMode
                        ? "bg-white text-indigo-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Paid Ticket
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setValue("ticketPrice", "0.00", { shouldValidate: true })
                    }
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      isFreeMode
                        ? "bg-white text-emerald-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Free Pass
                  </button>
                </div>
                {isFreeMode && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200/70">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    Free events automatically enforce <strong>1 ticket per phone number</strong>.
                  </p>
                )}
              </div>

              {/* Ticket Price */}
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
                  disabled={isFreeMode}
                  {...register("ticketPrice")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                />
                {errors.ticketPrice && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.ticketPrice.message}
                  </p>
                )}
              </div>

              {/* Capacity */}
              <div>
                <label
                  htmlFor="evt-qty"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Total Ticket Capacity <span className="text-rose-600">*</span>
                </label>
                <input
                  id="evt-qty"
                  type="number"
                  min="1"
                  step="1"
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

              {/* Cover Image Upload & Preview */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="evt-cover"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Cover Poster Image{" "}
                  <span className="font-normal text-slate-400">
                    (Optional &middot; 16:9 recommended &middot; max 5 MB)
                  </span>
                </label>
                <div className="mt-1.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 transition hover:border-indigo-400">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {activePreviewImage ? (
                      <div className="relative h-24 w-40 shrink-0 overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-200">
                        <img
                          src={activePreviewImage}
                          alt="Cover preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-24 w-40 shrink-0 flex-col items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200">
                        <ImagePlus className="h-6 w-6" />
                        <span className="mt-1 text-[10px] font-semibold">16:9 Poster</span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <input
                        ref={fileInputRef}
                        id="evt-cover"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCoverChange}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-indigo-700 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-800"
                      />
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        {coverFile
                          ? `${coverFile.name} (${(coverFile.size / 1024 / 1024).toFixed(2)} MB)`
                          : "Accepted formats: JPG, PNG, WebP."}
                      </p>
                      {coverFile && (
                        <button
                          type="button"
                          onClick={clearSelectedCover}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove selected image
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {coverError && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">{coverError}</p>
                )}
              </div>

              {/* Featured Toggle */}
              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
                  <input
                    type="checkbox"
                    {...register("isFeatured")}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                  />
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Feature this event on the GatePass landing page hero
                  </span>
                </label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
              <Link
                to="/organizer"
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </Link>

              {isEditing ? (
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={submitWithStatus(undefined, "SAVE")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {pendingAction === "SAVE" ? "Saving Changes..." : "Save Changes"}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saveMutation.isPending}
                    onClick={submitWithStatus("DRAFT", "DRAFT")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {pendingAction === "DRAFT" ? "Saving Draft..." : "Save as Draft"}
                  </button>
                  <button
                    type="button"
                    disabled={saveMutation.isPending}
                    onClick={submitWithStatus("PUBLISHED", "PUBLISHED")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-800 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {pendingAction === "PUBLISHED"
                      ? "Publishing..."
                      : "Create & Publish"}
                  </button>
                </>
              )}
            </div>
          </form>

          {/* Live Storefront Preview Card */}
          <aside className="animate-fade-up lg:sticky lg:top-6 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Live Storefront Preview
                </p>
                {watched.isFeatured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
                    <Sparkles className="h-3 w-3" />
                    Featured
                  </span>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                  {activePreviewImage ? (
                    <img
                      src={activePreviewImage}
                      alt="Event card preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-indigo-900 to-slate-900 text-indigo-200/70">
                      <ImagePlus className="h-8 w-8" />
                      <span className="mt-1.5 text-xs font-medium">
                        Upload a 16:9 poster
                      </span>
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-slate-800 shadow-xs backdrop-blur-xs">
                    {categoryLabel}
                  </span>
                </div>

                <div className="p-4">
                  <h3 className="line-clamp-2 text-base font-extrabold tracking-tight text-slate-900">
                    {watched.title?.trim() || "Your Event Title"}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                    {watched.description?.trim() ||
                      "Your event description preview will appear here."}
                  </p>

                  <div className="mt-3.5 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span className="truncate">
                        {watched.startsAt
                          ? formatEatDateTime(eatInputToIso(watched.startsAt))
                          : "Choose start date & time"}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span className="truncate">
                        {watched.venue?.trim() || "Venue"} &middot;{" "}
                        {watched.city?.trim() || "Addis Ababa"}
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-sm font-extrabold text-indigo-700 tabular-nums">
                      {previewPriceNum === 0
                        ? "Free Pass"
                        : formatETB(Number.isNaN(previewPriceNum) ? 0 : previewPriceNum)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                      <Ticket className="h-3.5 w-3.5" />
                      {Number.isFinite(watched.quantity) && (watched.quantity ?? 0) > 0
                        ? `${watched.quantity} seats`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </OrganizerLayout>
  );
}
