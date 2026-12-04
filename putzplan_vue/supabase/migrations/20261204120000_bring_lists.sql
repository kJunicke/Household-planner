-- =================================================================
-- MITBRINGLISTEN: Liste, Teilnehmer, Sache, Anteil
-- =================================================================
-- CONTEXT.md § Mitbringliste.
--
-- 1. `bring_lists` — eine Liste je Anlass.
-- 2. `bring_participants` — wer mitmacht: Name (je Liste eindeutig ohne
--    Groß-/Kleinschreibung), Tier, bei Haushaltsmitgliedern `user_id`.
--    Mitglieder trägt die Datenbank ein, beim Anlegen der Liste und, wer
--    später in den Haushalt kommt, über `join_bring_lists`.
-- 3. `bring_things` — was gebraucht wird, mit Menge und Notiz für alle.
-- 4. `bring_shares` — was ein Teilnehmer von einer Sache mitbringt, mit seiner
--    Notiz und seinem Häkchen. Eine Zeile je Sache und Teilnehmer: zwei
--    Leute überschreiben sich nie.
--
-- Jede Zeile trägt `household_id`, RLS prüft den Haushalt wie überall. Die
-- zusammengesetzten Fremdschlüssel halten Haushalt, Sache und Teilnehmer in
-- derselben Liste.
--
-- Nur neue Objekte: bestehende Tabellen und Funktionen bleiben unverändert.
-- =================================================================

BEGIN;

SET LOCAL search_path = public, pg_temp;

-- -----------------------------------------------------------------
-- 1. Tabellen
-- -----------------------------------------------------------------
CREATE TABLE public.bring_lists (
  list_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(household_id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bring_lists_name_len CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  -- Ziel der zusammengesetzten Fremdschlüssel unten.
  CONSTRAINT bring_lists_list_household_key UNIQUE (list_id, household_id)
);
CREATE INDEX bring_lists_household_idx ON public.bring_lists (household_id);

-- `symbol` ist ein Emoji. Die Auswahl der Tiere gehört der App, deshalb keine
-- feste Liste im CHECK.
CREATE TABLE public.bring_participants (
  participant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id        UUID NOT NULL,
  household_id   UUID NOT NULL,
  name           TEXT NOT NULL,
  symbol         TEXT NOT NULL,
  user_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bring_participants_name_len CHECK (length(btrim(name)) BETWEEN 1 AND 50),
  CONSTRAINT bring_participants_symbol_len CHECK (length(symbol) BETWEEN 1 AND 16),
  CONSTRAINT bring_participants_list_fkey FOREIGN KEY (list_id, household_id)
    REFERENCES public.bring_lists (list_id, household_id) ON DELETE CASCADE,
  CONSTRAINT bring_participants_list_participant_key UNIQUE (list_id, participant_id),
  CONSTRAINT bring_participants_list_user_key UNIQUE (list_id, user_id)
);
CREATE UNIQUE INDEX bring_participants_name_key
  ON public.bring_participants (list_id, lower(btrim(name)));
CREATE INDEX bring_participants_household_idx ON public.bring_participants (household_id);

CREATE TABLE public.bring_things (
  thing_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id      UUID NOT NULL,
  household_id UUID NOT NULL,
  name         TEXT NOT NULL,
  need         INTEGER NOT NULL DEFAULT 1,
  note         TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bring_things_name_len CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  CONSTRAINT bring_things_need_range CHECK (need BETWEEN 1 AND 9999),
  CONSTRAINT bring_things_note_len CHECK (length(note) <= 1000),
  CONSTRAINT bring_things_list_fkey FOREIGN KEY (list_id, household_id)
    REFERENCES public.bring_lists (list_id, household_id) ON DELETE CASCADE,
  CONSTRAINT bring_things_list_thing_key UNIQUE (list_id, thing_id)
);
-- Gleicher Name, gleiche Sache.
CREATE UNIQUE INDEX bring_things_name_key ON public.bring_things (list_id, lower(btrim(name)));
CREATE INDEX bring_things_household_idx ON public.bring_things (household_id);

-- `got`: schon besorgt. Die App zeigt das Häkchen nur der Person selbst; das
-- ist Anzeige, kein Schutz.
CREATE TABLE public.bring_shares (
  thing_id       UUID NOT NULL,
  participant_id UUID NOT NULL,
  list_id        UUID NOT NULL,
  household_id   UUID NOT NULL,
  count          INTEGER NOT NULL DEFAULT 0,
  note           TEXT NOT NULL DEFAULT '',
  got            BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thing_id, participant_id),
  CONSTRAINT bring_shares_count_range CHECK (count BETWEEN 0 AND 9999),
  CONSTRAINT bring_shares_note_len CHECK (length(note) <= 1000),
  CONSTRAINT bring_shares_list_fkey FOREIGN KEY (list_id, household_id)
    REFERENCES public.bring_lists (list_id, household_id) ON DELETE CASCADE,
  CONSTRAINT bring_shares_thing_fkey FOREIGN KEY (list_id, thing_id)
    REFERENCES public.bring_things (list_id, thing_id) ON DELETE CASCADE,
  CONSTRAINT bring_shares_participant_fkey FOREIGN KEY (list_id, participant_id)
    REFERENCES public.bring_participants (list_id, participant_id) ON DELETE CASCADE
);
CREATE INDEX bring_shares_list_participant_idx ON public.bring_shares (list_id, participant_id);
CREATE INDEX bring_shares_household_idx ON public.bring_shares (household_id);

-- `updated_at` setzt die Datenbank, bei gesperrter Zeile und deshalb je Zeile
-- aufsteigend. Der Client erkennt daran verspätete Meldungen eigener, längst
-- überholter Tipps.
CREATE FUNCTION public.touch_bring_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_bring_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_touch_bring_thing
  BEFORE INSERT OR UPDATE ON public.bring_things
  FOR EACH ROW EXECUTE FUNCTION public.touch_bring_row();
CREATE TRIGGER trg_touch_bring_share
  BEFORE INSERT OR UPDATE ON public.bring_shares
  FOR EACH ROW EXECUTE FUNCTION public.touch_bring_row();

-- -----------------------------------------------------------------
-- 2. Zugriff
-- -----------------------------------------------------------------
ALTER TABLE public.bring_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bring_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bring_things ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bring_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members use their household bring lists"
  ON public.bring_lists FOR ALL TO authenticated
  USING (household_id = get_user_household_id((SELECT auth.uid())))
  WITH CHECK (household_id = get_user_household_id((SELECT auth.uid())));

CREATE POLICY "Members use their household bring things"
  ON public.bring_things FOR ALL TO authenticated
  USING (household_id = get_user_household_id((SELECT auth.uid())))
  WITH CHECK (household_id = get_user_household_id((SELECT auth.uid())));

CREATE POLICY "Members use their household bring shares"
  ON public.bring_shares FOR ALL TO authenticated
  USING (household_id = get_user_household_id((SELECT auth.uid())))
  WITH CHECK (household_id = get_user_household_id((SELECT auth.uid())));

-- Teilnehmer schreibt nur die Datenbank.
CREATE POLICY "Members read their household bring participants"
  ON public.bring_participants FOR SELECT TO authenticated
  USING (household_id = get_user_household_id((SELECT auth.uid())));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.bring_participants FROM authenticated;

-- anon braucht keine der Tabellen (Gäste sind angemeldete anonyme Sitzungen).
REVOKE ALL ON public.bring_lists, public.bring_participants, public.bring_things, public.bring_shares
  FROM anon;

-- Realtime: DELETE-Ereignisse tragen sonst nur den PK, und der
-- `household_id`-Filter verwürfe sie.
ALTER TABLE public.bring_lists REPLICA IDENTITY FULL;
ALTER TABLE public.bring_participants REPLICA IDENTITY FULL;
ALTER TABLE public.bring_things REPLICA IDENTITY FULL;
ALTER TABLE public.bring_shares REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime
  ADD TABLE public.bring_lists, public.bring_participants, public.bring_things, public.bring_shares;

-- -----------------------------------------------------------------
-- 3. Mitglieder sind von selbst Teilnehmer
-- -----------------------------------------------------------------
-- Anzeigename (heißt schon jemand so, mit Nummer: „Kim 2“) und das erste freie
-- Tier; sind alle vergeben, fängt die Reihe von vorn an. Wer schon Teilnehmer
-- ist, bleibt es. Trifft die Zeile auf eine gleichzeitige, entsteht keine: der
-- nächste Aufruf holt es nach.
CREATE FUNCTION public.add_member_to_bring_list(p_list_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_animals text[] := ARRAY['🦊', '🐻', '🐸', '🦉', '🐙', '🐝', '🦔', '🐧', '🦄', '🐢'];
  v_house   uuid;
  v_base    text;
  v_name    text;
  v_symbol  text;
  v_taken   integer;
  v_n       integer := 1;
BEGIN
  SELECT m.household_id, left(coalesce(nullif(btrim(m.display_name), ''), 'Mitglied'), 50)
  INTO v_house, v_base
  FROM public.household_members m
  JOIN public.bring_lists l ON l.household_id = m.household_id
  WHERE l.list_id = p_list_id AND m.user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_name := v_base;
  WHILE EXISTS (
    SELECT 1 FROM public.bring_participants
    WHERE list_id = p_list_id AND lower(btrim(name)) = lower(btrim(v_name))
  ) LOOP
    v_n := v_n + 1;
    v_name := left(v_base, 50 - length(v_n::text) - 1) || ' ' || v_n;
  END LOOP;

  SELECT a.symbol INTO v_symbol
  FROM unnest(v_animals) WITH ORDINALITY AS a(symbol, ord)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.bring_participants p WHERE p.list_id = p_list_id AND p.symbol = a.symbol
  )
  ORDER BY a.ord
  LIMIT 1;
  IF v_symbol IS NULL THEN
    SELECT count(*) INTO v_taken FROM public.bring_participants WHERE list_id = p_list_id;
    v_symbol := v_animals[v_taken % cardinality(v_animals) + 1];
  END IF;

  INSERT INTO public.bring_participants (list_id, household_id, name, symbol, user_id, created_at)
  VALUES (p_list_id, v_house, v_name, v_symbol, p_user_id, clock_timestamp())
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.add_member_to_bring_list(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.add_members_to_new_bring_list()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid;
BEGIN
  FOR v_user IN
    SELECT user_id FROM public.household_members
    WHERE household_id = NEW.household_id
    ORDER BY joined_at NULLS LAST, user_id
  LOOP
    PERFORM public.add_member_to_bring_list(NEW.list_id, v_user);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.add_members_to_new_bring_list() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_add_members_to_new_bring_list
  AFTER INSERT ON public.bring_lists
  FOR EACH ROW EXECUTE FUNCTION public.add_members_to_new_bring_list();

-- Wer nach dem Anlegen in den Haushalt kam, wird Teilnehmer aller seiner
-- Listen, sobald die App sie lädt. Liefert die eigenen Teilnehmer.
CREATE FUNCTION public.join_bring_lists()
RETURNS SETOF public.bring_participants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_house uuid := public.get_user_household_id(auth.uid());
  v_list  uuid;
BEGIN
  IF v_house IS NULL THEN
    RAISE EXCEPTION 'not_a_member' USING ERRCODE = '42501';
  END IF;
  FOR v_list IN
    SELECT l.list_id FROM public.bring_lists l
    WHERE l.household_id = v_house
      AND NOT EXISTS (
        SELECT 1 FROM public.bring_participants p
        WHERE p.list_id = l.list_id AND p.user_id = v_uid
      )
  LOOP
    PERFORM public.add_member_to_bring_list(v_list, v_uid);
  END LOOP;
  RETURN QUERY
    SELECT * FROM public.bring_participants p
    WHERE p.household_id = v_house AND p.user_id = v_uid;
END;
$$;
REVOKE ALL ON FUNCTION public.join_bring_lists() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_bring_lists() TO authenticated;

-- -----------------------------------------------------------------
-- 4. Sache hinzufügen
-- -----------------------------------------------------------------
-- Gibt es den Namen auf der Liste schon, kommt die Menge dort dazu, auch wenn
-- zwei Leute dieselbe Sache gleichzeitig eintragen. `p_raise` = false („Bring
-- ich mit“): die gebrauchte Menge bleibt, der eigene Anteil steigt. Läuft mit
-- den Rechten des Aufrufers: RLS entscheidet, wessen Liste das ist. Ohne
-- Zugriff kommt keine Zeile zurück.
CREATE FUNCTION public.add_bring_thing(p_list_id uuid, p_name text, p_need integer, p_raise boolean)
RETURNS SETOF public.bring_things
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  INSERT INTO public.bring_things AS t (list_id, household_id, name, need)
  SELECT l.list_id, l.household_id, btrim(p_name), p_need
  FROM public.bring_lists l
  WHERE l.list_id = p_list_id
  ON CONFLICT (list_id, lower(btrim(name))) DO UPDATE
    SET need = CASE WHEN p_raise THEN least(t.need + excluded.need, 9999) ELSE t.need END
  RETURNING t.*;
$$;
REVOKE ALL ON FUNCTION public.add_bring_thing(uuid, text, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_bring_thing(uuid, text, integer, boolean) TO authenticated;

COMMIT;

-- -----------------------------------------------------------------
-- Rückroll (von Hand; löscht alle Mitbringlisten):
-- -----------------------------------------------------------------
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.add_bring_thing(uuid, text, integer, boolean);
-- DROP FUNCTION IF EXISTS public.join_bring_lists();
-- DROP TABLE IF EXISTS public.bring_shares, public.bring_things, public.bring_participants, public.bring_lists;
-- DROP FUNCTION IF EXISTS public.add_members_to_new_bring_list();
-- DROP FUNCTION IF EXISTS public.add_member_to_bring_list(uuid, uuid);
-- DROP FUNCTION IF EXISTS public.touch_bring_row();
-- COMMIT;
-- npx supabase migration repair --status reverted 20261204120000
