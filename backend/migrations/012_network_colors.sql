-- C1: a network has a stored colour, lowercase #rrggbb. Existing networks get
-- the six colours the frontend palette gave them, by creation order (seq), so
-- nothing changes on screen; the seventh network starts the six again.
ALTER TABLE networks ADD COLUMN color text;
UPDATE networks n SET color = (ARRAY['#2f6fdb','#9a4fc7','#c2542d','#3a8f3a','#c0306b','#6b7a1f'])[((o.rn - 1) % 6) + 1]
FROM (SELECT id, row_number() OVER (ORDER BY seq) AS rn FROM networks) o WHERE o.id = n.id;
ALTER TABLE networks ALTER COLUMN color SET NOT NULL;
ALTER TABLE networks ADD CONSTRAINT networks_color_format CHECK (color ~ '^#[0-9a-f]{6}$');
