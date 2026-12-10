import type { Metadata } from "next";
import { Builder } from "./Builder";

export const metadata: Metadata = { title: "Design your card" };

export default function DesignPage() {
  return <Builder />;
}
