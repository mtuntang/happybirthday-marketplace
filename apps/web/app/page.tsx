import { priceFor } from "@hbm/spec";
import { headers } from "next/headers";
import { Overworld } from "../components/Overworld";
import { countryFromHeaders } from "../lib/country";

export default async function Landing() {
  return <Overworld price={priceFor(countryFromHeaders(await headers(), process.env))} />;
}
