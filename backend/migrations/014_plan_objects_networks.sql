-- 2b part 2: a recorded plan can change the networks of an installed router or
-- firewall (Networks…), which plan_objects lists as the change "networks".
-- The old check was created inline in 007 and so has its default name.
-- Two-version safe: the previous app writes only the three older changes.
ALTER TABLE plan_objects DROP CONSTRAINT plan_objects_change_check;
ALTER TABLE plan_objects ADD CONSTRAINT plan_objects_change_check
    CHECK (change IN ('added','moved','removed','networks'));
