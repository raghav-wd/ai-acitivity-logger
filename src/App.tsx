import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Webcam from "react-webcam";

/**
 * WebcamIntervalCapture — Tailwind-enhanced
 *
 * UX goodies:
 *  - Clean header with status + start/stop toggle
 *  - Slider + numeric input + quick presets for interval
 *  - Live thumbnail of the last capture
 *  - Subtle activity indicator, error banner, and helpful notes
 *  - Dark-mode ready (Tailwind dark class)
 *
 * Setup:
 *  - npm i react-webcam
 *  - Tailwind required (see chat for quick setup)
 */

// TODO: Fill in your endpoint here, or pass via props
const DEFAULT_POST_URL = ""; // e.g. "https://api.example.com/upload"

export type WebcamIntervalCaptureProps = {
  postUrl?: string;
  defaultIntervalSec?: number;
  videoConstraints?: MediaTrackConstraints;
  screenshotFormat?: "image/jpeg" | "image/png" | "image/webp";
  buildPayload?: (base64: string) => unknown;
};

const numberClamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const defaultPayload = (base64: string) => ({ image: base64, timestamp: new Date().toISOString() });

const defaultConstraints: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  facingMode: "user",
};

export default function WebcamIntervalCapture({
  postUrl,
  defaultIntervalSec = 5,
  videoConstraints,
  screenshotFormat = "image/jpeg",
  buildPayload = defaultPayload,
}: WebcamIntervalCaptureProps) {
  const [intervalSec, setIntervalSec] = useState<number>(numberClamp(defaultIntervalSec, 1, 3600));
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    message: string;
    at: string;
    httpStatus?: number;
  }>({ ok: false, message: "Idle", at: new Date().toLocaleTimeString() });
  const [cameraError, setCameraError] = useState<string>("");
  const [lastBase64, setLastBase64] = useState<string>("");
  const [dark, setDark] = useState<boolean>(false);

  const webcamRef = useRef<Webcam>(null);
  const timerRef = useRef<number | null>(null);
  const activePostUrl = useMemo(() => postUrl ?? DEFAULT_POST_URL, [postUrl]);

  const toBase64 = (dataUrl: string): string => {
    const parts = dataUrl.split(",");
    return parts.length > 1 ? parts[1] : dataUrl;
  };

  const postImage = useCallback(
    async (base64: string) => {
      if (!activePostUrl) {
        setLastResult({ ok: false, message: "POST_URL not set", at: new Date().toLocaleTimeString() });
        return;
      }
      try {
        const res = await fetch(activePostUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload(base64)),
        });
        setLastResult({
          ok: res.ok,
          httpStatus: res.status,
          message: res.ok ? "Sent" : `Error ${res.status}`,
          at: new Date().toLocaleTimeString(),
        });
      } catch (err) {
        setLastResult({ ok: false, message: (err as Error).message || "Network error", at: new Date().toLocaleTimeString() });
      }
    },
    [activePostUrl, buildPayload]
  );

  const captureAndSend = useCallback(async () => {
    const shot = webcamRef.current?.getScreenshot();
    if (!shot) {
      setLastResult({ ok: false, message: "No frame available", at: new Date().toLocaleTimeString() });
      return;
    }
    const b64 = toBase64(shot);
    setLastBase64(b64);
    await postImage(b64);
  }, [postImage]);

  // Start/stop the interval
  useEffect(() => {
    if (!running) return;

    // Fire immediately once when starting
    captureAndSend();

    const ms = numberClamp(intervalSec, 1, 3600) * 1000;
    const id = window.setInterval(captureAndSend, ms);
    timerRef.current = id;

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [running, intervalSec, captureAndSend]);

  // Pause when tab hidden; resume on show
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      } else if (!document.hidden && running && !timerRef.current) {
        const ms = numberClamp(intervalSec, 1, 3600) * 1000;
        timerRef.current = window.setInterval(captureAndSend, ms);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [running, intervalSec, captureAndSend]);

  const handleStart = () => setRunning(true);
  const handleStop = () => setRunning(false);

  const presets = [2, 5, 10, 30];

  return (
    <div className={"min-h-screen transition-colors " + (dark ? "dark bg-neutral-900" : "bg-neutral-50") }>
      <div className="mx-auto max-w-5xl p-4 md:p-6">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">Webcam Interval Capture</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">Capture frames on a schedule and POST as Base64.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
              running
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                : cameraError
                ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                : "bg-gray-200 text-gray-700 dark:bg-neutral-800 dark:text-neutral-300"
            }`}>
              {running ? "Running" : cameraError ? "Error" : "Idle"}
            </span>
            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
              aria-label="Toggle dark mode"
            >
              {dark ? "Light" : "Dark"}
            </button>
            {running ? (
              <button
                onClick={handleStop}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-red-700"
              >
                Stop
              </button>
            ) : (
              <button
                onClick={handleStart}
                className="rounded-xl bg-black px-4 py-2 text-sm font-semibold text-white shadow hover:brightness-110"
              >
                Start
              </button>
            )}
          </div>
        </div>

        {cameraError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300">
            Camera error: {cameraError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Webcam */}
          <div className="md:col-span-2">
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-black/90 shadow dark:border-neutral-800">
              <Webcam
                ref={webcamRef}
                audio={false}
                screenshotFormat={screenshotFormat}
                videoConstraints={videoConstraints || defaultConstraints}
                mirrored
                onUserMediaError={(err) => setCameraError(err?.message || "Camera error")}
                className="h-auto w-full"
              />
            </div>

            {/* Last capture thumbnail */}
            <div className="mt-3 flex items-center gap-3">
              <div className="text-xs text-neutral-600 dark:text-neutral-400">Last: {lastResult.message} at {lastResult.at}{lastResult.httpStatus ? ` (HTTP ${lastResult.httpStatus})` : ""}</div>
              {running && (
                <div className="inline-block h-2 w-2 animate-pulse rounded-full bg-green-500" aria-hidden/>
              )}
            </div>

            {lastBase64 && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  alt="Last capture"
                  src={`data:${screenshotFormat};base64,${lastBase64}`}
                  className="h-20 w-36 rounded-xl border border-neutral-200 object-cover shadow-sm dark:border-neutral-800"
                />
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  Preview of most recent frame
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
              <label className="block text-sm font-medium text-neutral-800 dark:text-neutral-200" htmlFor="interval-number">
                Capture interval
              </label>
              <div className="mt-1 grid grid-cols-5 items-center gap-3">
                <input
                  id="interval-number"
                  type="number"
                  min={1}
                  max={3600}
                  step={1}
                  value={intervalSec}
                  onChange={(e) => setIntervalSec(numberClamp(parseInt(e.target.value || "1", 10), 1, 3600))}
                  className="col-span-2 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm outline-none transition focus:ring dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
                <input
                  aria-label="Interval slider"
                  type="range"
                  min={1}
                  max={60}
                  step={1}
                  value={Math.min(intervalSec, 60)}
                  onChange={(e) => setIntervalSec(numberClamp(parseInt(e.target.value || "1", 10), 1, 3600))}
                  className="col-span-3 accent-black dark:accent-neutral-200"
                />
              </div>
              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">1–3600 seconds. Slider caps at 60 for precision; use the box for larger values.</p>

              <div className="mt-3 flex flex-wrap gap-2">
                {presets.map((p) => (
                  <button
                    key={p}
                    onClick={() => setIntervalSec(p)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      intervalSec === p
                        ? "bg-black text-white shadow dark:bg-neutral-100 dark:text-neutral-900"
                        : "bg-neutral-100 text-neutral-800 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                    }`}
                  >
                    {p}s
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium">POST URL</span>
                  <span className="truncate text-xs text-neutral-500 dark:text-neutral-400 max-w-[60%]">{activePostUrl || "<not set>"}</span>
                </div>
                <div>Format: {screenshotFormat}</div>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => captureAndSend()}
                  className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold shadow-sm hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
                >
                  Test capture now
                </button>
                <button
                  onClick={() => navigator.clipboard?.writeText(lastBase64 || "")}
                  disabled={!lastBase64}
                  className="rounded-xl bg-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-900 shadow hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                >
                  Copy Base64
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-4 text-xs text-neutral-600 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
              <p className="mb-1 font-semibold text-neutral-800 dark:text-neutral-200">Notes</p>
              <ul className="list-inside list-disc space-y-1">
                <li>Set your endpoint by editing <code>DEFAULT_POST_URL</code> or pass <code>postUrl</code> prop.</li>
                <li>Payload is <code>{`{ image: <base64>, timestamp: <iso> }`}</code> by default. Override via <code>buildPayload</code>.</li>
                <li>Captures pause when the tab is hidden and resume on return.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
