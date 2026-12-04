-- =================================================================
-- GÄSTE: Gastlink für Mitbringlisten
-- =================================================================
-- CONTEXT.md § Gast, § Gastlink, § Mitbringliste; Entscheidung
-- docs/adr/0006-gastlink-ohne-anmeldung.md.
--
-- An Sachen und Anteilen darf ein Gast dasselbe wie ein Mitglied. Die Liste
-- liest er nur, und als Teilnehmer trägt ihn `join_bring_list_as_guest` ein.
-- Bestehende Freigaben und ihre Rechte bleiben unverändert.
-- =================================================================

BEGIN;

SET LOCAL search_path = public, pg_temp;

-- -----------------------------------------------------------------
-- 1. Zielart Mitbringliste
-- -----------------------------------------------------------------
ALTER TABLE public.guest_shares DROP CONSTRAINT guest_shares_target_kind_check;
ALTER TABLE public.guest_shares ADD CONSTRAINT guest_shares_target_kind_check
  CHECK (target_kind IN ('shopping_list', 'packing_list', 'todo_list', 'pot', 'bring_list'));

-- Rumpf wie in 20261120113028, dazu der Zweig `bring_list`.
CREATE OR REPLACE FUNCTION public.create_guest_share(p_kind text, p_target_id uuid)
RETURNS public.guest_shares
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_house  uuid;
  v_target uuid;
  v_share  public.guest_shares;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'anonymous_not_allowed' USING ERRCODE = '42501';
  END IF;
  v_house := public.get_user_household_id(v_uid);
  IF v_house IS NULL THEN
    RAISE EXCEPTION 'not_a_member' USING ERRCODE = '42501';
  END IF;

  IF p_kind = 'shopping_list' THEN
    SELECT list_id INTO v_target FROM public.shopping_lists WHERE list_id = p_target_id AND household_id = v_house;
  ELSIF p_kind = 'packing_list' THEN
    SELECT list_id INTO v_target FROM public.packing_lists WHERE list_id = p_target_id AND household_id = v_house;
  ELSIF p_kind = 'todo_list' THEN
    SELECT list_id INTO v_target FROM public.todo_lists WHERE list_id = p_target_id AND household_id = v_house;
  ELSIF p_kind = 'pot' THEN
    SELECT pot_id INTO v_target FROM public.pots
    WHERE pot_id = p_target_id AND household_id = v_house AND kind = 'event';
  ELSIF p_kind = 'bring_list' THEN
    SELECT list_id INTO v_target FROM public.bring_lists WHERE list_id = p_target_id AND household_id = v_house;
  ELSE
    RAISE EXCEPTION 'invalid_share_kind' USING ERRCODE = '22023';
  END IF;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'share_target_not_found' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.guest_shares (household_id, target_kind, target_id, secret, created_by)
  VALUES (v_house, p_kind, v_target, public.new_guest_secret(), v_uid)
  ON CONFLICT ON CONSTRAINT guest_shares_one_per_target DO NOTHING;

  SELECT * INTO v_share FROM public.guest_shares s
  WHERE s.target_kind = p_kind AND s.target_id = v_target;
  RETURN v_share;
END;
$$;

CREATE TRIGGER trg_drop_guest_share AFTER DELETE ON public.bring_lists
  FOR EACH ROW EXECUTE FUNCTION public.drop_guest_share_of_deleted_target('bring_list');

-- -----------------------------------------------------------------
-- 2. RLS für Gäste
-- -----------------------------------------------------------------
CREATE POLICY "Guests read their shared list" ON public.bring_lists FOR SELECT TO authenticated
  USING (household_id = public.guest_target_household('bring_list', list_id));

CREATE POLICY "Guests read participants of their shared list" ON public.bring_participants FOR SELECT TO authenticated
  USING (household_id = public.guest_target_household('bring_list', list_id));

CREATE POLICY "Guests use things of their shared list" ON public.bring_things FOR ALL TO authenticated
  USING (household_id = public.guest_target_household('bring_list', list_id))
  WITH CHECK (household_id = public.guest_target_household('bring_list', list_id));

CREATE POLICY "Guests use shares of their shared list" ON public.bring_shares FOR ALL TO authenticated
  USING (household_id = public.guest_target_household('bring_list', list_id))
  WITH CHECK (household_id = public.guest_target_household('bring_list', list_id));

-- -----------------------------------------------------------------
-- 3. Als Gast mitmachen
-- -----------------------------------------------------------------
-- Fehler: not_a_guest (42501) · list_not_shared (P0001) · leerer oder zu langer
-- Name (23514 aus dem CHECK) · Name vergeben (23505 aus dem eindeutigen Index).
CREATE FUNCTION public.join_bring_list_as_guest(p_list_id uuid, p_name text, p_symbol text)
RETURNS public.bring_participants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_household   uuid := public.guest_target_household('bring_list', p_list_id);
  v_participant public.bring_participants;
BEGIN
  IF NOT coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'not_a_guest' USING ERRCODE = '42501';
  END IF;
  IF v_household IS NULL THEN
    RAISE EXCEPTION 'list_not_shared' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.bring_participants (list_id, household_id, name, symbol, created_at)
  VALUES (p_list_id, v_household, btrim(p_name), p_symbol, clock_timestamp())
  RETURNING * INTO v_participant;
  RETURN v_participant;
END;
$$;
REVOKE ALL ON FUNCTION public.join_bring_list_as_guest(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_bring_list_as_guest(uuid, text, text) TO authenticated;

COMMIT;

-- -----------------------------------------------------------------
-- Rückroll (von Hand; beendet alle Freigaben von Mitbringlisten):
-- -----------------------------------------------------------------
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.join_bring_list_as_guest(uuid, text, text);
-- DROP POLICY IF EXISTS "Guests read their shared list" ON public.bring_lists;
-- DROP POLICY IF EXISTS "Guests read participants of their shared list" ON public.bring_participants;
-- DROP POLICY IF EXISTS "Guests use things of their shared list" ON public.bring_things;
-- DROP POLICY IF EXISTS "Guests use shares of their shared list" ON public.bring_shares;
-- DROP TRIGGER IF EXISTS trg_drop_guest_share ON public.bring_lists;
-- DELETE FROM public.guest_shares WHERE target_kind = 'bring_list';
-- ALTER TABLE public.guest_shares DROP CONSTRAINT guest_shares_target_kind_check;
-- ALTER TABLE public.guest_shares ADD CONSTRAINT guest_shares_target_kind_check
--   CHECK (target_kind IN ('shopping_list', 'packing_list', 'todo_list', 'pot'));
-- -- create_guest_share: Fassung aus 20261120113028 erneut einspielen.
-- COMMIT;
-- npx supabase migration repair --status reverted 20261204124609
