-- C2: where each rack stands in its node's room, as rows of at most five
-- places. Presentation data only: separate from installed topology, saved
-- plans and revisions (saving places never changes a revision); the last write
-- wins. A place exists only for a rack the user has arranged. A place follows
-- its rack on delete; a place left behind by a rack moved to another node is
-- not returned (the read joins on the rack's node).
CREATE TABLE node_rack_places (
    node_id text NOT NULL REFERENCES location_nodes(id) ON DELETE CASCADE,
    rack_id text PRIMARY KEY REFERENCES racks(id) ON DELETE CASCADE,
    row integer NOT NULL CHECK (row >= 1),
    col integer NOT NULL CHECK (col BETWEEN 1 AND 5),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (node_id, row, col)
);
