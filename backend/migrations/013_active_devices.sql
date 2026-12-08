-- 2b, active devices: a device type on the kinds that already work (switch:
-- switch, router, firewall, server, other; panel: panel, lancast), the extra
-- networks of a router or firewall, and a half of a unit.
--
-- Rows from before 2b become switch or panel by kind, full width, with no
-- extra networks. rack_occupancy gets a slot (left or right): every existing
-- row is a full-width device, so it keeps its row as left and gains a right
-- copy; the primary key becomes (rack_id, unit, slot). A full-width device
-- takes both slots of each unit, a half one takes its own, so a unit holds one
-- full device or at most one left and one right.
--
-- The shape check mirrors topology.Validate (role by type, text, half). The
-- extra networks of equipment_networks are only for a router or firewall (a
-- composite foreign key); that they differ from the device's own network is
-- checked by Validate. Deploy takes a backup first: this rewrites
-- rack_occupancy's key. 013 is not two-version safe: an old app can neither
-- write occupancy without a slot nor read shared units, so a rollback after
-- 013 is a restore of the pre-013 backup (docs/decisions.md).

-- Preflight: a row the shape check below would refuse stops the migration
-- before anything changes (like 003 and 004), naming the equipment.
DO $$
DECLARE bad text;
BEGIN
    SELECT string_agg(id, ', ' ORDER BY id) INTO bad FROM equipment
     WHERE (kind = 'switch' AND role NOT IN ('access','aggregation','backbone'))
        OR (kind = 'panel' AND role <> 'passive');
    IF bad IS NOT NULL THEN
        RAISE EXCEPTION 'migration 013 cannot type this equipment: % (a switch must have role access, aggregation or backbone, a panel role passive). Fix the roles, or restore the backup, and migrate again.', bad;
    END IF;
END $$;

ALTER TABLE equipment
    ADD COLUMN device_type text,
    ADD COLUMN device_text text,
    ADD COLUMN half text;

UPDATE equipment SET device_type = kind WHERE kind IN ('switch','panel');

ALTER TABLE equipment
    ADD CONSTRAINT equipment_device_shape CHECK (
        COALESCE(((kind = 'switch'
            AND ((device_type = 'switch' AND role IN ('access','aggregation','backbone'))
              OR (device_type IN ('router','firewall') AND role = 'backbone')
              OR (device_type IN ('server','other') AND role = 'access')))
         OR (kind = 'panel' AND device_type IN ('panel','lancast') AND role = 'passive')
         OR (kind IN ('hdf','rack_item') AND device_type IS NULL)), false)
        AND ((device_type = 'other' AND device_text IS NOT NULL AND length(device_text) BETWEEN 1 AND 100)
             OR (device_type IS DISTINCT FROM 'other' AND device_text IS NULL))
        AND (half IS NULL OR (half IN ('left','right') AND height = 1 AND kind <> 'hdf'))),
    ADD CONSTRAINT equipment_id_device_type_key UNIQUE (id, device_type);

-- A row written without a type (by a tool from before 2b) reads as switch or
-- panel by kind, like the backfill above.
CREATE FUNCTION equipment_default_device_type() RETURNS trigger AS $$
BEGIN
    IF NEW.device_type IS NULL AND NEW.kind IN ('switch','panel') THEN
        NEW.device_type := NEW.kind;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER equipment_default_device_type BEFORE INSERT ON equipment
    FOR EACH ROW EXECUTE FUNCTION equipment_default_device_type();

CREATE TABLE equipment_networks (
    equipment_id text NOT NULL,
    device_type  text NOT NULL CHECK (device_type IN ('router','firewall')),
    network_id   text NOT NULL REFERENCES networks(id),
    PRIMARY KEY (equipment_id, network_id),
    FOREIGN KEY (equipment_id, device_type) REFERENCES equipment(id, device_type) ON DELETE CASCADE
);

ALTER TABLE rack_occupancy ADD COLUMN slot text NOT NULL DEFAULT 'left' CHECK (slot IN ('left','right'));
ALTER TABLE rack_occupancy ALTER COLUMN slot DROP DEFAULT;
ALTER TABLE rack_occupancy DROP CONSTRAINT rack_occupancy_pkey;
INSERT INTO rack_occupancy (equipment_id, rack_id, unit, slot) SELECT equipment_id, rack_id, unit, 'right' FROM rack_occupancy;
ALTER TABLE rack_occupancy ADD PRIMARY KEY (rack_id, unit, slot);

-- Device models (used by the models page): the type a model creates.
ALTER TABLE switch_models
    ADD COLUMN device_type text NOT NULL DEFAULT 'switch' CHECK (device_type IN ('switch','router','firewall','server','other')),
    ADD COLUMN device_text text,
    ADD CONSTRAINT switch_models_device_text CHECK (
        (device_type = 'other' AND device_text IS NOT NULL AND length(device_text) BETWEEN 1 AND 100)
        OR (device_type <> 'other' AND device_text IS NULL));
