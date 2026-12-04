-- =================================================================
-- MITBRINGLISTEN: Notizen für die ganze Liste
-- =================================================================
-- CONTEXT.md § Mitbringliste. Dieselbe Spalte wie bei Packlisten und To-do.
-- Die Zugriffsregeln der Liste gelten schon: Mitglieder schreiben, Gäste lesen.
-- =================================================================

ALTER TABLE public.bring_lists
  ADD COLUMN notes TEXT,
  ADD CONSTRAINT bring_lists_notes_length CHECK (notes IS NULL OR length(notes) <= 5000);

-- Rückroll (von Hand; löscht die Notizen):
-- ALTER TABLE public.bring_lists DROP COLUMN notes;
-- npx supabase migration repair --status reverted 20261204180000
