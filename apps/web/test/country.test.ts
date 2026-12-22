import { describe, expect, test } from "bun:test";
import { countryFromHeaders } from "../lib/country";

const ENV = { COUNTRY_HEADER: "cf-ipcountry" };
const from = (value: string | null, env: Record<string, string | undefined> = ENV) =>
  countryFromHeaders(new Headers(value === null ? {} : { "cf-ipcountry": value }), env);

describe("countryFromHeaders", () => {
  test("reads the two letters from the header COUNTRY_HEADER names", () => {
    expect(from("CA")).toBe("CA");
    expect(from("ca")).toBe("CA");
    expect(from(" GB ")).toBe("GB");
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "US" }), { COUNTRY_HEADER: " X-Vercel-IP-Country " })).toBe("US");
  });

  test("a missing header is no country", () => {
    expect(from(null)).toBeNull();
  });

  test("Cloudflare's XX (unknown) and T1 (Tor) are no country, so they pay the USD price", () => {
    expect(from("XX")).toBeNull();
    expect(from("T1")).toBeNull();
  });

  test.each(["", "CAN", "C", "C4", "C A", "<script>"])("%j is not a country", (value) => {
    expect(from(value)).toBeNull();
  });

  test("with COUNTRY_HEADER unset or blank, no header is read, even one that holds CA", () => {
    expect(from("CA", {})).toBeNull();
    expect(from("CA", { COUNTRY_HEADER: "  " })).toBeNull();
  });

  test("a COUNTRY_HEADER that is not one header name is refused, as TRUSTED_IP_HEADER is", () => {
    expect(() => from("CA", { COUNTRY_HEADER: "cf-ipcountry, x-other" })).toThrow(/COUNTRY_HEADER/);
  });
});
