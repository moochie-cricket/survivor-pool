-- ============================================================================
-- SURVIVOR POOL PLATFORM — INITIAL EVENT-LEDGER SCHEMA, VIEWS, RPCs & RLS
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. UTILITY FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. CORE TABLES
-- ----------------------------------------------------------------------------

-- 2.1 Profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id             uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email          text NOT NULL UNIQUE,
  display_name   text NOT NULL,
  role           text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  avatar_url     text,
  last_active_at timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a user is provisioned via Supabase Auth Admin API
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(COALESCE(NEW.email, 'Player'), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Helper for RLS policies (SECURITY DEFINER prevents recursive policy lookups)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- 2.2 Seasons
CREATE TABLE public.seasons (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  short_code         text NOT NULL,
  is_active          boolean NOT NULL DEFAULT false,
  cadence_preset     text NOT NULL DEFAULT 'weekly'
                     CHECK (cadence_preset IN ('weekly', 'premiere_merge', 'preseason_lock')),
  ep1_miss_policy    text NOT NULL DEFAULT 'auto_generate'
                     CHECK (ep1_miss_policy IN ('auto_generate', 'zero_points')),
  returnee_policy    text NOT NULL DEFAULT 'reopen_slot'
                     CHECK (returnee_policy IN ('reopen_slot', 'keep_locked')),
  draft_mode_enabled boolean NOT NULL DEFAULT false,
  timezone           text NOT NULL DEFAULT 'America/Chicago',
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Season Membership & Per-User Preferences (includes Spoiler Shield state)
CREATE TABLE public.user_season_prefs (
  user_id                  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  season_id                uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  is_active                boolean NOT NULL DEFAULT true,
  spoiler_shield_enabled   boolean NOT NULL DEFAULT false,
  revealed_through_episode integer CHECK (revealed_through_episode IS NULL OR revealed_through_episode >= 0),
  email_reminders_enabled  boolean NOT NULL DEFAULT true,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id)
);

CREATE INDEX idx_user_season_prefs_season ON public.user_season_prefs(season_id) WHERE is_active = true;

CREATE TRIGGER trg_user_season_prefs_updated_at
  BEFORE UPDATE ON public.user_season_prefs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Season Slot Weights (Normalized exact decimal curve)
CREATE TABLE public.season_slot_weights (
  season_id   uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  slot_number integer NOT NULL CHECK (slot_number >= 1),
  multiplier  numeric(5,2) NOT NULL CHECK (multiplier > 0),
  PRIMARY KEY (season_id, slot_number)
);

-- 2.5 Episodes
CREATE TABLE public.episodes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  episode_number   integer NOT NULL CHECK (episode_number >= 1),
  title            text,
  lock_at          timestamptz NOT NULL,
  status           text NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'open', 'locked', 'scored')),
  edits_enabled    boolean NOT NULL DEFAULT true,
  is_scored        boolean GENERATED ALWAYS AS (status = 'scored') STORED,
  is_swap_episode  boolean NOT NULL DEFAULT false,
  is_merge_episode boolean NOT NULL DEFAULT false,
  scored_at        timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, episode_number)
);

CREATE INDEX idx_episodes_season_num ON public.episodes(season_id, episode_number);
CREATE INDEX idx_episodes_lock_at ON public.episodes(lock_at);

CREATE TRIGGER trg_episodes_updated_at
  BEFORE UPDATE ON public.episodes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Castaways (Elimination state derived purely from castaway_exits)
CREATE TABLE public.castaways (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id    uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  name         text NOT NULL,
  last_name    text,
  headshot_url text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, name)
);

CREATE INDEX idx_castaways_season ON public.castaways(season_id);

-- 2.7 Tribes & Episode-Scoped Tribe Memberships
CREATE TABLE public.tribes (
  id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id                     uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  name                          text NOT NULL,
  color_hex                     text NOT NULL CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  status                        text NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'decommissioned')),
  is_merged_tribe               boolean NOT NULL DEFAULT false,
  created_episode_number        integer NOT NULL DEFAULT 1 CHECK (created_episode_number >= 1),
  decommissioned_episode_number integer CHECK (
    decommissioned_episode_number IS NULL
    OR decommissioned_episode_number >= created_episode_number
  ),
  created_at                    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, name)
);

CREATE INDEX idx_tribes_season ON public.tribes(season_id);

CREATE TABLE public.tribe_memberships (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id   uuid NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  tribe_id     uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  castaway_id  uuid NOT NULL REFERENCES public.castaways(id) ON DELETE CASCADE,
  created_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (episode_id, castaway_id)
);

CREATE INDEX idx_tribe_memberships_ep_tribe ON public.tribe_memberships(episode_id, tribe_id);
CREATE INDEX idx_tribe_memberships_castaway ON public.tribe_memberships(castaway_id);

-- 2.8 Castaway Exits (Ledger source of truth for eliminations & slot lockouts)
CREATE TABLE public.castaway_exits (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id              uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  episode_id             uuid NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  castaway_id            uuid NOT NULL REFERENCES public.castaways(id) ON DELETE CASCADE,
  exit_type              text NOT NULL
                         CHECK (exit_type IN ('voted_out', 'medevac', 'quit', 'fire_making_loss', 'ejected', 'removed')),
  exit_order             integer NOT NULL DEFAULT 1 CHECK (exit_order >= 1),
  returned_in_episode_id uuid REFERENCES public.episodes(id) ON DELETE SET NULL,
  reopen_slot_on_return  boolean NOT NULL DEFAULT true,
  admin_note             text,
  created_by             uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  voided_at              timestamptz
);

CREATE UNIQUE INDEX uq_castaway_exits_active
  ON public.castaway_exits(episode_id, castaway_id)
  WHERE voided_at IS NULL;

CREATE INDEX idx_castaway_exits_season_active
  ON public.castaway_exits(season_id, castaway_id)
  WHERE voided_at IS NULL;

-- 2.9 Scoring Rubric & Append-First Score Events Ledger
CREATE TABLE public.scoring_rubric (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id      uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  label          text NOT NULL,
  default_points numeric(6,2) NOT NULL,
  scope          text NOT NULL CHECK (scope IN ('tribe', 'individual', 'both')),
  category       text NOT NULL CHECK (category IN ('challenge', 'survival', 'twist', 'manual')),
  sort_order     integer NOT NULL DEFAULT 0,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_scoring_rubric_season ON public.scoring_rubric(season_id, sort_order);

CREATE TABLE public.score_events (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id             uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  episode_id            uuid NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  batch_id              uuid,
  rubric_id             uuid REFERENCES public.scoring_rubric(id) ON DELETE SET NULL,
  category              text NOT NULL DEFAULT 'manual'
                        CHECK (category IN ('challenge', 'survival', 'twist', 'manual')),
  target_type           text NOT NULL CHECK (target_type IN ('castaway', 'tribe', 'user')),
  target_id             uuid NOT NULL,
  points                numeric(6,2) NOT NULL,
  excluded_castaway_ids uuid[] NOT NULL DEFAULT '{}',
  label                 text NOT NULL CHECK (char_length(label) <= 80),
  admin_note            text,
  created_by            uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  voided_at             timestamptz
);

CREATE INDEX idx_score_events_ep_active
  ON public.score_events(episode_id, target_type, target_id)
  WHERE voided_at IS NULL;

CREATE INDEX idx_score_events_batch
  ON public.score_events(batch_id)
  WHERE batch_id IS NOT NULL;

-- 2.10 Episode Lineups (Header + Normalized Slot Assignments)
CREATE TABLE public.episode_lineups (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id           uuid NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  user_id              uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submitted_at         timestamptz NOT NULL DEFAULT now(),
  submitted_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  source               text NOT NULL DEFAULT 'web'
                       CHECK (source IN ('web', 'carry_over', 'auto_generated', 'admin_override', 'email_reply')),
  is_carry_over        boolean NOT NULL DEFAULT false,
  is_auto_generated    boolean NOT NULL DEFAULT false,
  entered_by_admin     boolean NOT NULL DEFAULT false,
  acted_by_admin_id    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_note           text,
  updated_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (episode_id, user_id)
);

CREATE INDEX idx_episode_lineups_user_ep ON public.episode_lineups(user_id, episode_id);

CREATE TRIGGER trg_episode_lineups_updated_at
  BEFORE UPDATE ON public.episode_lineups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.episode_lineup_slots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lineup_id   uuid NOT NULL REFERENCES public.episode_lineups(id) ON DELETE CASCADE,
  slot_number integer NOT NULL CHECK (slot_number >= 1),
  castaway_id uuid NOT NULL REFERENCES public.castaways(id) ON DELETE CASCADE,
  UNIQUE (lineup_id, slot_number),
  UNIQUE (lineup_id, castaway_id)
);

CREATE INDEX idx_episode_lineup_slots_castaway ON public.episode_lineup_slots(castaway_id);

-- 2.11 One-Tap Magic Link Tokens (SHA-256 hashed; Service Role only)
CREATE TABLE public.magic_link_tokens (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  season_id           uuid REFERENCES public.seasons(id) ON DELETE CASCADE,
  token_hash          text NOT NULL UNIQUE,
  purpose             text NOT NULL
                      CHECK (purpose IN ('weekly_email', 'self_serve', 'admin_sms', 'email_reply')),
  target_path         text NOT NULL DEFAULT '/board'
                      CHECK (target_path = '/' OR target_path ~ '^/[^/]'),
  max_uses            integer NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  use_count           integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz,
  created_by_admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_used_at        timestamptz
);

CREATE INDEX idx_magic_link_tokens_user_active
  ON public.magic_link_tokens(user_id)
  WHERE revoked_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. DERIVED SQL VIEWS (READ LAYER — SECURITY INVOKER ENFORCES RLS)
-- ----------------------------------------------------------------------------

-- 3.1 Castaway Episode Points (Supports both individual fan-out & tribe rows + category breakdown)
CREATE OR REPLACE VIEW public.v_castaway_episode_points
WITH (security_invoker = true) AS
WITH expanded_events AS (
  -- Direct castaway ledger events (including batched fan-out rows)
  SELECT
    se.season_id,
    se.episode_id,
    e.episode_number,
    se.target_id AS castaway_id,
    se.category,
    se.points
  FROM public.score_events se
  JOIN public.episodes e ON e.id = se.episode_id
  WHERE se.voided_at IS NULL
    AND se.target_type = 'castaway'

  UNION ALL

  -- Tribe-level ledger events fanned out via episode tribe_memberships, excluding sit-outs
  SELECT
    se.season_id,
    se.episode_id,
    e.episode_number,
    tm.castaway_id,
    se.category,
    se.points
  FROM public.score_events se
  JOIN public.episodes e ON e.id = se.episode_id
  JOIN public.tribe_memberships tm
    ON tm.episode_id = se.episode_id
   AND tm.tribe_id = se.target_id
  WHERE se.voided_at IS NULL
    AND se.target_type = 'tribe'
    AND NOT (tm.castaway_id = ANY(se.excluded_castaway_ids))
)
SELECT
  season_id,
  episode_id,
  episode_number,
  castaway_id,
  COALESCE(SUM(points), 0)::numeric(8,2) AS raw_points,
  COALESCE(SUM(points) FILTER (WHERE category = 'challenge'), 0)::numeric(8,2) AS challenge_points,
  COALESCE(SUM(points) FILTER (WHERE category = 'survival'), 0)::numeric(8,2)  AS survival_points,
  COALESCE(SUM(points) FILTER (WHERE category = 'twist'), 0)::numeric(8,2)     AS twist_points,
  COALESCE(SUM(points) FILTER (WHERE category = 'manual'), 0)::numeric(8,2)    AS manual_points
FROM expanded_events
GROUP BY season_id, episode_id, episode_number, castaway_id;

-- 3.2 Effective Lineups (Dynamic carry-over + automatic exclusion of prior boots)
CREATE OR REPLACE VIEW public.v_effective_lineups
WITH (security_invoker = true) AS
SELECT
  e.season_id,
  e.id AS episode_id,
  e.episode_number,
  usp.user_id,
  latest_lineup.id AS source_lineup_id,
  (latest_lineup.episode_id <> e.id) AS is_inherited,
  els.slot_number,
  els.castaway_id
FROM public.episodes e
JOIN public.user_season_prefs usp
  ON usp.season_id = e.season_id
 AND usp.is_active = true
JOIN LATERAL (
  SELECT el.id, el.episode_id
  FROM public.episode_lineups el
  JOIN public.episodes src_ep ON src_ep.id = el.episode_id
  WHERE el.user_id = usp.user_id
    AND src_ep.season_id = e.season_id
    AND src_ep.episode_number <= e.episode_number
  ORDER BY src_ep.episode_number DESC
  LIMIT 1
) latest_lineup ON true
JOIN public.episode_lineup_slots els
  ON els.lineup_id = latest_lineup.id
WHERE (usp.user_id = auth.uid() OR public.is_admin() OR e.lock_at <= now())
  AND NOT EXISTS (
    SELECT 1
    FROM public.castaway_exits ce
    JOIN public.episodes exit_ep ON exit_ep.id = ce.episode_id
    LEFT JOIN public.episodes ret_ep ON ret_ep.id = ce.returned_in_episode_id
    WHERE ce.voided_at IS NULL
      AND ce.season_id = e.season_id
      AND ce.castaway_id = els.castaway_id
      AND exit_ep.episode_number < e.episode_number
      AND (ret_ep.episode_number IS NULL OR ret_ep.episode_number > e.episode_number)
  );

-- 3.3 Permanently Locked Slots (Derived purely from exits + effective lineup on boot episode)
CREATE OR REPLACE VIEW public.v_user_locked_slots
WITH (security_invoker = true) AS
SELECT
  vel.season_id,
  vel.user_id,
  vel.slot_number,
  ce.castaway_id AS locked_castaway_id,
  ce.episode_id AS locked_in_episode_id,
  exit_ep.episode_number AS locked_in_episode_number,
  ce.exit_type,
  ce.exit_order,
  ret_ep.episode_number AS returned_in_episode_number,
  ce.reopen_slot_on_return
FROM public.castaway_exits ce
JOIN public.episodes exit_ep
  ON exit_ep.id = ce.episode_id
LEFT JOIN public.episodes ret_ep
  ON ret_ep.id = ce.returned_in_episode_id
JOIN public.v_effective_lineups vel
  ON vel.episode_id = ce.episode_id
 AND vel.castaway_id = ce.castaway_id
WHERE ce.voided_at IS NULL;

-- 3.4 Episode User Scores (Weighted castaway points + flat user manual overrides)
CREATE OR REPLACE VIEW public.v_episode_user_scores
WITH (security_invoker = true) AS
WITH weighted_castaway_scores AS (
  SELECT
    vel.season_id,
    vel.episode_id,
    vel.episode_number,
    vel.user_id,
    COALESCE(SUM(cep.raw_points * ssw.multiplier), 0)::numeric(10,2) AS castaway_weighted_points
  FROM public.v_effective_lineups vel
  JOIN public.season_slot_weights ssw
    ON ssw.season_id = vel.season_id
   AND ssw.slot_number = vel.slot_number
  LEFT JOIN public.v_castaway_episode_points cep
    ON cep.episode_id = vel.episode_id
   AND cep.castaway_id = vel.castaway_id
  GROUP BY vel.season_id, vel.episode_id, vel.episode_number, vel.user_id
),
direct_user_adjustments AS (
  SELECT
    se.season_id,
    se.episode_id,
    se.target_id AS user_id,
    COALESCE(SUM(se.points), 0)::numeric(10,2) AS manual_adjustment_points
  FROM public.score_events se
  WHERE se.voided_at IS NULL
    AND se.target_type = 'user'
  GROUP BY se.season_id, se.episode_id, se.target_id
)
SELECT
  e.season_id,
  e.id AS episode_id,
  e.episode_number,
  usp.user_id,
  COALESCE(wcs.castaway_weighted_points, 0)::numeric(10,2) AS castaway_weighted_points,
  COALESCE(dua.manual_adjustment_points, 0)::numeric(10,2) AS manual_adjustment_points,
  (
    COALESCE(wcs.castaway_weighted_points, 0) +
    COALESCE(dua.manual_adjustment_points, 0)
  )::numeric(10,2) AS episode_points
FROM public.episodes e
JOIN public.user_season_prefs usp
  ON usp.season_id = e.season_id
 AND usp.is_active = true
LEFT JOIN weighted_castaway_scores wcs
  ON wcs.episode_id = e.id
 AND wcs.user_id = usp.user_id
LEFT JOIN direct_user_adjustments dua
  ON dua.episode_id = e.id
 AND dua.user_id = usp.user_id;

-- ----------------------------------------------------------------------------
-- 4. PARAMETERIZED STANDINGS RPC (SPOILER SHIELD SAFE)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_standings(
  p_season_id uuid,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  user_id             uuid,
  display_name        text,
  avatar_url          text,
  rank                bigint,
  prev_rank           bigint,
  total_points        numeric(10,2),
  last_episode_points numeric(10,2),
  open_slots_count    integer,
  total_slots_count   integer,
  remaining_power_pct numeric(5,1)
)
LANGUAGE sql
STABLE
AS $$
  WITH latest_scored AS (
    SELECT COALESCE(MAX(episode_number), 0) AS max_scored_ep
    FROM public.episodes
    WHERE season_id = p_season_id
      AND status = 'scored'
  ),
  effective_cap AS (
    SELECT CASE
      WHEN p_max_episode_number IS NULL THEN ls.max_scored_ep
      WHEN public.is_admin() THEN GREATEST(p_max_episode_number, 0)
      ELSE LEAST(GREATEST(p_max_episode_number, 0), ls.max_scored_ep)
    END AS cap_ep
    FROM latest_scored ls
  ),
  season_totals AS (
    SELECT
      COUNT(*)::integer AS total_slots,
      COALESCE(SUM(multiplier), 0)::numeric(10,2) AS total_weight
    FROM public.season_slot_weights
    WHERE season_id = p_season_id
  ),
  user_points AS (
    SELECT
      usp.user_id,
      p.display_name,
      p.avatar_url,
      COALESCE(SUM(eus.episode_points) FILTER (WHERE eus.episode_number <= ec.cap_ep), 0)::numeric(10,2) AS total_points,
      COALESCE(SUM(eus.episode_points) FILTER (WHERE eus.episode_number <= GREATEST(ec.cap_ep - 1, 0)), 0)::numeric(10,2) AS prev_total_points,
      COALESCE(SUM(eus.episode_points) FILTER (WHERE eus.episode_number = ec.cap_ep AND ec.cap_ep > 0), 0)::numeric(10,2) AS last_episode_points
    FROM public.user_season_prefs usp
    JOIN public.profiles p ON p.id = usp.user_id
    CROSS JOIN effective_cap ec
    LEFT JOIN public.v_episode_user_scores eus
      ON eus.season_id = usp.season_id
     AND eus.user_id = usp.user_id
    WHERE usp.season_id = p_season_id
      AND usp.is_active = true
    GROUP BY usp.user_id, p.display_name, p.avatar_url
  ),
  active_locks AS (
    SELECT DISTINCT
      uls.user_id,
      uls.slot_number
    FROM public.v_user_locked_slots uls
    CROSS JOIN effective_cap ec
    WHERE uls.season_id = p_season_id
      AND uls.locked_in_episode_number <= ec.cap_ep
      AND (
        uls.reopen_slot_on_return = false
        OR uls.returned_in_episode_number IS NULL
        OR uls.returned_in_episode_number > ec.cap_ep
      )
  ),
  user_power AS (
    SELECT
      al.user_id,
      COUNT(*)::integer AS locked_slots_count,
      COALESCE(SUM(ssw.multiplier), 0)::numeric(10,2) AS locked_weight
    FROM active_locks al
    JOIN public.season_slot_weights ssw
      ON ssw.season_id = p_season_id
     AND ssw.slot_number = al.slot_number
    GROUP BY al.user_id
  )
  SELECT
    up.user_id,
    up.display_name,
    up.avatar_url,
    RANK() OVER (ORDER BY up.total_points DESC) AS rank,
    RANK() OVER (ORDER BY up.prev_total_points DESC) AS prev_rank,
    up.total_points,
    up.last_episode_points,
    GREATEST(st.total_slots - COALESCE(pw.locked_slots_count, 0), 0) AS open_slots_count,
    st.total_slots AS total_slots_count,
    CASE
      WHEN st.total_weight > 0 THEN
        ROUND(((st.total_weight - COALESCE(pw.locked_weight, 0)) / st.total_weight) * 100, 1)
      ELSE 0.0
    END AS remaining_power_pct
  FROM user_points up
  CROSS JOIN season_totals st
  LEFT JOIN user_power pw ON pw.user_id = up.user_id
  ORDER BY rank ASC, up.display_name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_season_prefs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_slot_weights  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episodes             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.castaways            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tribes               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tribe_memberships    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.castaway_exits       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scoring_rubric       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_events         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episode_lineups      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episode_lineup_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.magic_link_tokens    ENABLE ROW LEVEL SECURITY;

-- Profiles: Authenticated members can read family profiles; self can update display_name/avatar (never role)
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_update_self_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      auth.uid() = id
      AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

-- Seasons, Slot Weights, Episodes, Castaways, Tribes, Tribe Memberships, Scoring Rubric:
-- Read for all authenticated users; write for admins only
CREATE POLICY "seasons_select" ON public.seasons FOR SELECT TO authenticated USING (true);
CREATE POLICY "seasons_admin_all" ON public.seasons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "slot_weights_select" ON public.season_slot_weights FOR SELECT TO authenticated USING (true);
CREATE POLICY "slot_weights_admin_all" ON public.season_slot_weights FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "episodes_select" ON public.episodes FOR SELECT TO authenticated USING (true);
CREATE POLICY "episodes_admin_all" ON public.episodes FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "castaways_select" ON public.castaways FOR SELECT TO authenticated USING (true);
CREATE POLICY "castaways_admin_all" ON public.castaways FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "tribes_select" ON public.tribes FOR SELECT TO authenticated USING (true);
CREATE POLICY "tribes_admin_all" ON public.tribes FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "tribe_memberships_select" ON public.tribe_memberships FOR SELECT TO authenticated USING (true);
CREATE POLICY "tribe_memberships_admin_all" ON public.tribe_memberships FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "scoring_rubric_select" ON public.scoring_rubric FOR SELECT TO authenticated USING (true);
CREATE POLICY "scoring_rubric_admin_all" ON public.scoring_rubric FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- User Season Prefs: Authenticated read for roster/standings; users update their own Spoiler Shield & email prefs
CREATE POLICY "user_season_prefs_select"
  ON public.user_season_prefs FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_season_prefs_update_self"
  ON public.user_season_prefs FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "user_season_prefs_admin_insert_delete"
  ON public.user_season_prefs FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Score Events & Castaway Exits:
-- Standard users only see scored episodes (protects live broadcast scoring before publish)
CREATE POLICY "score_events_select_scored_or_admin"
  ON public.score_events FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.episodes e
      WHERE e.id = score_events.episode_id
        AND e.status = 'scored'
    )
  );

CREATE POLICY "score_events_admin_write"
  ON public.score_events FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "castaway_exits_select_scored_or_admin"
  ON public.castaway_exits FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.episodes e
      WHERE e.id = castaway_exits.episode_id
        AND e.status = 'scored'
    )
  );

CREATE POLICY "castaway_exits_admin_write"
  ON public.castaway_exits FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Episode Lineups: Strict pre-lock privacy & lock-time write guard
CREATE POLICY "episode_lineups_select_own_locked_or_admin"
  ON public.episode_lineups FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.episodes e
      WHERE e.id = episode_lineups.episode_id
        AND e.lock_at <= now()
    )
  );

CREATE POLICY "episode_lineups_insert_own_before_lock"
  ON public.episode_lineups FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND entered_by_admin = false
      AND EXISTS (
        SELECT 1 FROM public.episodes e
        WHERE e.id = episode_lineups.episode_id
          AND e.status = 'open'
          AND e.edits_enabled = true
          AND now() < e.lock_at
      )
    )
  );

CREATE POLICY "episode_lineups_update_own_before_lock"
  ON public.episode_lineups FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.episodes e
        WHERE e.id = episode_lineups.episode_id
          AND e.status = 'open'
          AND e.edits_enabled = true
          AND now() < e.lock_at
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND entered_by_admin = false
      AND EXISTS (
        SELECT 1 FROM public.episodes e
        WHERE e.id = episode_lineups.episode_id
          AND e.status = 'open'
          AND e.edits_enabled = true
          AND now() < e.lock_at
      )
    )
  );

CREATE POLICY "episode_lineups_delete_admin"
  ON public.episode_lineups FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Episode Lineup Slots: Mirrors parent episode_lineups visibility & write rules
CREATE POLICY "episode_lineup_slots_select"
  ON public.episode_lineup_slots FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.episode_lineups el
      JOIN public.episodes e ON e.id = el.episode_id
      WHERE el.id = episode_lineup_slots.lineup_id
        AND (
          el.user_id = auth.uid()
          OR public.is_admin()
          OR e.lock_at <= now()
        )
    )
  );

CREATE POLICY "episode_lineup_slots_write_own_before_lock"
  ON public.episode_lineup_slots FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.episode_lineups el
      JOIN public.episodes e ON e.id = el.episode_id
      WHERE el.id = episode_lineup_slots.lineup_id
        AND el.user_id = auth.uid()
        AND e.status = 'open'
        AND e.edits_enabled = true
        AND now() < e.lock_at
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.episode_lineups el
      JOIN public.episodes e ON e.id = el.episode_id
      WHERE el.id = episode_lineup_slots.lineup_id
        AND el.user_id = auth.uid()
        AND e.status = 'open'
        AND e.edits_enabled = true
        AND now() < e.lock_at
    )
  );
-- ----------------------------------------------------------------------------
-- 6. EXPLICIT API GRANTS (Required when auto API access is disabled)
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Signed-in users get access governed by the RLS policies above
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.seasons,
  public.user_season_prefs,
  public.season_slot_weights,
  public.episodes,
  public.castaways,
  public.tribes,
  public.tribe_memberships,
  public.castaway_exits,
  public.scoring_rubric,
  public.score_events,
  public.episode_lineups,
  public.episode_lineup_slots
TO authenticated;

GRANT SELECT ON
  public.v_castaway_episode_points,
  public.v_effective_lineups,
  public.v_user_locked_slots,
  public.v_episode_user_scores
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.is_admin(),
  public.get_standings(uuid, integer)
TO authenticated;

-- Notice magic_link_tokens is intentionally NOT granted to anon or authenticated.
-- Full access for server-side Next.js routes using SUPABASE_SERVICE_ROLE_KEY:
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
-- Magic Link Tokens: Intentionally zero policies for anon/authenticated.
-- Only server-side Next.js routes using SUPABASE_SERVICE_ROLE_KEY may access this table.