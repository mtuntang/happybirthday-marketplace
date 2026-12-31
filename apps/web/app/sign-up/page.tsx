import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "../../components/AuthForm";
import { currentUser } from "../../lib/session";
import { safeNext } from "../../lib/redirect";
import { isPayNext } from "../design/payResume";

export const metadata: Metadata = { title: "Create your account" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <main className="page auth">
      <AuthForm mode="sign-up" next={next} paying={isPayNext(next)} />
    </main>
  );
}
