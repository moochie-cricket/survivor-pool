import { Flame } from "lucide-react";

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Flame className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Survivor Pool
          </h1>
          <p className="text-sm text-slate-600">
            This pool uses passwordless One-Tap Magic Links. Open the link from
            your weekly email or ask the commissioner for a fresh link.
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 p-3 text-left text-xs text-slate-500">
          <p className="font-semibold text-slate-700">Local Dev Shortcut:</p>
          <p className="mt-1 font-mono">
            npx tsx scripts\mint-magic-link.ts &lt;email&gt;
          </p>
        </div>
      </div>
    </div>
  );
}