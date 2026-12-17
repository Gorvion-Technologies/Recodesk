/**
 * Sample data seed for POC demos.
 *
 * Interpretation of the source spreadsheets:
 * - Each location (CHANDIKHOL, KEONJHAR, etc.) gets ONE Supervisor.
 * - Names listed in the spreadsheet's COLLECTOR NAME column become Collectors
 *   under that location's Supervisor (skipping obvious account-category rows
 *   like "TWH UPI", "BANKA BHAI UPI", "OFFICE LPL").
 * - For each Collector we create one or two representative Customers using
 *   the opening balance as the loan amount, so dashboards have realistic
 *   numbers without inventing fake people.
 * - Some Collections are added so pending recovery is meaningful.
 *
 * Run with:  npm run db:seed-sample
 *
 * Safe to re-run: it upserts users by username and skips customers whose
 * loan-account number already exists.
 */
import { PaymentMode, PrismaClient, Product, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

type CustomerSeed = {
  name: string;
  mobile: string;
  address: string;
  loanAmount: number;
  product: Product;
};

type CollectorSeed = {
  username: string;
  fullName: string;
  customers: CustomerSeed[];
};

type LocationSeed = {
  locationKey: string;
  supervisor: { username: string; fullName: string };
  collectors: CollectorSeed[];
};

function customer(
  name: string,
  mobile: string,
  address: string,
  loanAmount: number,
  product: Product = Product.OTHERS
): CustomerSeed {
  return { name, mobile, address, loanAmount, product };
}

// Demo EMI: ~1/20th of the loan, rounded to the nearest ₹100 (so a ₹1,00,000
// loan ≈ ₹5,000/month), repaid over a 24-month tenure.
const TENURE_MONTHS = 24;
function emiFor(loanAmount: number): number {
  return Math.max(Math.round(loanAmount / 20 / 100) * 100, 500);
}

const SEED: LocationSeed[] = [
  {
    locationKey: 'CHANDIKHOL',
    supervisor: { username: 'sup_chandikhol', fullName: 'Chandikhol Supervisor' },
    collectors: [
      {
        username: 'col_jitendra_nayak',
        fullName: 'Jitendra Nayak',
        customers: [
          customer('Rohit Mohanty', '9438201001', 'Chandikhol, Jajpur', 52307, Product.HDFC),
          customer('Subash Behera', '9438201002', 'Chandikhol, Jajpur', 30000, Product.HERO),
        ],
      },
      {
        username: 'col_padmanav_nayak',
        fullName: 'Padmanav Nayak',
        customers: [
          customer('Sanjay Pradhan', '9438201003', 'Chandikhol, Jajpur', 100000, Product.HDFC),
          customer('Kabita Sahoo', '9438201004', 'Chandikhol, Jajpur', 101590, Product.CWC),
        ],
      },
      {
        username: 'col_santosh_nayak',
        fullName: 'Santosh Nayak',
        customers: [
          customer('Prakash Das', '9438201005', 'Chandikhol, Jajpur', 60000, Product.HERO),
          customer('Madhusmita Mishra', '9438201006', 'Chandikhol, Jajpur', 56333, Product.HDFC),
        ],
      },
      {
        username: 'col_sekhar_ojha',
        fullName: 'Sekhar Ojha',
        customers: [
          customer('Bijay Kumar Rout', '9438201007', 'Chandikhol, Jajpur', 70000, Product.HDFC),
          customer('Smruti Pattnaik', '9438201008', 'Chandikhol, Jajpur', 57091, Product.OTHERS),
        ],
      },
      {
        username: 'col_tapan_rout',
        fullName: 'Tapan Rout',
        customers: [
          customer('Rabindra Naik', '9438201009', 'Chandikhol, Jajpur', 80000, Product.HERO),
          customer('Pratima Swain', '9438201010', 'Chandikhol, Jajpur', 76224, Product.CWC),
        ],
      },
    ],
  },
  {
    locationKey: 'KEONJHAR',
    supervisor: { username: 'sup_keonjhar', fullName: 'Keonjhar Supervisor' },
    collectors: [
      {
        username: 'col_madhusudan_barik',
        fullName: 'Madhusudan Barik',
        customers: [
          customer('Anil Mahapatra', '9438202001', 'Keonjhar', 80000, Product.HDFC),
          customer('Lipika Behera', '9438202002', 'Keonjhar', 76732, Product.HERO),
        ],
      },
      {
        username: 'col_rakesh_kumar_jena',
        fullName: 'Rakesh Kumar Jena',
        customers: [
          customer('Nirmal Sahu', '9438202003', 'Keonjhar', 120000, Product.CWC),
          customer('Sasmita Patra', '9438202004', 'Keonjhar', 107253, Product.HDFC),
        ],
      },
      {
        username: 'col_ripun_kumar_nayak',
        fullName: 'Ripun Kumar Nayak',
        customers: [
          customer('Dipak Hembram', '9438202005', 'Keonjhar', 110000, Product.HERO),
          customer('Mamata Munda', '9438202006', 'Keonjhar', 91335, Product.HDFC),
        ],
      },
      {
        username: 'col_saroj_sethy',
        fullName: 'Saroj Sethy',
        customers: [
          customer('Pravas Pradhan', '9438202007', 'Keonjhar', 90000, Product.CWC),
          customer('Anjali Sahoo', '9438202008', 'Keonjhar', 70270, Product.OTHERS),
        ],
      },
      {
        username: 'col_suryakanta_sahoo',
        fullName: 'Suryakanta Sahoo',
        customers: [
          customer('Hemant Soren', '9438202009', 'Keonjhar', 100000, Product.HDFC),
          customer('Sanjukta Mahanta', '9438202010', 'Keonjhar', 68745, Product.HERO),
        ],
      },
    ],
  },
  {
    locationKey: 'ROAD',
    supervisor: { username: 'sup_road', fullName: 'Road Supervisor' },
    collectors: [
      {
        username: 'col_atish',
        fullName: 'Atish Behera',
        customers: [
          customer('Rakesh Mishra', '9438203001', 'Jajpur Road', 37407, Product.HDFC),
        ],
      },
      {
        username: 'col_biswa_mallick',
        fullName: 'Biswa Mallick',
        customers: [
          customer('Niranjan Sahu', '9438203002', 'Jajpur Road', 30000, Product.HERO),
          customer('Pratap Nayak', '9438203003', 'Jajpur Road', 23650, Product.CWC),
        ],
      },
      {
        username: 'col_gopabandhu_pradhan',
        fullName: 'Gopabandhu Pradhan',
        customers: [
          customer('Sushil Pradhan', '9438203004', 'Jajpur Road', 100000, Product.HDFC),
          customer('Kumudini Das', '9438203005', 'Jajpur Road', 83696, Product.HERO),
        ],
      },
      {
        username: 'col_saroj_barik',
        fullName: 'Saroj Barik',
        customers: [
          customer('Manoj Sahoo', '9438203006', 'Jajpur Road', 80000, Product.CWC),
          customer('Smruti Lenka', '9438203007', 'Jajpur Road', 57257, Product.HDFC),
        ],
      },
      {
        username: 'col_sudhakar_jena',
        fullName: 'Sudhakar Jena',
        customers: [
          customer('Lalit Behera', '9438203008', 'Jajpur Road', 80000, Product.OTHERS),
          customer('Kabita Naik', '9438203009', 'Jajpur Road', 63229, Product.HERO),
        ],
      },
    ],
  },
  {
    locationKey: 'BHADRAK',
    supervisor: { username: 'sup_bhadrak', fullName: 'Bhadrak Supervisor' },
    collectors: [
      {
        username: 'col_biswanath_sutar',
        fullName: 'Biswanath Sutar',
        customers: [
          customer('Pankaj Sahoo', '9438204001', 'Bhadrak', 50660, Product.HDFC),
        ],
      },
      {
        username: 'col_suryakanta_suar',
        fullName: 'Suryakanta Suar',
        customers: [
          customer('Rajesh Kumar', '9438204002', 'Bhadrak', 39657, Product.HERO),
        ],
      },
      {
        username: 'col_suvendu_nayak',
        fullName: 'Suvendu Nayak',
        customers: [
          customer('Aparajita Rout', '9438204003', 'Bhadrak', 16500, Product.CWC),
        ],
      },
      {
        username: 'col_smruti_dash',
        fullName: 'Smruti Dash',
        customers: [
          customer('Bhabani Sahoo', '9438204004', 'Bhadrak', 40000, Product.HDFC),
          customer('Pradeep Behera', '9438204005', 'Bhadrak', 24954, Product.OTHERS),
        ],
      },
    ],
  },
  {
    locationKey: 'TOWN',
    supervisor: { username: 'sup_town', fullName: 'Town Supervisor' },
    collectors: [
      {
        username: 'col_himanshu_dash',
        fullName: 'Himanshu Dash',
        customers: [
          customer('Sourav Mishra', '9438205001', 'Jajpur Town', 120000, Product.HDFC),
          customer('Manisha Routray', '9438205002', 'Jajpur Town', 96418, Product.HERO),
        ],
      },
      {
        username: 'col_netrananda_nayak',
        fullName: 'Netrananda Nayak',
        customers: [
          customer('Bibhuti Bhushan', '9438205003', 'Jajpur Town', 60000, Product.CWC),
          customer('Snigdha Mohanty', '9438205004', 'Jajpur Town', 40943, Product.HDFC),
        ],
      },
      {
        username: 'col_rajanikant_acharya',
        fullName: 'Rajanikant Acharya',
        customers: [
          customer('Tapan Pradhan', '9438205005', 'Jajpur Town', 85689, Product.HERO),
        ],
      },
      {
        username: 'col_soumya_ranjan_das',
        fullName: 'Soumya Ranjan Das',
        customers: [
          customer('Akash Sahu', '9438205006', 'Jajpur Town', 60000, Product.HDFC),
          customer('Subhalaxmi Patra', '9438205007', 'Jajpur Town', 38514, Product.CWC),
        ],
      },
      {
        username: 'col_manoj_swain',
        fullName: 'Manoj Swain',
        customers: [
          customer('Kamala Behera', '9438205008', 'Jajpur Town', 110000, Product.HERO),
          customer('Debasis Nayak', '9438205009', 'Jajpur Town', 82120, Product.OTHERS),
        ],
      },
    ],
  },
  {
    locationKey: 'JAJPUR',
    supervisor: { username: 'sup_jajpur', fullName: 'Jajpur Supervisor' },
    collectors: [
      {
        username: 'col_sudhir_kumar_padhi',
        fullName: 'Sudhir Kumar Padhi',
        customers: [
          customer('Rajat Kumar Das', '9438206001', 'Jajpur', 150000, Product.HDFC),
          customer('Manjusha Sahoo', '9438206002', 'Jajpur', 134689, Product.CWC),
        ],
      },
      {
        username: 'col_rajesh_rout',
        fullName: 'Rajesh Rout',
        customers: [
          customer('Susmita Mohapatra', '9438206003', 'Jajpur', 76982, Product.HERO),
        ],
      },
      {
        username: 'col_pintu_bhai',
        fullName: 'Pintu Bhai',
        customers: [
          customer('Hari Charan Das', '9438206004', 'Jajpur', 200000, Product.HDFC),
          customer('Sailendra Pradhan', '9438206005', 'Jajpur', 176223, Product.HERO),
        ],
      },
    ],
  },
];

// Collections to make dashboards interesting. Each entry references a customer's
// loan-account number (we use mobile as the account number above for simplicity).
const COLLECTIONS: { mobileAsAcct: string; collectorUsername: string; amount: number; mode: PaymentMode; daysAgo: number }[] = [
  { mobileAsAcct: '9438201001', collectorUsername: 'col_jitendra_nayak', amount: 3359, mode: PaymentMode.CASH, daysAgo: 5 },
  { mobileAsAcct: '9438201001', collectorUsername: 'col_jitendra_nayak', amount: 4539, mode: PaymentMode.UPI, daysAgo: 2 },
  { mobileAsAcct: '9438201003', collectorUsername: 'col_padmanav_nayak', amount: 12000, mode: PaymentMode.CASH, daysAgo: 1 },
  { mobileAsAcct: '9438201005', collectorUsername: 'col_santosh_nayak', amount: 7994, mode: PaymentMode.UPI, daysAgo: 0 },
  { mobileAsAcct: '9438202001', collectorUsername: 'col_madhusudan_barik', amount: 15000, mode: PaymentMode.CASH, daysAgo: 3 },
  { mobileAsAcct: '9438202003', collectorUsername: 'col_rakesh_kumar_jena', amount: 20942, mode: PaymentMode.UPI, daysAgo: 0 },
  { mobileAsAcct: '9438202005', collectorUsername: 'col_ripun_kumar_nayak', amount: 14757, mode: PaymentMode.CASH, daysAgo: 4 },
  { mobileAsAcct: '9438202007', collectorUsername: 'col_saroj_sethy', amount: 26637, mode: PaymentMode.UPI, daysAgo: 6 },
  { mobileAsAcct: '9438203004', collectorUsername: 'col_gopabandhu_pradhan', amount: 10497, mode: PaymentMode.CASH, daysAgo: 1 },
  { mobileAsAcct: '9438203006', collectorUsername: 'col_saroj_barik', amount: 12500, mode: PaymentMode.UPI, daysAgo: 0 },
  { mobileAsAcct: '9438203008', collectorUsername: 'col_sudhakar_jena', amount: 8841, mode: PaymentMode.CASH, daysAgo: 7 },
  { mobileAsAcct: '9438204001', collectorUsername: 'col_biswanath_sutar', amount: 22738, mode: PaymentMode.UPI, daysAgo: 0 },
  { mobileAsAcct: '9438204002', collectorUsername: 'col_suryakanta_suar', amount: 8755, mode: PaymentMode.CASH, daysAgo: 2 },
  { mobileAsAcct: '9438205001', collectorUsername: 'col_himanshu_dash', amount: 30012, mode: PaymentMode.UPI, daysAgo: 1 },
  { mobileAsAcct: '9438205003', collectorUsername: 'col_netrananda_nayak', amount: 13012, mode: PaymentMode.CASH, daysAgo: 0 },
  { mobileAsAcct: '9438205006', collectorUsername: 'col_soumya_ranjan_das', amount: 26036, mode: PaymentMode.UPI, daysAgo: 3 },
  { mobileAsAcct: '9438205008', collectorUsername: 'col_manoj_swain', amount: 26967, mode: PaymentMode.CASH, daysAgo: 5 },
  { mobileAsAcct: '9438206001', collectorUsername: 'col_sudhir_kumar_padhi', amount: 22652, mode: PaymentMode.UPI, daysAgo: 0 },
  { mobileAsAcct: '9438206004', collectorUsername: 'col_pintu_bhai', amount: 27742, mode: PaymentMode.CASH, daysAgo: 1 },
  { mobileAsAcct: '9438206004', collectorUsername: 'col_pintu_bhai', amount: 15722, mode: PaymentMode.UPI, daysAgo: 4 },
];

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  // Make sure base admin exists (matches default seed)
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      passwordHash,
      fullName: 'System Admin',
      role: Role.ADMIN,
    },
  });

  let supervisorCount = 0;
  let collectorCount = 0;
  let customerCount = 0;
  let skippedCustomers = 0;

  for (const loc of SEED) {
    const supervisor = await prisma.user.upsert({
      where: { username: loc.supervisor.username },
      update: { fullName: loc.supervisor.fullName },
      create: {
        username: loc.supervisor.username,
        passwordHash,
        fullName: loc.supervisor.fullName,
        role: Role.SUPERVISOR,
      },
    });
    supervisorCount++;

    for (const col of loc.collectors) {
      const collector = await prisma.user.upsert({
        where: { username: col.username },
        update: { fullName: col.fullName, supervisorId: supervisor.id },
        create: {
          username: col.username,
          passwordHash,
          fullName: col.fullName,
          role: Role.COLLECTOR,
          supervisorId: supervisor.id,
        },
      });
      collectorCount++;

      for (const cust of col.customers) {
        const existing = await prisma.customer.findUnique({
          where: { loanAccountNumber: cust.mobile },
        });
        if (existing) {
          // Backfill product + location + EMI on already-seeded customers (from older seed runs).
          await prisma.customer.update({
            where: { id: existing.id },
            data: {
              product: cust.product,
              location: loc.locationKey,
              installmentAmount: emiFor(cust.loanAmount),
              tenureMonths: TENURE_MONTHS,
            },
          });
          skippedCustomers++;
          continue;
        }
        await prisma.customer.create({
          data: {
            customerName: cust.name,
            mobileNumber: cust.mobile,
            address: cust.address,
            loanAccountNumber: cust.mobile,
            originalLoanAmount: cust.loanAmount,
            installmentAmount: emiFor(cust.loanAmount),
            tenureMonths: TENURE_MONTHS,
            product: cust.product,
            location: loc.locationKey,
            supervisorId: supervisor.id,
            collectorId: collector.id,
          },
        });
        customerCount++;
      }
    }
  }

  // Collections (only if customer + collector both exist, and skip if amount would exceed pending)
  let collectionCount = 0;
  for (const c of COLLECTIONS) {
    const customer = await prisma.customer.findUnique({
      where: { loanAccountNumber: c.mobileAsAcct },
      include: { collections: { select: { amount: true } } },
    });
    const collector = await prisma.user.findUnique({ where: { username: c.collectorUsername } });
    if (!customer || !collector) continue;

    const collected = customer.collections.reduce((s, x) => s + Number(x.amount), 0);
    const pending = Number(customer.originalLoanAmount) - collected;
    if (c.amount > pending) continue;

    const collectedAt = new Date();
    collectedAt.setDate(collectedAt.getDate() - c.daysAgo);

    await prisma.collection.create({
      data: {
        customerId: customer.id,
        collectedById: collector.id,
        amount: c.amount,
        paymentMode: c.mode,
        collectedAt,
        remarks: 'Seeded sample collection',
      },
    });
    collectionCount++;
  }

  console.log(`Seeded sample data:`);
  console.log(`  Supervisors: ${supervisorCount}`);
  console.log(`  Collectors:  ${collectorCount}`);
  console.log(`  Customers:   ${customerCount} (skipped ${skippedCustomers} pre-existing)`);
  console.log(`  Collections: ${collectionCount}`);
  console.log(`Login as any seeded user with password: password123`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
