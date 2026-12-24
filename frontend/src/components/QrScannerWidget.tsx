import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, ImageUp, Lock, RefreshCw } from "lucide-react";

interface QrScannerWidgetProps {
  paused: boolean;
  onScanCode: (code: string) => void;
}

export function QrScannerWidget({ paused, onScanCode }: QrScannerWidgetProps) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const containerId = `gatepass-qr-${safeId}`;
  const fileContainerId = `gatepass-qr-file-${safeId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScanCode);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isScanningFile, setIsScanningFile] = useState(false);

  pausedRef.current = paused;
  onScanRef.current = onScanCode;

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) {
      setCameraActive(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when stream already stopped
    } finally {
      setCameraActive(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);

    if (
      typeof window !== "undefined" &&
      (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    ) {
      const httpsHint =
        window.location.protocol === "http:" &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1"
          ? ` Open https://${window.location.hostname} on your phone for live camera scanning, or use "Scan QR Photo" / manual code entry below.`
          : ' Browser camera access requires HTTPS or localhost. You can use "Scan QR Photo" or manual code entry.';
      setCameraError(`Live camera stream blocked on insecure origin.${httpsHint}`);
      return;
    }

    setIsStarting(true);
    await stopCamera();

    try {
      const html5Qr = new Html5Qrcode(containerId);
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          if (pausedRef.current) return;
          const normalized = decodedText.trim().toUpperCase();
          if (!normalized) return;

          const now = Date.now();
          if (
            normalized === lastDecodedRef.current.code &&
            now - lastDecodedRef.current.at < 3000
          ) {
            return;
          }
          lastDecodedRef.current = { code: normalized, at: now };
          onScanRef.current(normalized);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setCameraActive(true);
    } catch (err) {
      scannerRef.current = null;
      setCameraActive(false);
      const msg =
        err instanceof Error ? err.message : "Camera access unavailable.";
      setCameraError(
        `${msg} Ensure camera permissions are allowed over HTTPS (or localhost), or use "Scan QR Photo" / manual code entry.`
      );
    } finally {
      setIsStarting(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || pausedRef.current) return;

    setCameraError(null);
    setIsScanningFile(true);
    try {
      const fileScanner = new Html5Qrcode(fileContainerId);
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      const normalized = decodedText.trim().toUpperCase();
      if (normalized) {
        onScanRef.current(normalized);
      } else {
        setCameraError("Could not read a valid ticket code from that image.");
      }
    } catch {
      setCameraError(
        "No QR code detected in the selected photo. Try a clearer close-up or enter the code manually."
      );
    } finally {
      setIsScanningFile(false);
    }
  };

  useEffect(() => {
    return () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        instance
          .stop()
          .then(() => instance.clear())
          .catch(() => {});
      }
    };
  }, []);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Camera QR Scanner</h2>
          <p className="text-xs text-slate-500">
            Point your camera at the attendee&apos;s GatePass QR code, or snap a QR photo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isScanningFile || paused}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <ImageUp className="h-4 w-4 text-indigo-700" />
            {isScanningFile ? "Reading QR..." : "Scan QR Photo"}
          </button>

          {cameraActive ? (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <CameraOff className="h-4 w-4" />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              disabled={isStarting}
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              {isStarting ? "Starting Camera..." : "Start Camera"}
            </button>
          )}
        </div>
      </div>

      <div id={fileContainerId} className="hidden" />

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
        <div id={containerId} className="min-h-64 w-full" />
        {!cameraActive && !cameraError && (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center text-slate-300">
            <Camera className="h-10 w-10 text-indigo-400" />
            <p className="mt-3 text-sm font-medium text-white">
              Camera preview is inactive
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Tap &ldquo;Start Camera&rdquo; above for live scanning, &ldquo;Scan QR Photo&rdquo;
              on mobile, or type the code manually.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>{cameraError}</p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {typeof window !== "undefined" &&
              window.location.protocol === "http:" &&
              window.location.hostname !== "localhost" &&
              window.location.hostname !== "127.0.0.1" && (
                <a
                  href={`https://${window.location.hostname}${window.location.pathname}${window.location.search}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 font-semibold text-white hover:bg-indigo-800"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Switch to HTTPS
                </a>
              )}
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
