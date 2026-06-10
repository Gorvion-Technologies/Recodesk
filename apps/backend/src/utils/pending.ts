import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';

export interface CustomerWithCollections {
  id: string;
  originalLoanAmount: Prisma.Decimal;
  collections: { amount: Prisma.Decimal }[];
}

export interface AmountSummary {
  originalLoanAmount: string;
  totalCollected: string;
  pendingAmount: string;
}

export function summarize(customer: CustomerWithCollections): AmountSummary {
  const totalCollected = customer.collections.reduce(
    (sum, c) => sum.plus(c.amount),
    new Prisma.Decimal(0)
  );
  const pending = new Prisma.Decimal(customer.originalLoanAmount).minus(totalCollected);

  return {
    originalLoanAmount: customer.originalLoanAmount.toFixed(2),
    totalCollected: totalCollected.toFixed(2),
    pendingAmount: pending.toFixed(2),
  };
}

export async function totalOutstandingAcrossCustomers(customerIds?: string[]): Promise<string> {
  const where = customerIds ? { id: { in: customerIds } } : {};

  const customers = await prisma.customer.findMany({
    where,
    select: {
      originalLoanAmount: true,
      collections: { select: { amount: true } },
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
