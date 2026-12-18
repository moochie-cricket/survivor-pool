-- ============================================================================
-- SURVIVOR POOL PLATFORM — MODULE 2: INSIGHTS ANALYTICS RPCs
-- All functions are SECURITY INVOKER (RLS enforced) & Spoiler-Shield safe.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SLOT GRAVEYARD (CSS Grid Payload: User x Slot Multiplier Lock Status)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_slot_graveyard(
  p_season_id uuid,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  user_id                      uuid,
  display_name                 text,
  slot_number                  integer,
  multiplier                   numeric(5,2),
  is_locked                    boolean,
  locked_castaway_id           uuid,
  locked_castaway_name         text,
  locked_castaway_headshot_url text,
  locked_in_episode_number     integer,
  exit_type                    text,
  remaining_power_pct          numeric(5,1),
  open_slots_count             integer,
  total_slots_count            integer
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
    SELECT LEAST(
      GREATEST(COALESCE(p_max_episode_number, ls.max_scored_ep), 0),
      ls.max_scored_ep
    ) AS cap_ep
    FROM latest_scored ls
  ),
  season_totals AS (
    SELECT
      COUNT(*)::integer AS total_slots,
      COALESCE(SUM(multiplier), 0)::numeric(10,2) AS total_weight
    FROM public.season_slot_weights
    WHERE season_id = p_season_id
  ),
  active_locks AS (
    SELECT DISTINCT ON (uls.user_id, uls.slot_number)
      uls.user_id,
      uls.slot_number,
      uls.locked_castaway_id,
      uls.locked_in_episode_number,
      uls.exit_type
    FROM public.v_user_locked_slots uls
    JOIN public.episodes exit_ep
      ON exit_ep.id = uls.locked_in_episode_id
     AND exit_ep.status = 'scored'
    CROSS JOIN effective_cap ec
    WHERE uls.season_id = p_season_id
      AND uls.locked_in_episode_number <= ec.cap_ep
      AND (
        uls.reopen_slot_on_return = false
        OR uls.returned_in_episode_number IS NULL
        OR uls.returned_in_episode_number > ec.cap_ep
      )
    ORDER BY uls.user_id, uls.slot_number, uls.locked_in_episode_number DESC
  ),
  user_power AS (
    SELECT
      usp.user_id,
      COUNT(al.slot_number)::integer AS locked_slots_count,
      COALESCE(SUM(ssw.multiplier), 0)::numeric(10,2) AS locked_weight
    FROM public.user_season_prefs usp
    LEFT JOIN active_locks al ON al.user_id = usp.user_id
    LEFT JOIN public.season_slot_weights ssw
      ON ssw.season_id = p_season_id
     AND ssw.slot_number = al.slot_number
    WHERE usp.season_id = p_season_id
      AND usp.is_active = true
    GROUP BY usp.user_id
  )
  SELECT
    usp.user_id,
    p.display_name,
    ssw.slot_number,
    ssw.multiplier::numeric(5,2) AS multiplier,
    (al.slot_number IS NOT NULL) AS is_locked,
    al.locked_castaway_id,
    c.name AS locked_castaway_name,
    c.headshot_url AS locked_castaway_headshot_url,
    al.locked_in_episode_number,
    al.exit_type,
    CASE
      WHEN st.total_weight > 0 THEN
        ROUND(((st.total_weight - COALESCE(up.locked_weight, 0)) / st.total_weight) * 100, 1)::numeric(5,1)
      ELSE 0.0::numeric(5,1)
    END AS remaining_power_pct,
    GREATEST(st.total_slots - COALESCE(up.locked_slots_count, 0), 0)::integer AS open_slots_count,
    st.total_slots::integer AS total_slots_count
  FROM public.user_season_prefs usp
  JOIN public.profiles p ON p.id = usp.user_id
  JOIN public.season_slot_weights ssw ON ssw.season_id = usp.season_id
  CROSS JOIN season_totals st
  LEFT JOIN user_power up ON up.user_id = usp.user_id
  LEFT JOIN active_locks al
    ON al.user_id = usp.user_id
   AND al.slot_number = ssw.slot_number
  LEFT JOIN public.castaways c ON c.id = al.locked_castaway_id
  WHERE usp.season_id = p_season_id
    AND usp.is_active = true
  ORDER BY remaining_power_pct DESC, p.display_name ASC, ssw.slot_number ASC;
$$;

-- ----------------------------------------------------------------------------
-- 2. STANDINGS HISTORY (Rank Bump Chart + Cumulative Score Race)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_standings_history(
  p_season_id uuid,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  episode_number    integer,
  episode_title     text,
  user_id           uuid,
  display_name      text,
  episode_points    numeric(10,2),
  cumulative_points numeric(10,2),
  rank              bigint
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
    SELECT LEAST(
      GREATEST(COALESCE(p_max_episode_number, ls.max_scored_ep), 0),
      ls.max_scored_ep
    ) AS cap_ep
    FROM latest_scored ls
  ),
  running_totals AS (
    SELECT
      e.episode_number,
      e.title AS episode_title,
      eus.user_id,
      p.display_name,
      eus.episode_points::numeric(10,2) AS episode_points,
      SUM(eus.episode_points) OVER (
        PARTITION BY eus.user_id
        ORDER BY e.episode_number ASC
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
      )::numeric(10,2) AS cumulative_points
    FROM public.v_episode_user_scores eus
    JOIN public.episodes e ON e.id = eus.episode_id
    JOIN public.profiles p ON p.id = eus.user_id
    CROSS JOIN effective_cap ec
    WHERE eus.season_id = p_season_id
      AND e.status = 'scored'
      AND e.episode_number <= ec.cap_ep
  )
  SELECT
    rt.episode_number,
    rt.episode_title,
    rt.user_id,
    rt.display_name,
    rt.episode_points,
    rt.cumulative_points,
    RANK() OVER (
      PARTITION BY rt.episode_number
      ORDER BY rt.cumulative_points DESC
    ) AS rank
  FROM running_totals rt
  ORDER BY rt.episode_number ASC, rank ASC, rt.display_name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 3. FAMILY CONSENSUS VS. USER (Boldness Delta & Contrarian Callouts)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_consensus_delta(
  p_season_id uuid,
  p_episode_number integer DEFAULT NULL,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  episode_number     integer,
  castaway_id        uuid,
  castaway_name      text,
  tribe_name         text,
  tribe_color        text,
  user_id            uuid,
  display_name       text,
  user_slot          integer,
  consensus_avg_slot numeric(5,2),
  boldness_delta     numeric(5,2),
  player_count       integer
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
    SELECT LEAST(
      GREATEST(COALESCE(p_max_episode_number, ls.max_scored_ep), 0),
      ls.max_scored_ep
    ) AS cap_ep
    FROM latest_scored ls
  ),
  target_ep AS (
    SELECT e.id AS episode_id, e.episode_number
    FROM public.episodes e
    CROSS JOIN effective_cap ec
    WHERE e.season_id = p_season_id
      AND e.status = 'scored'
      AND ec.cap_ep > 0
      AND e.episode_number = LEAST(
        GREATEST(COALESCE(p_episode_number, ec.cap_ep), 1),
        ec.cap_ep
      )
    LIMIT 1
  ),
  ep_lineups AS (
    SELECT
      vel.episode_id,
      vel.episode_number,
      vel.user_id,
      vel.slot_number,
      vel.castaway_id
    FROM public.v_effective_lineups vel
    JOIN target_ep te ON te.episode_id = vel.episode_id
  ),
  consensus_agg AS (
    SELECT
      el.castaway_id,
      AVG(el.slot_number)::numeric(10,4) AS avg_slot,
      COUNT(*)::integer AS player_count
    FROM ep_lineups el
    GROUP BY el.castaway_id
  )
  SELECT
    el.episode_number,
    el.castaway_id,
    c.name AS castaway_name,
    t.name AS tribe_name,
    t.color_hex AS tribe_color,
    el.user_id,
    p.display_name,
    el.slot_number AS user_slot,
    ROUND(ca.avg_slot, 2)::numeric(5,2) AS consensus_avg_slot,
    ROUND(ca.avg_slot - el.slot_number, 2)::numeric(5,2) AS boldness_delta,
    ca.player_count
  FROM ep_lineups el
  JOIN consensus_agg ca ON ca.castaway_id = el.castaway_id
  JOIN public.castaways c ON c.id = el.castaway_id
  JOIN public.profiles p ON p.id = el.user_id
  LEFT JOIN public.tribe_memberships tm
    ON tm.episode_id = el.episode_id
   AND tm.castaway_id = el.castaway_id
  LEFT JOIN public.tribes t ON t.id = tm.tribe_id
  ORDER BY ca.avg_slot ASC, c.name ASC, p.display_name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 4. CASTAWAY VALUE BREAKDOWN (Category Stacked Bar + Efficiency)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_castaway_value(
  p_season_id uuid,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  castaway_id            uuid,
  castaway_name          text,
  tribe_name             text,
  tribe_color            text,
  is_eliminated          boolean,
  exit_episode_number    integer,
  challenge_points       numeric(8,2),
  survival_points        numeric(8,2),
  twist_points           numeric(8,2),
  manual_points          numeric(8,2),
  total_points           numeric(8,2),
  episodes_played        integer,
  avg_points_per_episode numeric(6,2)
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
    SELECT LEAST(
      GREATEST(COALESCE(p_max_episode_number, ls.max_scored_ep), 0),
      ls.max_scored_ep
    ) AS cap_ep
    FROM latest_scored ls
  ),
  visible_exits AS (
    SELECT DISTINCT ON (ce.castaway_id)
      ce.castaway_id,
      exit_ep.episode_number AS exit_ep
    FROM public.castaway_exits ce
    JOIN public.episodes exit_ep
      ON exit_ep.id = ce.episode_id
     AND exit_ep.status = 'scored'
    LEFT JOIN public.episodes ret_ep ON ret_ep.id = ce.returned_in_episode_id
    CROSS JOIN effective_cap ec
    WHERE ce.season_id = p_season_id
      AND ce.voided_at IS NULL
      AND exit_ep.episode_number <= ec.cap_ep
      AND (ret_ep.episode_number IS NULL OR ret_ep.episode_number > ec.cap_ep)
    ORDER BY ce.castaway_id, exit_ep.episode_number DESC
  ),
  latest_tribe AS (
    SELECT DISTINCT ON (tm.castaway_id)
      tm.castaway_id,
      t.name AS tribe_name,
      t.color_hex AS tribe_color
    FROM public.tribe_memberships tm
    JOIN public.episodes e ON e.id = tm.episode_id
    JOIN public.tribes t ON t.id = tm.tribe_id
    CROSS JOIN effective_cap ec
    WHERE e.season_id = p_season_id
      AND e.episode_number <= GREATEST(ec.cap_ep, 1)
    ORDER BY tm.castaway_id, e.episode_number DESC
  ),
  points_agg AS (
    SELECT
      cep.castaway_id,
      COALESCE(SUM(cep.challenge_points), 0)::numeric(8,2) AS challenge_points,
      COALESCE(SUM(cep.survival_points), 0)::numeric(8,2)  AS survival_points,
      COALESCE(SUM(cep.twist_points), 0)::numeric(8,2)     AS twist_points,
      COALESCE(SUM(cep.manual_points), 0)::numeric(8,2)    AS manual_points,
      COALESCE(SUM(cep.raw_points), 0)::numeric(8,2)       AS total_points
    FROM public.v_castaway_episode_points cep
    JOIN public.episodes e
      ON e.id = cep.episode_id
     AND e.status = 'scored'
    CROSS JOIN effective_cap ec
    WHERE cep.season_id = p_season_id
      AND cep.episode_number <= ec.cap_ep
    GROUP BY cep.castaway_id
  ),
  scored_eps AS (
    SELECT e.episode_number
    FROM public.episodes e
    CROSS JOIN effective_cap ec
    WHERE e.season_id = p_season_id
      AND e.status = 'scored'
      AND e.episode_number <= ec.cap_ep
  )
  SELECT
    c.id AS castaway_id,
    c.name AS castaway_name,
    lt.tribe_name,
    lt.tribe_color,
    (ve.exit_ep IS NOT NULL) AS is_eliminated,
    ve.exit_ep AS exit_episode_number,
    COALESCE(pa.challenge_points, 0)::numeric(8,2) AS challenge_points,
    COALESCE(pa.survival_points, 0)::numeric(8,2)  AS survival_points,
    COALESCE(pa.twist_points, 0)::numeric(8,2)     AS twist_points,
    COALESCE(pa.manual_points, 0)::numeric(8,2)    AS manual_points,
    COALESCE(pa.total_points, 0)::numeric(8,2)     AS total_points,
    ep_cnt.episodes_played,
    CASE
      WHEN ep_cnt.episodes_played > 0 THEN
        ROUND(COALESCE(pa.total_points, 0) / ep_cnt.episodes_played, 2)::numeric(6,2)
      ELSE 0::numeric(6,2)
    END AS avg_points_per_episode
  FROM public.castaways c
  LEFT JOIN visible_exits ve ON ve.castaway_id = c.id
  LEFT JOIN latest_tribe lt ON lt.castaway_id = c.id
  LEFT JOIN points_agg pa ON pa.castaway_id = c.id
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::integer AS episodes_played
    FROM scored_eps se
    WHERE ve.exit_ep IS NULL OR se.episode_number <= ve.exit_ep
  ) ep_cnt ON true
  WHERE c.season_id = p_season_id
  ORDER BY total_points DESC, is_eliminated ASC, c.name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 5. TRIBE DOMINANCE (Episode x Tribe Stacked Points & Per-Member Efficiency)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_tribe_dominance(
  p_season_id uuid,
  p_max_episode_number integer DEFAULT NULL
)
RETURNS TABLE (
  episode_number    integer,
  tribe_id          uuid,
  tribe_name        text,
  tribe_color       text,
  is_merged_tribe   boolean,
  member_count      integer,
  total_points      numeric(8,2),
  challenge_points  numeric(8,2),
  survival_points   numeric(8,2),
  twist_points      numeric(8,2),
  points_per_member numeric(6,2)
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
    SELECT LEAST(
      GREATEST(COALESCE(p_max_episode_number, ls.max_scored_ep), 0),
      ls.max_scored_ep
    ) AS cap_ep
    FROM latest_scored ls
  )
  SELECT
    e.episode_number,
    t.id AS tribe_id,
    t.name AS tribe_name,
    t.color_hex AS tribe_color,
    t.is_merged_tribe,
    COUNT(DISTINCT tm.castaway_id)::integer AS member_count,
    COALESCE(SUM(cep.raw_points), 0)::numeric(8,2) AS total_points,
    COALESCE(SUM(cep.challenge_points), 0)::numeric(8,2) AS challenge_points,
    COALESCE(SUM(cep.survival_points), 0)::numeric(8,2) AS survival_points,
    COALESCE(SUM(cep.twist_points), 0)::numeric(8,2) AS twist_points,
    CASE
      WHEN COUNT(DISTINCT tm.castaway_id) > 0 THEN
        ROUND(COALESCE(SUM(cep.raw_points), 0) / COUNT(DISTINCT tm.castaway_id), 2)::numeric(6,2)
      ELSE 0::numeric(6,2)
    END AS points_per_member
  FROM public.episodes e
  CROSS JOIN effective_cap ec
  JOIN public.tribe_memberships tm ON tm.episode_id = e.id
  JOIN public.tribes t ON t.id = tm.tribe_id
  LEFT JOIN public.v_castaway_episode_points cep
    ON cep.episode_id = e.id
   AND cep.castaway_id = tm.castaway_id
  WHERE e.season_id = p_season_id
    AND e.status = 'scored'
    AND e.episode_number <= ec.cap_ep
  GROUP BY e.episode_number, t.id, t.name, t.color_hex, t.is_merged_tribe
  ORDER BY e.episode_number ASC, t.name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 6. EXPLICIT API EXECUTE GRANTS (Auto-Grant is OFF in Supabase API Settings)
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.rpc_slot_graveyard(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_standings_history(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_consensus_delta(uuid, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_castaway_value(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_tribe_dominance(uuid, integer) TO authenticated, service_role;