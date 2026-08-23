"use client";

import Image from "next/image";
import { FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { APP_AUTH_CHANGED_EVENT } from "./app-auth";

async function errorMessage(response: Response) {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? "That password did not work.";
  } catch {
    return "That password did not work.";
  }
}

export function ApplicationGate({
  children,
  initialAuthenticated,
}: {
  children: ReactNode;
  initialAuthenticated: boolean | null;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const checkSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      if (!response.ok) {
        setAuthenticated((current) => current === null ? false : current);
        return;
      }
      const payload = (await response.json()) as { authenticated?: boolean };
      setAuthenticated(Boolean(payload.authenticated));
    } catch {
      setAuthenticated((current) => current === null ? false : current);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void checkSession());
    const recheckWhenVisible = () => {
      if (document.visibilityState === "visible") void checkSession();
    };
    const interval = window.setInterval(checkSession, 60_000);
    window.addEventListener(APP_AUTH_CHANGED_EVENT, checkSession);
    document.addEventListener("visibilitychange", recheckWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(APP_AUTH_CHANGED_EVENT, checkSession);
      document.removeEventListener("visibilitychange", recheckWhenVisible);
    };
  }, [checkSession]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password || isSubmitting) return;
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setError(await errorMessage(response));
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } catch {
      setError("Lunch Stars could not connect. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (authenticated === true) return children;

  if (authenticated === null) {
    return (
      <main className="app-gate">
        <section className="login-card login-card--waking" role="status">
          <div className="login-card__beary" aria-hidden="true">
            <Image
              src="/beary-baby-closed.png"
              width={1199}
              height={1312}
              alt=""
              draggable="false"
              priority
              unoptimized
            />
          </div>
          <p className="eyebrow">Just a moment</p>
          <h1>Waking up Beary…</h1>
        </section>
      </main>
    );
  }

  return (
    <main className="app-gate">
      <div className="app-gate__sparkles" aria-hidden="true">
        <span>★</span><span>✦</span><span>★</span><span>✦</span>
      </div>
      <section className="login-card" aria-labelledby="app-login-title">
        <div className="login-card__beary" aria-hidden="true">
          <span>★</span>
          <Image
            src="/beary-baby-closed.png"
            width={1199}
            height={1312}
            alt=""
            draggable="false"
            priority
            unoptimized
          />
          <span>★</span>
        </div>
        <p className="eyebrow">A little magic first</p>
        <h1 id="app-login-title">Lunch Stars is ready!</h1>
        <p>Enter the school password to wake up Beary and open the board.</p>
        <form onSubmit={submit}>
          <label htmlFor="app-password">School password</label>
          <div className="login-card__password">
            <input
              id="app-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              maxLength={128}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              placeholder="Enter password"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "app-password-error" : undefined}
              required
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((current) => !current)}
            >
              <span aria-hidden="true">{showPassword ? "🙈" : "👀"}</span>
            </button>
          </div>
          {error ? <p className="form-error" id="app-password-error" role="alert">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={isSubmitting || !password}>
            <span aria-hidden="true">⭐</span>
            {isSubmitting ? "Opening…" : "Open Lunch Stars"}
          </button>
        </form>
        <p className="privacy-note"><span aria-hidden="true">🐾</span> One shared password keeps the board tucked away.</p>
      </section>
    </main>
  );
}
