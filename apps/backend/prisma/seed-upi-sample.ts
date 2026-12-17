/**
 * Seeds a handful of PENDING UPI collections (with placeholder screenshots)
 * so the admin Collections page has data for the UPI review row and
 * screenshot lightbox during demos / Figma capture sessions.
 *
 * Run with:  npm run db:seed-upi
 *
 * Idempotent: if a customer already has a PENDING UPI collection, it is
 * skipped. Re-running will only top up customers that don't yet have one.
 */
import { CollectionStatus, PaymentMode, PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

// 1x1 light-purple PNG. Tiny on purpose — it just needs to resolve when the
// admin clicks "View proof". Real uploads come from the mobile/web client.
const PLACEHOLDER_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAQAEAQEAFAtsAAAAAElFTkSuQmCC';

const TARGET_COUNT = 3;

async function main() {
  const screenshotDir = path.resolve('uploads/screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });
  const placeholderBytes = Buffer.from(PLACEHOLDER_PNG_BASE64, 'base64');

  const candidates = await prisma.customer.findMany({
    where: { collectorId: { not: null } },
    include: {
      collections: { select: { amount: true, status: true, paymentMode: true } },
    },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });

  let made = 0;
  for (const customer of candidates) {
    if (made >= TARGET_COUNT) break;

    const alreadyPendingUpi = customer.collections.some(
      (c) =>
        c.status === CollectionStatus.PENDING && c.paymentMode === PaymentMode.UPI
    );
    if (alreadyPendingUpi) continue;

    const approved = customer.collections
      .filter((c) => c.status === CollectionStatus.APPROVED)
      .reduce((s, c) => s + Number(c.amount), 0);
    const pending = Number(customer.originalLoanAmount) - approved;
    if (pending < 1000) continue;

    const amount = Math.max(1000, Math.round(pending * 0.1));
    if (amount > pending) continue;

    const filename = `seed-upi-${Date.now()}-${made}.png`;
    fs.writeFileSync(path.join(screenshotDir, filename), placeholderBytes);

    await prisma.collection.create({
      data: {
        customerId: customer.id,
        collectedById: customer.collectorId!,
        amount,
        paymentMode: PaymentMode.UPI,
        status: CollectionStatus.PENDING,
        screenshotUrl: `/uploads/screenshots/${filename}`,
        remarks: 'EMI payment via UPI (awaiting admin verification)',
      },
    });
    made += 1;
  }

  console.log(
    `Seeded ${made} PENDING UPI collection(s) with placeholder screenshots.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
