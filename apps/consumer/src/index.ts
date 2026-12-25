import { randomUUID } from 'node:crypto';
import { CustomerApiClient } from './clients/customer-api.client';
import { CustomerDirectoryService } from './services/customer-directory.service';

/** Walks one customer through its life cycle against a running provider. */
async function main(): Promise<void> {
  const baseUrl = process.env['PROVIDER_BASE_URL'] ?? 'http://localhost:3000';
  const directory = new CustomerDirectoryService(new CustomerApiClient(baseUrl));
  console.log(`Using provider at ${baseUrl}\n`);

  const created = await directory.register({
    firstName: 'Noor',
    lastName: 'Haddad',
    email: `noor.${randomUUID()}@example.com`,
    phoneNumber: '+971 4 555 0100',
    companyName: 'Sample Trading',
    city: 'Dubai',
    country: 'United Arab Emirates',
  });
  console.log('Registered: ', created);

  try {
    const matches = await directory.find(created.email);
    console.log(`Search:      ${matches.length} match`);
    console.log(`Deactivated: active=${(await directory.deactivate(created.id)).active}`);
  } finally {
    await directory.remove(created.id);
  }
  const afterRemoval = await directory.lookUp(created.id);
  console.log(`Removed:     lookup returns ${afterRemoval ? 'a customer' : 'nothing'}`);
}

main().catch((error: unknown) => {
  console.error('Consumer failed:', error);
  process.exitCode = 1;
});
