-- Existing outfits may contain the same item more than once. Keep the oldest link.
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY outfit_id, item_id ORDER BY created_at NULLS LAST, id
  ) AS position
  FROM outfit_items
)
DELETE FROM outfit_items
WHERE id IN (SELECT id FROM ranked WHERE position > 1);

CREATE UNIQUE INDEX IF NOT EXISTS idx_outfit_items_unique_item
  ON outfit_items (outfit_id, item_id);
