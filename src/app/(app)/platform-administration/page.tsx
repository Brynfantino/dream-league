import { PlatformCupWeekendsPanel } from "@/components/platform/platform-cup-weekends-panel";
import { createClient } from "@/lib/supabase/server";

export default async function PlatformAdministrationPage() {
  const supabase = await createClient();

  let seasonName = "Active season";
  let weekends: {
    id: string;
    label: string;
    starts_on: string;
    ends_on: string;
    sort_order: number;
  }[] = [];
  let loadNote: string | null = null;

  if (!supabase) {
    loadNote =
      "Supabase is not configured. Cup weekend saves will be unavailable until the database is connected.";
  } else {
    const { data: seasonRaw } = await supabase
      .from("seasons")
      .select("id, name")
      .eq("is_active", true)
      .maybeSingle();
    const season = seasonRaw as { id: string; name: string } | null;
    if (season) {
      seasonName = season.name;
      const { data: weekendsRaw, error } = await supabase
        .from("platform_cup_weekends")
        .select("id, label, starts_on, ends_on, sort_order")
        .eq("season_id", season.id)
        .order("sort_order");
      if (error) {
        loadNote = `Could not load platform cup weekends: ${error.message}`;
      } else {
        weekends = (weekendsRaw ?? []) as typeof weekends;
      }
    } else {
      loadNote = "No active season found.";
    }
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Platform Administration
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Competition structure for Dream League. The platform owns cup
          weekends and related calendar settings; commissioners participate
          within that structure.
        </p>
      </header>

      {loadNote ? (
        <p className="rounded-sm border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {loadNote}
        </p>
      ) : null}

      <PlatformCupWeekendsPanel
        seasonName={seasonName}
        initialWeekends={weekends}
      />
    </div>
  );
}
