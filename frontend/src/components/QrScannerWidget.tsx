import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, RefreshCw } from "lucide-react";

interface QrScannerWidgetProps {
  paused: boolean;
  onScanCode: (code: string) => void;
}

export function QrScannerWidget({ paused, onScanCode }: QrScannerWidgetProps) {
  const rawId = useId();
  const containerId = `gatepass-qr-${rawId.replace(/:/g, "")}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScanCode);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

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
        `${msg} Camera scanning requires HTTPS or localhost and browser camera permission. You can always use manual code entry.`
      );
    } finally {
      setIsStarting(false);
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
            Point the device camera at the attendee&apos;s GatePass QR code.
          </p>
        </div>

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

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
        <div id={containerId} className="min-h-64 w-full" />
        {!cameraActive && !cameraError && (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center text-slate-300">
            <Camera className="h-10 w-10 text-indigo-400" />
            <p className="mt-3 text-sm font-medium text-white">
              Camera preview is inactive
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Tap &ldquo;Start Camera&rdquo; above to scan QR passes, or enter the
              ticket code manually on the right.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <p>{cameraError}</p>
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
