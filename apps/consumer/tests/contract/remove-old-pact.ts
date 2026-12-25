import { rmSync } from 'node:fs';
import path from 'node:path';

/** Pact merges into an existing file, which would keep interactions that no test defines now. */
export default function removeOldPact(): void {
  const pacts = path.resolve(__dirname, '../../../../contracts/pacts');
  rmSync(path.join(pacts, 'customer-consumer-customer-provider.json'), { force: true });
}
