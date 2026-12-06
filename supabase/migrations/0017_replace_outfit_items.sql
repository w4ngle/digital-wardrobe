CREATE OR REPLACE FUNCTION replace_outfit_items(p_outfit_id UUID, p_item_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM outfit_items WHERE outfit_id = p_outfit_id;
  INSERT INTO outfit_items (outfit_id, item_id)
  SELECT p_outfit_id, item_id FROM unnest(p_item_ids) AS item_id;
END;
$$;

REVOKE ALL ON FUNCTION replace_outfit_items(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION replace_outfit_items(UUID, UUID[]) TO service_role;

NOTIFY pgrst, 'reload schema';
