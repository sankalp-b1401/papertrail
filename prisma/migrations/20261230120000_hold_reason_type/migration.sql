-- Who a hold reason is for: INTERNAL or CUSTOMER. Holds saved before this have
-- no type (null) and are treated as internal, so nothing old reaches a customer.
ALTER TABLE "Order" ADD COLUMN "holdReasonType" TEXT;
ALTER TABLE "OrderEvent" ADD COLUMN "reasonType" TEXT;
