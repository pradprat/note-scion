import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { hasSession } from "@/lib/auth";
import { safeNext } from "@/lib/origin";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function NotesLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  if (await hasSession()) redirect(safeNext(next));

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="w-full max-w-xs -translate-y-[6vh]">
        <div className="mb-3 flex items-center gap-2">
          <Logo size={24} />
          <span className="text-sm font-medium text-muted-foreground">note-scion</span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Notes</h1>
        <p className="mb-8 mt-2 text-sm text-muted-foreground">A private desk for you and Claude. Sign in to open your pages.</p>
        <LoginForm next={next ?? "/"} error={error} />
      </div>
    </main>
  );
}
