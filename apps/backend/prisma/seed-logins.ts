/**
 * Sets up a complete, usable team: one Supervisor (Sudhansu) and two Collectors
 * (Subham Mishra, Kirtinaath Sahoo) reporting to him, each with a few sample
 * customers (with EMIs) so the supervisor can immediately assign monthly
 * collections to them on the Targets page.
 *
 * The user accounts may already exist (e.g. created from the admin UI) with
 * unknown passwords — this upserts them with a known password and fixes the
 * roles / reporting line. Customers are created only if their loan account is
 * not already present.
 *
 * Run with:  npm run db:seed-logins
 * Idempotent: safe to re-run.
 */
import { PrismaClient, Product, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Change this if you want a different shared password for these accounts.
const PASSWORD = 'password123';
const TENURE_MONTHS = 24;

const SUPERVISOR = { username: 'sudhansu2003', fullName: 'Sudhansu' };

type CustomerSeed = {
  name: string;
  acct: string; // loan account number (also used as mobile)
  loanAmount: number;
  product: Product;
};

const COLLECTORS: {
  username: string;
  fullName: string;
  customers: CustomerSeed[];
}[] = [
  {
    username: 'subham2003',
    fullName: 'Subham Mishra',
    customers: [
      { name: 'Ramesh Sahoo', acct: '9438207001', loanAmount: 60000, product: Product.HDFC },
      { name: 'Geeta Patra', acct: '9438207002', loanAmount: 40000, product: Product.HERO },
      { name: 'Manoj Das', acct: '9438207003', loanAmount: 100000, product: Product.CWC },
    ],
  },
  {
    username: 'kirti2003',
    fullName: 'Kirtinaath Sahoo',
    customers: [
      { name: 'Sunil Jena', acct: '9438207004', loanAmount: 50000, product: Product.HDFC },
      { name: 'Priya Nayak', acct: '9438207005', loanAmount: 80000, product: Product.OTHERS },
    ],
  },
];

// EMI ≈ 1/20th of the loan (e.g. ₹1,00,000 -> ₹5,000), repaid over the tenure.
const emiFor = (loanAmount: number) => Math.max(Math.round(loanAmount / 20 / 100) * 100, 500);

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  // Supervisor first, so the collectors can report to them.
  const supervisor = await prisma.user.upsert({
    where: { username: SUPERVISOR.username },
    update: { passwordHash, fullName: SUPERVISOR.fullName, role: Role.SUPERVISOR, supervisorId: null },
    create: {
      username: SUPERVISOR.username,
      passwordHash,
      fullName: SUPERVISOR.fullName,
      role: Role.SUPERVISOR,
    },
  });

  let customerCount = 0;
  let skipped = 0;

  for (const col of COLLECTORS) {
    const collector = await prisma.user.upsert({
      where: { username: col.username },
      update: {
        passwordHash,
        fullName: col.fullName,
        role: Role.COLLECTOR,
        supervisorId: supervisor.id,
      },
      create: {
        username: col.username,
        passwordHash,
        fullName: col.fullName,
        role: Role.COLLECTOR,
        supervisorId: supervisor.id,
      },
    });

    for (const cust of col.customers) {
      const existing = await prisma.customer.findUnique({
        where: { loanAccountNumber: cust.acct },
      });
      if (existing) {
        skipped++;
        continue;
      }
      await prisma.customer.create({
        data: {
          customerName: cust.name,
          mobileNumber: cust.acct,
          address: 'Cuttack, Odisha',
          loanAccountNumber: cust.acct,
          originalLoanAmount: cust.loanAmount,
          installmentAmount: emiFor(cust.loanAmount),
          tenureMonths: TENURE_MONTHS,
          product: cust.product,
          location: 'Cuttack',
          supervisorId: supervisor.id,
          collectorId: collector.id,
        },
      });
      customerCount++;
    }
  }

  console.log('Team ready (password: ' + PASSWORD + '):');
  console.log(`  Supervisor  ${SUPERVISOR.username.padEnd(14)} ${SUPERVISOR.fullName}`);
  for (const col of COLLECTORS) {
    console.log(
      `  Collector   ${col.username.padEnd(14)} ${col.fullName}  -> ${SUPERVISOR.fullName}`
    );
  }
  console.log(`  Customers created: ${customerCount} (skipped ${skipped} pre-existing)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
