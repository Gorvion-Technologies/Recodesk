/**
 * Sample data for the Targets, Non-payment and Remittance modules.
 *
 * Builds on top of the users/customers/collections created by `db:seed-sample`.
 * For the CURRENT calendar month it creates:
 *   - a CustomerMonthlyDue override for some collectors' first customer, to demo
 *     the supervisor adjusting a customer's expected amount above their EMI
 *     (the target itself auto-sums each customer's installment, so needs no row)
 *   - a NonPaymentReport for a couple of each collector's unpaid customers
 *   - a few Remittance (cash-handover / salary-advance) records
 *
 * Run with:  npm run db:seed-modules
 * Safe to re-run: dues and reports upsert on their unique keys; remittances
 * are skipped if any already exist for the collector this month.
 */
import {
  CollectionStatus,
  NonPaymentReason,
  Prisma,
  PrismaClient,
  RemittanceStatus,
  Role,
} from '@prisma/client';

const prisma = new PrismaClient();

const REASONS: NonPaymentReason[] = [
  NonPaymentReason.NOT_AVAILABLE,
  NonPaymentReason.FINANCIAL_DIFFICULTY,
  NonPaymentReason.PARTIAL_PROMISE,
  NonPaymentReason.REFUSED,
  NonPaymentReason.DISPUTE,
];

const REASON_NOTES: Record<string, string> = {
  NOT_AVAILABLE: 'Customer was not at home on visit; will retry next week.',
  FINANCIAL_DIFFICULTY: 'Lost daily wage work this month, requested more time.',
  PARTIAL_PROMISE: 'Promised to pay after harvest / salary credit.',
  REFUSED: 'Refused to pay, disputes outstanding balance.',
  DISPUTE: 'Claims an earlier payment was not recorded.',
};

async function main() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const monthStart = new Date(year, month - 1, 1);
  const nextMonth = new Date(year, month, 1);

  const admin = await prisma.user.findFirst({ where: { role: Role.ADMIN } });
  if (!admin) {
    console.error('No admin user found. Run `npm run db:seed` first.');
    process.exit(1);
  }

  const collectors = await prisma.user.findMany({
    where: { role: Role.COLLECTOR },
    include: {
      customersAsCollector: {
        include: {
          collections: { select: { amount: true, status: true, collectedAt: true } },
        },
      },
    },
    orderBy: { fullName: 'asc' },
  });

  let dueCount = 0;
  let reasonCount = 0;
  let remitCount = 0;

  for (const [i, col] of collectors.entries()) {
    const customers = col.customersAsCollector;

    // The collector's monthly target auto-sums each customer's installment, so
    // no target row is needed. To demo the supervisor's per-customer
    // adjustment, bump the first customer's expected amount above their base
    // installment for some collectors (e.g. an arrears top-up).
    if (i % 4 === 0 && customers[0]) {
      const cust = customers[0];
      const expected = Number(cust.installmentAmount) + 1000;
      await prisma.customerMonthlyDue.upsert({
        where: { customerId_year_month: { customerId: cust.id, year, month } },
        update: { expectedAmount: new Prisma.Decimal(expected) },
        create: {
          customerId: cust.id,
          year,
          month,
          expectedAmount: new Prisma.Decimal(expected),
          note: 'Added previous month arrears',
          createdById: admin.id,
        },
      });
      dueCount++;
    }

    // Unpaid customers this month = no APPROVED collection within the month.
    const unpaid = customers.filter((c) => {
      const paidThisMonth = c.collections.some(
        (col2) =>
          col2.status === CollectionStatus.APPROVED &&
          col2.collectedAt >= monthStart &&
          col2.collectedAt < nextMonth
      );
      return !paidThisMonth;
    });

    for (const [j, cust] of unpaid.slice(0, 2).entries()) {
      const reason = REASONS[(i + j) % REASONS.length];
      await prisma.nonPaymentReport.upsert({
        where: { customerId_year_month: { customerId: cust.id, year, month } },
        update: { reason, note: REASON_NOTES[reason] },
        create: {
          customerId: cust.id,
          collectorId: col.id,
          year,
          month,
          reason,
          note: REASON_NOTES[reason],
          createdById: admin.id,
        },
      });
      reasonCount++;
    }

    // Give roughly every 3rd collector a cash-handover record this month.
    if (i % 3 === 0) {
      const existing = await prisma.remittance.count({
        where: { collectorId: col.id, year, month },
      });
      if (existing === 0) {
        const collected = 40000 + (i % 4) * 5000; // 40k..55k
        const retained = 5000 + (i % 3) * 2500; // 5k..10k
        const handedOver = collected - retained;
        const recovered = i % 6 === 0; // some already deducted

        await prisma.remittance.create({
          data: {
            collectorId: col.id,
            year,
            month,
            collectedAmount: new Prisma.Decimal(collected),
            handedOverAmount: new Prisma.Decimal(handedOver),
            retainedAmount: new Prisma.Decimal(retained),
            note: 'Took advance from collection, to be cut from salary',
            status: recovered ? RemittanceStatus.RECOVERED : RemittanceStatus.PENDING,
            recoveredAt: recovered ? new Date() : null,
            recoveredNote: recovered ? 'Deducted from salary' : null,
            remittedAt: new Date(year, month - 1, Math.min(15, now.getDate())),
            createdById: admin.id,
          },
        });
        remitCount++;
      }
    }
  }

  console.log('Seeded module data for', `${year}-${String(month).padStart(2, '0')}:`);
  console.log(`  Customer due overrides: ${dueCount}`);
  console.log(`  Non-payment reports:    ${reasonCount}`);
  console.log(`  Remittances:            ${remitCount}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
