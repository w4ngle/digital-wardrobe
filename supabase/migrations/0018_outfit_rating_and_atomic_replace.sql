-- Replace the old +/-1 signal with one five-point rating.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.outfits'::regclass
      AND conname = 'outfits_rating_check'
      AND pg_get_constraintdef(oid) LIKE '%-1%'
  ) THEN
    ALTER TABLE outfits DROP CONSTRAINT outfits_rating_check;
    UPDATE outfits SET rating = CASE WHEN rating = 1 THEN 5 WHEN rating = -1 THEN 2 ELSE rating END
    WHERE rating IN (-1, 1);
  END IF;
END $$;
ALTER TABLE outfits DROP CONSTRAINT IF EXISTS outfits_rating_check;
ALTER TABLE outfits ADD CONSTRAINT outfits_rating_check CHECK (rating IS NULL OR rating BETWEEN 1 AND 5);

CREATE OR REPLACE FUNCTION replace_outfit_items(p_outfit_id UUID, p_item_ids UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM outfits WHERE id = p_outfit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Образ не найден'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_item_ids) AS requested(id) LEFT JOIN items ON items.id = requested.id WHERE items.id IS NULL OR COALESCE(items.availability, 'available') <> 'available') THEN
    RAISE EXCEPTION 'В образе есть недоступная или удалённая вещь';
  END IF;
  DELETE FROM outfit_items WHERE outfit_id = p_outfit_id;
  INSERT INTO outfit_items (outfit_id, item_id) SELECT p_outfit_id, item_id FROM unnest(p_item_ids) AS item_id;
END; $$;

REVOKE ALL ON FUNCTION replace_outfit_items(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION replace_outfit_items(UUID, UUID[]) TO service_role;
NOTIFY pgrst, 'reload schema';
