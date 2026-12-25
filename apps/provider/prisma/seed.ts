import { createPrismaClient } from '../src/config/database';
import { loadEnv } from '../src/config/env';

const customers = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    firstName: 'Asha',
    lastName: 'Rao',
    email: 'asha.rao@example.com',
    phoneNumber: '+91 98765 43210',
    companyName: 'Example Industries',
    address: '12 Residency Road',
    city: 'Bengaluru',
    country: 'India',
    status: 'ACTIVE',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    firstName: 'Liam',
    lastName: 'Murphy',
    email: 'liam.murphy@example.com',
    phoneNumber: '+353 1 555 0100',
    companyName: 'Sample Logistics',
    address: '4 Harbour Street',
    city: 'Dublin',
    country: 'Ireland',
    status: 'ACTIVE',
  },
  {
    // Only the mandatory fields, to show how absent optional values are returned.
    id: '33333333-3333-4333-8333-333333333333',
    firstName: 'Mei',
    lastName: 'Tan',
    email: 'mei.tan@example.com',
    phoneNumber: '+65 5550 0100',
    status: 'INACTIVE',
  },
];

/** Seeds an empty database only, so restarting the dev server never undoes your edits. */
async function seed(): Promise<void> {
  const prisma = createPrismaClient(loadEnv().DATABASE_URL);
  try {
    if ((await prisma.customer.count()) > 0) {
      console.log('Database already has customers; nothing seeded.');
      return;
    }
    await prisma.customer.createMany({ data: customers });
    console.log(`Seeded ${customers.length} customers.`);
  } finally {
    await prisma.$disconnect();
  }
}

void seed();
