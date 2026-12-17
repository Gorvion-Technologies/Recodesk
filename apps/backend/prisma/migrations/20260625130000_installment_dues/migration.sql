-- AlterTable: add base monthly installment (EMI) + tenure to Customer
ALTER TABLE "Customer"
  ADD COLUMN "installmentAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tenureMonths" INTEGER;

-- DropTable: MonthlyTarget is replaced by per-customer CustomerMonthlyDue.
-- (Foreign keys from MonthlyTarget are dropped with the table.)
DROP TABLE "MonthlyTarget";

-- CreateTable: per-customer, per-month expected amount (defaults to the
-- customer's installmentAmount; a Supervisor/Admin may override it).
CREATE TABLE "CustomerMonthlyDue" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "expectedAmount" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerMonthlyDue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerMonthlyDue_customerId_idx" ON "CustomerMonthlyDue"("customerId");
CREATE INDEX "CustomerMonthlyDue_year_month_idx" ON "CustomerMonthlyDue"("year", "month");
CREATE UNIQUE INDEX "CustomerMonthlyDue_customerId_year_month_key" ON "CustomerMonthlyDue"("customerId", "year", "month");

-- AddForeignKey
ALTER TABLE "CustomerMonthlyDue" ADD CONSTRAINT "CustomerMonthlyDue_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerMonthlyDue" ADD CONSTRAINT "CustomerMonthlyDue_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
