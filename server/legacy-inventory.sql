-- Offline downgrade only. Stop all writers and back up the database first.
BEGIN;
SELECT pg_advisory_xact_lock(71602002);
LOCK TABLE nk.inventory,nk.networks IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM nk.inventory WHERE plan IS NOT NULL) THEN
 RAISE EXCEPTION 'Existing legacy inventory, refusing downgrade';
 END IF;
END $$;
ALTER TABLE nk.inventory DROP CONSTRAINT normalized_inventory;
UPDATE nk.inventory SET plan=jsonb_build_object('version',1,'nets',
 (SELECT coalesce(jsonb_agg(data ORDER BY seq),'[]'::jsonb) FROM nk.networks));
DO $$ BEGIN
 IF (SELECT jsonb_array_length(plan->'nets') FROM nk.inventory)<>(SELECT count(*) FROM nk.networks)
 THEN RAISE EXCEPTION 'Inventory mismatch'; END IF;
END $$;
ALTER TABLE nk.inventory ALTER COLUMN plan SET NOT NULL;
DELETE FROM nk.networks;
COMMIT;
