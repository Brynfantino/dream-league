-- Consolidate player spelling variants into one identity name each.
-- Spreadsheet imports introduced typos; Player Profile / Records merge
-- careers by exact players.name.

-- Davis Keillor-Dunn: "KELLIOR" typo and missing hyphen.
update public.players
set name = 'DAVIS KEILLOR-DUNN'
where name in ('DAVIS KELLIOR-DUNN', 'DAVIS KEILLOR DUNN');

-- Mohamed Salah: extra "m" in Mohamed.
update public.players
set name = 'MOHAMED SALAH'
where name = 'MOHAMMED SALAH';
