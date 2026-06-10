import { CollectionStatus, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';

export interface CustomerWithCollections {
  id: string;
  originalLoanAmount: Prisma.Decimal;
  // Pass APPROVED + PENDING here so the summary can report both totals.
  collections: { amount: Prisma.Decimal; status: CollectionStatus }[];
}

export interface AmountSummary {
  originalLoanAmount: string;
  totalCollected: string;     // APPROVED only
  pendingAmount: string;       // originalLoan - APPROVED total
  pendingApproval: string;     // sum of PENDING collections (awaiting Admin review)
}

export function summarize(customer: CustomerWithCollections): AmountSummary {
  const approved = customer.collections.filter((c) => c.status === CollectionStatus.APPROVED);
  const pendingReview = customer.collections.filter((c) => c.status === CollectionStatus.PENDING);

  const totalCollected = approved.reduce(
    (sum, c) => sum.plus(c.amount),
    new Prisma.Decimal(0)
  );
  const pendingApprovalTotal = pendingReview.reduce(
    (sum, c) => sum.plus(c.amount),
    new Prisma.Decimal(0)
  );
  const pending = new Prisma.Decimal(customer.originalLoanAmount).minus(totalCollected);

  return {
    originalLoanAmount: customer.originalLoanAmount.toFixed(2),
    totalCollected: totalCollected.toFixed(2),
    pendingAmount: pending.toFixed(2),
    pendingApproval: pendingApprovalTotal.toFixed(2),
  };
}

export async function totalOutstandingAcrossCustomers(customerIds?: string[]): Promise<string> {
  const where = customerIds ? { id: { in: customerIds } } : {};

  const customers = await prisma.customer.findMany({
    where,
    select: {
      originalLoanAmount: true,
      collections: {
        where: { status: CollectionStatus.APPROVED },
        select: { amount: true },
      },
    },
  });

  const total = customers.reduce((acc, c) => {
    const collected = c.collections.reduce(
      (s, x) => s.plus(x.amount),
      new Prisma.Decimal(0)
    );
    return acc.plus(new Prisma.Decimal(c.originalLoanAmount).minus(collected));
  }, new Prisma.Decimal(0));

  return total.toFixed(2);
}
