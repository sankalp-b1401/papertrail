"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { PublicStatus } from "../../lib/public-status";
import { PaperPlane } from "../illustrations";
import { Icon } from "../ui-icon";
import { StatusCard } from "./status-card";
import styles from "./status.module.css";
import { Ticket } from "./ticket";

type Result = ({ kind: "found" } & PublicStatus) | { kind: "none" | "failed" };
type Errors = { reference?: string; email?: string };

// The same words whichever detail is wrong, so nobody can test for real ones.
const PROBLEMS = {
  none: {
    title: "We couldn’t find a matching order.",
    text: "Check both details in your confirmation email and try again.",
  },
  failed: {
    title: "We couldn’t check your order right now.",
    text: "Please try again.",
  },
};

export function StatusLookup() {
  const [checking, setChecking] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [result, setResult] = useState<Result | null>(null);
  const referenceRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // State updates too late to stop a second click in the same moment.
  const inFlight = useRef(false);
  const returning = useRef(false);

  useEffect(() => {
    if (result?.kind === "found") {
      // The form is gone, so focus moves to the answer that replaced it.
      headingRef.current?.focus();
    } else if (result) {
      problemRef.current?.scrollIntoView({ block: "nearest" });
    } else if (returning.current) {
      returning.current = false;
      referenceRef.current?.focus();
    }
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

  if (result?.kind === "found") {
    return (
      <StatusCard
        status={result}
        headingRef={headingRef}
        onReset={() => {
          returning.current = true;
          setResult(null);
        }}
      />
    );
  }

  const problem = result && PROBLEMS[result.kind];
  return (
    <Ticket kind="form" art={<PaperPlane className={styles.plane} />}>
      <h1>Track your order</h1>
      <p className={styles.intro}>Use the details from your confirmation email.</p>
      {/* The inputs have no names, so a submit before the page is ready sends nothing. */}
      <form
        className={styles.form}
        method="post"
        noValidate
        aria-busy={checking}
        data-problem={Boolean(problem)}
        onSubmit={submit}
      >
        <div className={styles.field}>
          <label htmlFor="status-reference">Order reference</label>
          <div className={styles.input}>
            <Icon name="hash" size={33} weight={2} />
            <input
              ref={referenceRef}
              id="status-reference"
              placeholder="e.g. PT-1001"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              readOnly={checking}
              aria-invalid={Boolean(errors.reference)}
              aria-describedby={errors.reference && "status-reference-error"}
              onChange={() => edited("reference")}
            />
          </div>
          {errors.reference && (
            <p id="status-reference-error" className={styles.error}>{errors.reference}</p>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor="status-email">Email address</label>
          <div className={styles.input}>
            <Icon name="mail" size={36} />
            <input
              ref={emailRef}
              id="status-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
              readOnly={checking}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email && "status-email-error"}
              onChange={() => edited("email")}
            />
          </div>
          {errors.email && <p id="status-email-error" className={styles.error}>{errors.email}</p>}
        </div>
        <div ref={problemRef} aria-live="polite">
          {problem && (
            <div className={styles.problem}>
              <Icon name="alert" size={41} weight={2} />
              <div>
                <strong>{problem.title}</strong>
                <p>{problem.text}</p>
              </div>
            </div>
          )}
        </div>
        <button type="submit" className="button-primary" aria-disabled={checking}>
          <Icon name="search" size={39} weight={2} /> {checking ? "Checking…" : "Track order"}
        </button>
      </form>
    </Ticket>
  );
}

async function check(reference: string, email: string): Promise<Result> {
  try {
    const response = await fetch("/api/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, email }),
    });
    if (response.ok) return { kind: "found", ...((await response.json()) as PublicStatus) };
    if (response.status === 404) return { kind: "none" };
  } catch {
    // No usable answer: reported below like any other failure.
  }
  return { kind: "failed" };
}
