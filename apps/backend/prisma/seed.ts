import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      passwordHash,
      fullName: 'System Admin',
      role: Role.ADMIN,
    },
  });

  const supervisor = await prisma.user.upsert({
    where: { username: 'supervisor1' },
    update: {},
    create: {
      username: 'supervisor1',
      passwordHash,
      fullName: 'Supervisor One',
      role: Role.SUPERVISOR,
    },
  });

  const collector = await prisma.user.upsert({
    where: { username: 'collector1' },
    update: {},
    create: {
      username: 'collector1',
      passwordHash,
      fullName: 'Collector One',
      role: Role.COLLECTOR,
      supervisorId: supervisor.id,
    },
  });

  console.log('Seeded users:');
  console.log({ admin: admin.username, supervisor: supervisor.username, collector: collector.username });
  console.log('Default password for all: password123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
