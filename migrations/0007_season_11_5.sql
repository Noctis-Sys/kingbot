-- Season 11.5 (2026-12-11): add Nightcrawler (S11) and Dracula (S11.5) to the roster,
-- and pick up sens profiles added on Nightbot since 0004.
-- Source: nightbot.tv/t/kingsman265_twitch/commands, read 2026-12-12.
-- updated_at is each Nightbot command's last edit (Unix seconds, dates in UTC); dpi is !dpi (800).

INSERT INTO
	hero_roster (slug, name)
VALUES
	('nightcrawler', 'Nightcrawler'),
	('dracula', 'Dracula')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO
	sens_data (slug, type, x_axis, y_axis, dpi, updated_at)
VALUES
	('devil_dinosaur', 'Mouse & Keyboard', '4.5', '4.5', 800, 1797122622), -- 2026-12-13, !sensdevildinosaur
	('psylocke', 'Mouse & Keyboard', '1.4', '1.4', 800, 1797122714), -- 2026-12-13, new M&K profile; Controller row unchanged
	('spider_man', 'Mouse & Keyboard', '0.8', '0.8', 800, 1796857379) -- 2026-12-09, new M&K profile; Controller row unchanged
ON CONFLICT (slug, type) DO UPDATE SET
	x_axis = excluded.x_axis,
	y_axis = excluded.y_axis,
	dpi = excluded.dpi,
	updated_at = excluded.updated_at;