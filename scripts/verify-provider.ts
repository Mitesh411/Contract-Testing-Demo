import { loadEnvironment, runScript } from './lib/environment';
import { verifyAndReport } from './lib/provider-verification';

runScript(async () => {
  loadEnvironment();
  const passed = await verifyAndReport('provider-verification', 'Provider contract verification', {
    // Without a broker, the contract in contracts/pacts is used.
    useBroker: Boolean(process.env['PACT_BROKER_BASE_URL']),
  });
  if (!passed) process.exitCode = 1;
});
