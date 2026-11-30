-- Consolidate Davis Keillor-Dunn spelling variants into one identity name.
-- Spreadsheet imports used "KELLIOR" and a space instead of the hyphen.
-- Player Profile / Records merge careers by exact players.name.

update public.players
set name = 'DAVIS KEILLOR-DUNN'
where name in ('DAVIS KELLIOR-DUNN', 'DAVIS KEILLOR DUNN');
