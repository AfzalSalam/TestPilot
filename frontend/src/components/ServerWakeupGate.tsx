import { Lightbulb, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const MAX_ATTEMPTS = 5;
const ATTEMPT_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 2_500;
const GRACE_PERIOD_MS = 800;

type WakeStatus = "checking" | "waking" | "ready" | "failed";

export function ServerWakeupGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WakeStatus>("checking");
  const [attempt, setAttempt] = useState(1);

  const wakeServer = useCallback(async (signal?: AbortSignal) => {
    setStatus("checking");
    setAttempt(1);

    // Only show the wakeup screen if the server doesn't respond quickly (avoids flash when warm)
    const graceTimer = window.setTimeout(() => {
      setStatus((prev) => (prev === "checking" ? "waking" : prev));
    }, GRACE_PERIOD_MS);

    try {
      for (let current = 1; current <= MAX_ATTEMPTS; current++) {
        if (signal?.aborted) return;
        setAttempt(current);

        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
        const onParentAbort = () => controller.abort();
        signal?.addEventListener("abort", onParentAbort, { once: true });

        try {
          const res = await fetch(`${BASE}/health`, {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          });
          if (res.ok) {
            window.clearTimeout(graceTimer);
            setStatus("ready");
            return;
          }
        } catch {
          // Server is still sleeping or timed out; show wakeup screen and retry
        } finally {
          window.clearTimeout(timeoutId);
          signal?.removeEventListener("abort", onParentAbort);
        }

        if (signal?.aborted) return;
        setStatus("waking");

        if (current < MAX_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        }
      }

      if (!signal?.aborted) {
        setStatus("failed");
      }
    } finally {
      window.clearTimeout(graceTimer);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    wakeServer(controller.signal);
    return () => controller.abort();
  }, [wakeServer]);

  if (status === "ready") {
    return <>{children}</>;
  }

  // During the initial 800ms grace period, keep a clean dark canvas so warm loads never flicker
  if (status === "checking") {
    return <div style={{ minHeight: "100vh", background: "var(--bg)" }} />;
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "var(--bg)",
        backgroundImage: "var(--glow)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          padding: "40px 28px 32px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        {/* Brand Icon */}
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: "var(--accent-grad)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            boxShadow: "0 8px 24px rgba(99, 102, 241, 0.35)",
            marginBottom: 18,
          }}
        >
          <ShieldCheck size={28} />
        </div>

        {/* Brand Title */}
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            marginBottom: 24,
            color: "var(--text)",
          }}
        >
          Test<span style={{ color: "var(--accent)" }}>Pilot</span>
        </div>

        {status === "waking" ? (
          <>
            {/* Spinner Ring */}
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: "50%",
                border: "3px solid var(--border)",
                borderTopColor: "var(--accent)",
                animation: "spin 0.85s linear infinite",
                marginBottom: 20,
              }}
            />

            <h2
              style={{
                fontSize: 18,
                fontWeight: 600,
                color: "var(--text)",
                margin: "0 0 8px",
              }}
            >
              Waking up server...
            </h2>
            <p
              style={{
                fontSize: 13.5,
                lineHeight: 1.5,
                color: "var(--text-dim)",
                margin: "0 0 20px",
                maxWidth: 300,
              }}
            >
              Free-tier servers sleep when inactive. This may take up to 30–60 seconds.
            </p>

            {/* Progress Dots */}
            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              {Array.from({ length: MAX_ATTEMPTS }, (_, i) => {
                const idx = i + 1;
                const active = idx <= attempt;
                const current = idx === attempt;
                return (
                  <span
                    key={idx}
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: active ? "var(--accent)" : "var(--border-strong)",
                      opacity: current ? 1 : active ? 0.55 : 0.45,
                      transition: "all 0.25s ease",
                    }}
                  />
                );
              })}
            </div>

            <div
              style={{
                fontSize: 12,
                color: "var(--text-faint)",
                marginBottom: 24,
              }}
            >
              Attempt {attempt} of {MAX_ATTEMPTS}
            </div>

            {/* Tip Pill */}
            <div
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "var(--radius)",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                fontSize: 12.5,
                fontStyle: "italic",
                color: "var(--text-dim)",
              }}
            >
              <Lightbulb size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />
              <span>Tip: Grab a coffee while the server wakes up!</span>
            </div>
          </>
        ) : (
          <>
            <h2
              style={{
                fontSize: 18,
                fontWeight: 600,
                color: "var(--text)",
                margin: "0 0 8px",
              }}
            >
              Server is taking longer than usual
            </h2>
            <p
              style={{
                fontSize: 13.5,
                lineHeight: 1.5,
                color: "var(--text-dim)",
                margin: "0 0 22px",
                maxWidth: 300,
              }}
            >
              The backend is still starting up or unreachable. Click below to try again.
            </p>
            <button
              type="button"
              onClick={() => wakeServer()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 20px",
                borderRadius: "var(--radius)",
                border: "none",
                background: "var(--accent-grad)",
                color: "#fff",
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              <RefreshCw size={15} />
              Retry Connection
            </button>
          </>
        )}
      </div>
    </div>
  );
}
