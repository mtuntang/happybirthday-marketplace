// Let the site at BETTER_AUTH_URL upload to the bucket from a browser, and check that the bucket agrees.
//   bun run storage:cors           only checks
//   bun run storage:cors --set     replaces the bucket's CORS rules, then checks
import { allowSite, refusedMethods, siteRule, storageConfigFromEnv } from "../packages/storage/src";

const site = process.env.BETTER_AUTH_URL;
if (!site) throw new Error("needs BETTER_AUTH_URL, the address of the site");
const config = storageConfigFromEnv();

if (process.argv.includes("--set")) {
  try {
    await allowSite(config, site);
  } catch (e) {
    console.error(`The bucket did not take the rule: ${e instanceof Error ? e.message : e}`);
    console.error(`Add it in the bucket's settings instead:\n${JSON.stringify([siteRule(site)], null, 2)}`);
    process.exit(1);
  }
}

let refused = await refusedMethods(config, site);
for (let i = 0; i < 6 && refused.length && process.argv.includes("--set"); i++) {
  await Bun.sleep(5000); // R2 can take up to 30 seconds to apply a rule
  refused = await refusedMethods(config, site);
}
if (refused.length) {
  console.error(`${new URL(site).origin} may not use the bucket "${config.bucket}" from a browser: ${refused.join(" and ")} refused. Run: bun run storage:cors --set`);
  process.exit(1);
}
console.log(`${new URL(site).origin} may upload to and read from the bucket "${config.bucket}".`);
