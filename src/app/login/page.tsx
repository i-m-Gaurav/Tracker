import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="mx-auto mt-[12vh] max-w-sm">
      <h1 className="text-4xl font-semibold">Enter your passcode</h1>
      <p className="mt-2 text-muted">This tracker is private.</p>
      <LoginForm />
    </div>
  );
}
