import { FLAG_LABELS, STAGE_LABELS } from "../lib/labels";
import { STAGES } from "../lib/orders";
import type { PublicStage } from "../lib/public-status";

const MEANINGS: Record<PublicStage, string> = {
  RECEIVED: "We have your order.",
  DOCS_CHECKED: "We’ve checked the documents you sent.",
  SUBMITTED: "We’ve submitted your application.",
  ISSUED: "Your document has been issued.",
  DELIVERED: "Your document has been delivered.",
};

/** The landing page: what PaperTrail is and who each side is for. */
export function GeneralHelp() {
  return (
    <>
      <h3>What is PaperTrail?</h3>
      <p>
        PaperTrail follows orders for police certificates, apostilles and fingerprinting, from the
        day they’re received until they’re delivered. There are two ways to use it.
      </p>

      <h3>For customers</h3>
      <p>
        Check where your order is and when it was last updated. Choose “Track my order” and enter
        the order reference and email address from your confirmation email.
      </p>

      <h3>For the operations team</h3>
      <p>
        See every order, what’s late or due soon, and each order’s details and history. Choose
        “View orders” to find an order and update its stage.
      </p>
    </>
  );
}

/** The status page. It never mentions internal holds, which only the team knows about. */
export function TrackingHelp() {
  return (
    <>
      <h3>How do I track my order?</h3>
      <p>Enter your order reference and email address, then choose “Track order”.</p>

      <h3>Where is my order reference?</h3>
      <p>It’s in your confirmation email. It starts with PT, followed by a number, like PT-1001.</p>

      <h3>Why can’t you find my order?</h3>
      <p>
        Both details must match the same order. Check the reference for typing mistakes, and use
        the email address you gave when you ordered.
      </p>

      <h3>What does each stage mean?</h3>
      <dl>
        {STAGES.map((stage) => (
          <div key={stage}>
            <dt>{STAGE_LABELS[stage]}</dt>
            <dd>{MEANINGS[stage]}</dd>
          </div>
        ))}
        <div>
          <dt>{STAGE_LABELS.ON_HOLD}</dt>
          <dd>We need something from you. You’ll see the reason and the date to fix it by.</dd>
        </div>
        <div>
          <dt>{FLAG_LABELS.REJECTED}</dt>
          <dd>The order is closed and won’t go any further. You’ll see the reason.</dd>
        </div>
      </dl>
    </>
  );
}
