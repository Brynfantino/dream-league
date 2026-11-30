import Link from "next/link";

export default function CommissionerConsolePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Commissioner Console
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          League operations hub (PRD §13). Cup competition structure — including
          weekend dates — is owned by Platform Administration. Commissioners
          participate within that structure.
        </p>
      </header>

      <ul className="space-y-3 text-sm text-pitch-800">
        <li className="rounded-sm border border-pitch-300 bg-pitch-50/60 px-4 py-3">
          Pending Transfers — stub
        </li>
        <li className="rounded-sm border border-pitch-300 bg-pitch-50/60 px-4 py-3">
          Goal Updates — stub
        </li>
        <li className="rounded-sm border border-pitch-300 bg-pitch-50/60 px-4 py-3">
          Goalkeeper Updates — stub
        </li>
        <li className="rounded-sm border border-pitch-400 bg-white/80 px-4 py-4">
          <p className="font-medium text-pitch-950">Cup Centre</p>
          <p className="mt-1 text-pitch-700">
            View the living bracket and platform cup weekends. Calendar dates
            are set under{" "}
            <Link
              href="/platform-administration"
              className="font-medium text-pitch-950 underline underline-offset-2 hover:text-pitch-800"
            >
              Platform Administration
            </Link>
            . Use Preview competition on Cup Centre to review the bracket
            without auth.
          </p>
          <Link
            href="/cup-centre"
            className="mt-3 inline-block rounded-sm border border-pitch-800 bg-pitch-900 px-3 py-1.5 text-[#f3e2c0] hover:bg-pitch-800"
          >
            Open Cup Centre
          </Link>
        </li>
        <li className="rounded-sm border border-pitch-300 bg-pitch-50/60 px-4 py-3">
          Season Administration — stub
        </li>
      </ul>
    </div>
  );
}
