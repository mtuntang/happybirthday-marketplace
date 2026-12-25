import { priceFor } from "@hbm/spec";
import { headers } from "next/headers";
import { Overworld } from "../components/Overworld";
import { countryFromHeaders } from "../lib/country";
import { scriptsFor } from "../lib/engine";
import { defaultPicks } from "./design/draft";

const START_DEMO_BEFORE_REACT = `const demos = () => [...document.querySelectorAll("iframe[data-payload]")];
const start = (demo) => demo.contentWindow.postMessage({ type: "hb:spec", spec: JSON.parse(demo.dataset.payload) }, location.origin);
addEventListener("message", (e) => {
  if (e.origin === location.origin && e.data?.type === "hb:ready") demos().filter((demo) => demo.contentWindow === e.source).forEach(start);
});
demos().forEach(start);`;

export default async function Landing() {
  return (
    <>
      {scriptsFor(defaultPicks()).map((src) => (
        <link key={src} rel="preload" as="script" href={src} />
      ))}
      <script type="module" dangerouslySetInnerHTML={{ __html: START_DEMO_BEFORE_REACT }} />
      <Overworld price={priceFor(countryFromHeaders(await headers(), process.env))} />
    </>
  );
}
