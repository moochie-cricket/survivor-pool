import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";

// Load .env.local without extra dependencies
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error("Could not find .env.local in project root.");
  }
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Works with any number of users — edit or add more players anytime
const SEED_USERS = [
  { email: "sphayd2@gmail.com", displayName: "Spencer", role: "admin" as const },
  { email: "alex@example.com", displayName: "Alex", role: "player" as const },
];

const CASTAWAYS = [
  // Tribe 0: Kalo (6)
  { name: "Maya", lastName: "Lin", tribeIdx: 0 },
  { name: "Devon", lastName: "Brooks", tribeIdx: 0 },
  { name: "Priya", lastName: "Patel", tribeIdx: 0 },
  { name: "Caleb", lastName: "Vance", tribeIdx: 0 },
  { name: "Hannah", lastName: "Cho", tribeIdx: 0 },
  { name: "Marcus", lastName: "Reed", tribeIdx: 0 },
  // Tribe 1: Tula (6)
  { name: "Elena", lastName: "Rivas", tribeIdx: 1 },
  { name: "Noah", lastName: "Keller", tribeIdx: 1 },
  { name: "Tessa", lastName: "Grant", tribeIdx: 1 },
  { name: "Omar", lastName: "Farooq", tribeIdx: 1 },
  { name: "Claire", lastName: "Bennett", tribeIdx: 1 },
  { name: "Gavin", lastName: "Price", tribeIdx: 1 }, // Medevac Ep 2
  // Tribe 2: Vesi (6)
  { name: "Sienna", lastName: "Cruz", tribeIdx: 2 },
  { name: "Liam", lastName: "Walsh", tribeIdx: 2 },
  { name: "Zoe", lastName: "Kim", tribeIdx: 2 },
  { name: "Dante", lastName: "Cole", tribeIdx: 2 },
  { name: "Ruby", lastName: "Shaw", tribeIdx: 2 },
  { name: "Owen", lastName: "Hart", tribeIdx: 2 }, // Voted out Ep 1
];

async function getOrCreateUser(
  email: string,
  displayName: string,
  role: "admin" | "player"
) {
  const { data: listed, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  let userId = listed.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  )?.id;

  if (!userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const { error: profErr } = await supabase
    .from("profiles")
    .upsert(
      { id: userId, email, display_name: displayName, role },
      { onConflict: "id" }
    );
  if (profErr) throw profErr;

  return { id: userId, email, displayName, role };
}

async function main() {
  console.log("Seeding Survivor Pool test data...");

  const { data: existing } = await supabase
    .from("seasons")
    .select("id")
    .eq("short_code", "S50-DEMO")
    .maybeSingle();

  if (existing) {
    if (process.argv.includes("--reset")) {
      console.log("Resetting existing S50-DEMO season...");
      const { error: delErr } = await supabase
        .from("seasons")
        .delete()
        .eq("id", existing.id);
      if (delErr) throw delErr;
    } else {
      console.log(
        "Demo season S50-DEMO already exists. Run with --reset to recreate it."
      );
      return;
    }
  }

  // 1. Users & Profiles
  const users = [];
  for (const u of SEED_USERS) {
    users.push(await getOrCreateUser(u.email, u.displayName, u.role));
  }
  const [spencer] = users;
  console.log(`Ready: ${users.length} users (${spencer.email} = admin)`);

  // 2. Active Season
  const { data: season, error: seasonErr } = await supabase
    .from("seasons")
    .insert({
      name: "Survivor 50 (Demo Season)",
      short_code: "S50-DEMO",
      is_active: true,
      cadence_preset: "weekly",
      ep1_miss_policy: "auto_generate",
      returnee_policy: "reopen_slot",
      timezone: "America/Chicago",
    })
    .select()
    .single();
  if (seasonErr) throw seasonErr;

  // 3. Season Membership Prefs
  const { error: prefsErr } = await supabase.from("user_season_prefs").insert(
    users.map((u) => ({
      user_id: u.id,
      season_id: season.id,
      is_active: true,
      spoiler_shield_enabled: false,
      revealed_through_episode: 2,
      email_reminders_enabled: true,
    }))
  );
  if (prefsErr) throw prefsErr;

  // 4. Slot Multipliers (Slot #1 = 2.50x down to Slot #18 = 0.80x)
  const weights = Array.from({ length: 18 }, (_, i) => ({
    season_id: season.id,
    slot_number: i + 1,
    multiplier: Number((2.5 - i * 0.1).toFixed(2)),
  }));
  const { error: weightErr } = await supabase
    .from("season_slot_weights")
    .insert(weights);
  if (weightErr) throw weightErr;

  // 5. Episodes (Ep 1 & Ep 2 scored; Ep 3 open for picks)
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const { data: episodes, error: epErr } = await supabase
    .from("episodes")
    .insert([
      {
        season_id: season.id,
        episode_number: 1,
        title: "The Marooning",
        lock_at: new Date(now - 14 * day).toISOString(),
        status: "scored",
        edits_enabled: true,
        scored_at: new Date(now - 13 * day).toISOString(),
      },
      {
        season_id: season.id,
        episode_number: 2,
        title: "Blindside Season",
        lock_at: new Date(now - 7 * day).toISOString(),
        status: "scored",
        edits_enabled: true,
        scored_at: new Date(now - 6 * day).toISOString(),
      },
      {
        season_id: season.id,
        episode_number: 3,
        title: "No One Is Safe",
        lock_at: new Date(now + 5 * day).toISOString(),
        status: "open",
        edits_enabled: true,
      },
    ])
    .select()
    .order("episode_number");
  if (epErr) throw epErr;
  const [ep1, ep2, ep3] = episodes;

  // 6. Tribes
  const { data: tribes, error: tribeErr } = await supabase
    .from("tribes")
    .insert([
      {
        season_id: season.id,
        name: "Kalo",
        color_hex: "#E11D48",
        status: "active",
        created_episode_number: 1,
      },
      {
        season_id: season.id,
        name: "Tula",
        color_hex: "#2563EB",
        status: "active",
        created_episode_number: 1,
      },
      {
        season_id: season.id,
        name: "Vesi",
        color_hex: "#D97706",
        status: "active",
        created_episode_number: 1,
      },
    ])
    .select();
  if (tribeErr) throw tribeErr;
  const tribeByName = Object.fromEntries(tribes.map((t) => [t.name, t]));
  const orderedTribes = [
    tribeByName["Kalo"],
    tribeByName["Tula"],
    tribeByName["Vesi"],
  ];

  // 7. Castaways
  const { data: castaways, error: castErr } = await supabase
    .from("castaways")
    .insert(
      CASTAWAYS.map((c) => ({
        season_id: season.id,
        name: c.name,
        last_name: c.lastName,
      }))
    )
    .select();
  if (castErr) throw castErr;

  const castawayByName = Object.fromEntries(castaways.map((c) => [c.name, c]));
  const orderedCastaways = CASTAWAYS.map((c) => ({
    ...castawayByName[c.name],
    tribeId: orderedTribes[c.tribeIdx].id,
  }));

  const owen = castawayByName["Owen"];   // Booted Ep 1
  const gavin = castawayByName["Gavin"]; // Medevac Ep 2

  // 8. Episode-Scoped Tribe Memberships
  const memberships = [
    ...orderedCastaways.map((c) => ({
      episode_id: ep1.id,
      tribe_id: c.tribeId,
      castaway_id: c.id,
    })),
    ...orderedCastaways
      .filter((c) => c.id !== owen.id)
      .map((c) => ({
        episode_id: ep2.id,
        tribe_id: c.tribeId,
        castaway_id: c.id,
      })),
    ...orderedCastaways
      .filter((c) => c.id !== owen.id && c.id !== gavin.id)
      .map((c) => ({
        episode_id: ep3.id,
        tribe_id: c.tribeId,
        castaway_id: c.id,
      })),
  ];
  const { error: memErr } = await supabase
    .from("tribe_memberships")
    .insert(memberships);
  if (memErr) throw memErr;

  // 9. Scoring Rubric
  const { data: rubric, error: rubErr } = await supabase
    .from("scoring_rubric")
    .insert([
      {
        season_id: season.id,
        label: "Tribe Immunity Win",
        default_points: 3,
        scope: "tribe",
        category: "challenge",
        sort_order: 1,
      },
      {
        season_id: season.id,
        label: "Tribe Reward Win",
        default_points: 2,
        scope: "tribe",
        category: "challenge",
        sort_order: 2,
      },
      {
        season_id: season.id,
        label: "Survived Episode",
        default_points: 2,
        scope: "individual",
        category: "survival",
        sort_order: 3,
      },
      {
        season_id: season.id,
        label: "Hidden Immunity Idol Found",
        default_points: 5,
        scope: "individual",
        category: "twist",
        sort_order: 4,
      },
      {
        season_id: season.id,
        label: "Individual Immunity Win",
        default_points: 5,
        scope: "individual",
        category: "challenge",
        sort_order: 5,
      },
    ])
    .select();
  if (rubErr) throw rubErr;
  const rubricByLabel = Object.fromEntries(rubric.map((r) => [r.label, r]));

  // 10. Episode 1 Lineups (Dynamic for any number of users)
  const ids = orderedCastaways.map((c) => c.id);
  const rotate = (arr: string[], shift: number) => [
    ...arr.slice(shift),
    ...arr.slice(0, shift),
  ];

  const ep1Boards = users.map((user, idx) => {
    let order: string[];
    if (idx === 0) order = ids;                       // Owen in Slot #18, Gavin in Slot #12
    else if (idx === 1) order = [...ids].reverse();   // Owen in Slot #1, Gavin in Slot #7
    else order = rotate(ids, (idx * 5) % ids.length);
    return { user, order };
  });

  for (const board of ep1Boards) {
    const { data: lineup, error: lErr } = await supabase
      .from("episode_lineups")
      .insert({ episode_id: ep1.id, user_id: board.user.id, source: "web" })
      .select()
      .single();
    if (lErr) throw lErr;

    const { error: sErr } = await supabase.from("episode_lineup_slots").insert(
      board.order.map((castawayId, idx) => ({
        lineup_id: lineup.id,
        slot_number: idx + 1,
        castaway_id: castawayId,
      }))
    );
    if (sErr) throw sErr;
  }

  // 11. Score Events (Ep 1 & Ep 2)
  const ep1Survivors = orderedCastaways.filter((c) => c.id !== owen.id);
  const ep2Survivors = ep1Survivors.filter((c) => c.id !== gavin.id);

  const scoreEvents = [
    // Ep 1: Kalo & Tula win Immunity
    {
      season_id: season.id,
      episode_id: ep1.id,
      rubric_id: rubricByLabel["Tribe Immunity Win"].id,
      category: "challenge",
      target_type: "tribe",
      target_id: tribeByName["Kalo"].id,
      points: 3,
      label: "Tribe Immunity Win (Kalo)",
      created_by: spencer.id,
    },
    {
      season_id: season.id,
      episode_id: ep1.id,
      rubric_id: rubricByLabel["Tribe Immunity Win"].id,
      category: "challenge",
      target_type: "tribe",
      target_id: tribeByName["Tula"].id,
      points: 3,
      label: "Tribe Immunity Win (Tula)",
      created_by: spencer.id,
    },
    // Ep 1: Maya finds an idol
    {
      season_id: season.id,
      episode_id: ep1.id,
      rubric_id: rubricByLabel["Hidden Immunity Idol Found"].id,
      category: "twist",
      target_type: "castaway",
      target_id: castawayByName["Maya"].id,
      points: 5,
      label: "Idol Found (Maya)",
      created_by: spencer.id,
    },
    // Ep 1: Survived Episode for 17 survivors
    ...ep1Survivors.map((c) => ({
      season_id: season.id,
      episode_id: ep1.id,
      rubric_id: rubricByLabel["Survived Episode"].id,
      category: "survival",
      target_type: "castaway",
      target_id: c.id,
      points: 2,
      label: "Survived Ep 1",
      created_by: spencer.id,
    })),

    // Ep 2: Kalo wins Immunity (Marcus sits out -> excluded_castaway_ids test)
    {
      season_id: season.id,
      episode_id: ep2.id,
      rubric_id: rubricByLabel["Tribe Immunity Win"].id,
      category: "challenge",
      target_type: "tribe",
      target_id: tribeByName["Kalo"].id,
      points: 3,
      excluded_castaway_ids: [castawayByName["Marcus"].id],
      label: "Tribe Immunity Win (Kalo, Marcus sat out)",
      created_by: spencer.id,
    },
    // Ep 2: Vesi wins Reward
    {
      season_id: season.id,
      episode_id: ep2.id,
      rubric_id: rubricByLabel["Tribe Reward Win"].id,
      category: "challenge",
      target_type: "tribe",
      target_id: tribeByName["Vesi"].id,
      points: 2,
      label: "Tribe Reward Win (Vesi)",
      created_by: spencer.id,
    },
    // Ep 2: Survived Episode for 16 survivors
    ...ep2Survivors.map((c) => ({
      season_id: season.id,
      episode_id: ep2.id,
      rubric_id: rubricByLabel["Survived Episode"].id,
      category: "survival",
      target_type: "castaway",
      target_id: c.id,
      points: 2,
      label: "Survived Ep 2",
      created_by: spencer.id,
    })),
  ];

  const normalizedScoreEvents = scoreEvents.map((ev) => ({
    excluded_castaway_ids: [] as string[],
    ...ev,
  }));

  const { error: evErr } = await supabase
    .from("score_events")
    .insert(normalizedScoreEvents);
  if (evErr) throw evErr;

  // 12. Exits (Triggers permanent slot lockouts starting next episode)
  const { error: exitErr } = await supabase.from("castaway_exits").insert([
    {
      season_id: season.id,
      episode_id: ep1.id,
      castaway_id: owen.id,
      exit_type: "voted_out",
      exit_order: 1,
      created_by: spencer.id,
    },
    {
      season_id: season.id,
      episode_id: ep2.id,
      castaway_id: gavin.id,
      exit_type: "medevac",
      exit_order: 1,
      created_by: spencer.id,
    },
  ]);
  if (exitErr) throw exitErr;

  console.log(
    `Seed complete! 18 castaways, 3 tribes, 3 episodes, ${users.length} players, and 2 exits created.`
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});