import type { Metadata } from "next";
import { ForgotPassword } from "../../components/PasswordReset";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function Page() {
  return (
    <main className="page auth">
      <ForgotPassword />
    </main>
  );
}
