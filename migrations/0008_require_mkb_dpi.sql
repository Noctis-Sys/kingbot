-- Require a DPI on every Mouse & Keyboard row, and keep it NULL on Controller rows.
-- 0005 allowed a NULL DPI on Mouse & Keyboard; /setsens already refuses one, and this moves that rule into the schema.
-- SQLite can't alter a CHECK in place, so each table is rebuilt: create, copy, drop, rename.
-- Verified before writing (2026-12-13): no existing row violates the new CHECK, local or remote.

PRAGMA defer_foreign_keys = true;

CREATE TABLE sens_data_new (
	slug TEXT NOT NULL,
	type TEXT NOT NULL CHECK (type IN ('Controller', 'Mouse & Keyboard')),
	x_axis TEXT NOT NULL,
	y_axis TEXT NOT NULL,
	-- Unix seconds; NULL means the date of the last change is unknown
	updated_at INTEGER,
	dpi INTEGER,
	CHECK ((type = 'Mouse & Keyboard' AND dpi IS NOT NULL AND dpi > 0) OR (type = 'Controller' AND dpi IS NULL)),
	PRIMARY KEY (slug, type),
	FOREIGN KEY (slug) REFERENCES hero_roster (slug) ON DELETE RESTRICT
);

INSERT INTO sens_data_new (slug, type, x_axis, y_axis, updated_at, dpi)
SELECT slug, type, x_axis, y_axis, updated_at, dpi FROM sens_data;

DROP TABLE sens_data;

ALTER TABLE sens_data_new RENAME TO sens_data;

-- The "All Characters" rows
CREATE TABLE global_sens_data_new (
	type TEXT PRIMARY KEY NOT NULL CHECK (type IN ('Controller', 'Mouse & Keyboard')),
	x_axis TEXT NOT NULL,
	y_axis TEXT NOT NULL,
	-- Unix seconds; NULL means the date of the last change is unknown
	updated_at INTEGER,
	dpi INTEGER,
	CHECK ((type = 'Mouse & Keyboard' AND dpi IS NOT NULL AND dpi > 0) OR (type = 'Controller' AND dpi IS NULL))
);

INSERT INTO global_sens_data_new (type, x_axis, y_axis, updated_at, dpi)
SELECT type, x_axis, y_axis, updated_at, dpi FROM global_sens_data;

DROP TABLE global_sens_data;

ALTER TABLE global_sens_data_new RENAME TO global_sens_data;

PRAGMA defer_foreign_keys = false;
