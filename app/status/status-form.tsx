"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { PublicStatus } from "../../lib/public-status";
import fields from "../field.module.css";
import { Icon } from "../ui-icon";
import styles from "./status.module.css";

type Result =
  | ({ kind: "found" } & PublicStatus)
  | { kind: "none" | "failed"; message: string };
type Errors = { reference?: string; email?: string };

const FAILED = "We couldn’t check your order right now. Please try again.";

export function StatusForm() {
  const [checking, setChecking] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [result, setResult] = useState<Result | null>(null);
  const referenceRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  // State updates too late to stop a second click in the same moment.
  const inFlight = useRef(false);

  useEffect(() => {
    // On a small screen the answer can land below the visible area.
    if (result) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);

  /** An answer must never sit beside details it does not belong to. */
  function edited(field: keyof Errors) {
    setResult(null);
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;

    const reference = referenceRef.current?.value.trim() ?? "";
    const email = emailRef.current?.value.trim() ?? "";
    setResult(null);
    setErrors({
      reference: reference ? undefined : "Enter your order reference.",
      email: email ? undefined : "Enter your email address.",
    });
    if (!reference) return referenceRef.current?.focus();
    if (!email) return emailRef.current?.focus();

    inFlight.current = true;
    setChecking(true);
    setResult(await check(reference, email));
    inFlight.current = false;
    setChecking(false);
  }

  return (
    <>
      {/* The inputs have no names, so a submit before the page is ready sends nothing. */}
      <form className={styles.card} method="post" noValidate aria-busy={checking} onSubmit={submit}>
        <div className={fields.field}>
          <label htmlFor="status-reference">Order reference</label>
          <input
            ref={referenceRef}
            id="status-reference"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            readOnly={checking}
            aria-invalid={Boolean(errors.reference)}
            aria-describedby={errors.reference ? "status-reference-error" : "status-reference-hint"}
            onChange={() => edited("reference")}
          />
          {errors.reference ? (
            <p id="status-reference-error">{errors.reference}</p>
          ) : (
            <span id="status-reference-hint" className={styles.hint}>
              It starts with PT, followed by a number.
            </span>
          )}
        </div>
        <div className={fields.field}>
          <label htmlFor="status-email">Email address</label>
          <input
            ref={emailRef}
            id="status-email"
            type="email"
            autoComplete="email"
            required
            readOnly={checking}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email && "status-email-error"}
            onChange={() => edited("email")}
          />
          {errors.email && <p id="status-email-error">{errors.email}</p>}
        </div>
        <button type="submit" className="button-primary" aria-disabled={checking}>
          {checking ? "Checking…" : "Check status"}
        </button>
      </form>

      <div ref={resultRef} className={styles.result} aria-live="polite">
        {result?.kind === "found" && (
          <div className={styles.found}>
            <h2>{result.reference}</h2>
            <p>{result.message}</p>
          </div>
        )}
        {result && result.kind !== "found" && (
          <p className={styles.note} data-kind={result.kind}>
            <Icon name={result.kind === "none" ? "help" : "LATE"} />
            {result.message}
          </p>
        )}
      </div>
    </>
  );
}

async function check(reference: string, email: string): Promise<Result> {
  try {
    const response = await fetch("/api/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, email }),
    });
    const body = await response.json();
    if (response.ok) return { kind: "found", ...(body as PublicStatus) };
    if (response.status === 404) return { kind: "none", message: body.error };
  } catch {
    // No usable answer: reported below like any other failure.
  }
  return { kind: "failed", message: FAILED };
}
