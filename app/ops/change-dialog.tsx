"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { HOLD_REASON_LABELS, STAGE_LABELS } from "../../lib/labels";
import type { Move } from "../../lib/moves";
import type { OrderListItem } from "../../lib/order-list";
import { HOLD_REASON_TYPES, type HoldReasonType } from "../../lib/orders";
import fields from "../field.module.css";
import { SERVICE_TITLES } from "../format";
import { Icon } from "../ui-icon";
import styles from "./ops.module.css";

const WORDING = {
  advance: { title: "Change stage", confirm: "Confirm change" },
  hold: { title: "Put order on hold", confirm: "Put on hold" },
  resume: { title: "Resume order", confirm: "Resume order" },
  reject: { title: "Reject order", confirm: "Reject order" },
} as const;

type Props = {
  order: OrderListItem;
  move: Move;
  /** outcomeUnknown is true if a request was sent and never answered clearly. */
  onDismiss: (outcomeUnknown: boolean) => void;
  onSaved: () => void;
  /**
   * The saved order no longer allows this change. outcomeUnknown is true if an
   * earlier attempt was never answered, so that one may have been saved.
   */
  onRejected: (message: string, outcomeUnknown: boolean) => void;
};

type Errors = { actor?: string; reasonType?: string; reason?: string; form?: string };

const REASON_HINTS: Record<HoldReasonType, string> = {
  INTERNAL: "Only your team will see this. The customer won’t know about the hold.",
  CUSTOMER: "The customer will see the hold and this reason, exactly as you write it.",
};

export function ChangeDialog({ order, move, onDismiss, onSaved, onRejected }: Props) {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  // Never preselected, so an internal reason cannot reach a customer by accident.
  const [reasonType, setReasonType] = useState<HoldReasonType | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const actorRef = useRef<HTMLInputElement>(null);
  const typesRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  // State updates too late to stop a second click in the same moment.
  const inFlight = useRef(false);
  const outcomeUnknown = useRef(false);
  const { title, confirm } = WORDING[move.action];
  const holding = move.action === "hold";
  const rejecting = move.action === "reject";
  const needsReason = holding || rejecting;
  const hint = rejecting
    ? "The customer will see this reason, exactly as you write it. A rejected order can’t be reopened."
    : reasonType
      ? REASON_HINTS[reasonType]
      : "Choose a type to see who can read this.";

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    actorRef.current?.focus();
  }, []);

  /** Closing first lets the browser return focus to the stage button. */
  function finish(report: () => void) {
    dialogRef.current?.close();
    report();
  }

  function dismiss() {
    if (!inFlight.current) finish(() => onDismiss(outcomeUnknown.current));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      dismiss();
    }
    if (event.key !== "Tab") return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>("button, input, textarea");
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;

    const actor = actorRef.current?.value.trim() ?? "";
    const reason = reasonRef.current?.value.trim() ?? "";
    const missing: Errors = {};
    if (!actor) missing.actor = "Enter your name.";
    if (holding && !reasonType) missing.reasonType = "Choose who this reason is for.";
    if (needsReason && !reason) {
      missing.reason = `Enter a reason for the ${holding ? "hold" : "rejection"}.`;
    }
    setErrors(missing);
    if (missing.actor) return actorRef.current?.focus();
    if (missing.reasonType) return typesRef.current?.querySelector("input")?.focus();
    if (missing.reason) return reasonRef.current?.focus();

    inFlight.current = true;
    setSaving(true);
    let status = 0;
    try {
      const response = await fetch(`/api/orders/${order.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: move.action,
          actor,
          expectedVersion: order.version,
          ...(needsReason && { reason }),
          ...(holding && { reasonType }),
        }),
      });
      status = response.status;
    } catch {
      // No answer: the change may or may not have been saved.
    }
    inFlight.current = false;
    setSaving(false);

    if (status === 200) return finish(onSaved);
    if (status === 404) {
      return finish(() =>
        onRejected(`${order.reference} no longer exists.`, outcomeUnknown.current),
      );
    }
    if (status === 409) {
      // After a lost answer this may be our own first attempt or someone else's
      // change. The saved stage alone cannot tell them apart, so don't guess.
      const message = outcomeUnknown.current
        ? `${order.reference} has changed since you opened it. We can’t tell whether your first attempt was saved or someone else changed the order. Check its current stage before you choose again.`
        : `This change to ${order.reference} wasn’t saved because the order has already changed. Check its current stage, then choose again.`;
      return finish(() => onRejected(message, outcomeUnknown.current));
    }
    // Stays true: a later error says nothing about the attempt that got no answer.
    outcomeUnknown.current ||= status === 0;
    setErrors({
      form:
        outcomeUnknown.current
          ? "We couldn’t confirm that this was saved. You can try again safely. It won’t be saved twice."
          : "We couldn’t save this change. Try again.",
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className={`${styles.dialog} ${styles.change}`}
      aria-labelledby="change-title"
      aria-describedby="change-summary"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <form noValidate aria-busy={saving} onSubmit={submit}>
        <div className={styles.changeHead}>
          <h2 id="change-title">{title}</h2>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Close"
            aria-disabled={saving}
            onClick={dismiss}
          >
            <Icon name="close" size={36} weight={1.9} />
          </button>
        </div>
        <div id="change-summary" className={styles.changeSummary}>
          <p>{order.reference} · {SERVICE_TITLES[order.service]}</p>
          {!holding && (
            <p className={styles.changeStages}>
              {STAGE_LABELS[order.stage]}
              <Icon name="arrow" size={26} />
              <span className="visually-hidden">to</span>
              <strong>{STAGE_LABELS[move.toStage]}</strong>
            </p>
          )}
        </div>

        <div className={fields.field}>
          <label htmlFor="change-actor">Your name</label>
          <input
            ref={actorRef}
            id="change-actor"
            autoComplete="name"
            required
            readOnly={saving}
            aria-invalid={Boolean(errors.actor)}
            aria-describedby={errors.actor && "change-actor-error"}
          />
          {errors.actor && <p id="change-actor-error">{errors.actor}</p>}
        </div>
        {holding && (
          <div
            ref={typesRef}
            className={styles.types}
            role="radiogroup"
            aria-labelledby="change-type"
            aria-required="true"
            aria-invalid={Boolean(errors.reasonType)}
            aria-describedby={errors.reasonType && "change-type-error"}
          >
            <span id="change-type">Type of reason</span>
            <div>
              {HOLD_REASON_TYPES.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="reasonType"
                    checked={reasonType === value}
                    onChange={() => {
                      if (saving) return;
                      setReasonType(value);
                      setErrors((shown) => ({ ...shown, reasonType: undefined }));
                    }}
                  />
                  {HOLD_REASON_LABELS[value]}
                </label>
              ))}
            </div>
            {errors.reasonType && <p id="change-type-error">{errors.reasonType}</p>}
          </div>
        )}
        {needsReason && (
          <div className={fields.field}>
            <label htmlFor="change-reason">{holding ? "Reason for hold" : "Reason for rejection"}</label>
            <textarea
              ref={reasonRef}
              id="change-reason"
              rows={3}
              required
              readOnly={saving}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby={errors.reason ? "change-reason-error change-reason-hint" : "change-reason-hint"}
            />
            {errors.reason && <p id="change-reason-error">{errors.reason}</p>}
            <span id="change-reason-hint" className={styles.hint}>
              <Icon name="eye" size={34} weight={1.6} /> {hint}
            </span>
          </div>
        )}

        <div role="alert">
          {errors.form && (
            <p className={styles.notice} data-tone="problem">{errors.form}</p>
          )}
        </div>
        <div className={styles.changeActions}>
          <button
            type="button"
            className="button-secondary"
            aria-disabled={saving}
            onClick={dismiss}
          >
            Cancel
          </button>
          <button type="submit" className="button-primary" data-tone={rejecting ? "danger" : undefined} aria-disabled={saving}>
            {saving ? "Saving…" : confirm}
          </button>
        </div>
      </form>
    </dialog>
  );
}
