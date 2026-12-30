-- Why staff rejected an order. The customer sees it, so it is kept apart from
-- holdReason, which may be internal.
ALTER TABLE "Order" ADD COLUMN "rejectReason" TEXT;
