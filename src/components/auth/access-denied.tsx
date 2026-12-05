import Link from "next/link";

export function AccessDenied({
  title = "Access denied",
  message,
}: {
  title?: string;
  message: string;
}) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl tracking-wide text-pitch-950">
        {title}
      </h2>
      <p className="max-w-xl text-sm text-pitch-800">{message}</p>
      <p className="text-sm text-pitch-600">
        <Link
          href="/l/dream-league/dashboard"
          className="underline hover:text-pitch-900"
        >
          Back to dashboard
        </Link>
        {" · "}
        <Link href="/login" className="underline hover:text-pitch-900">
          Sign in
        </Link>
      </p>
    </div>
  );
}
