-- Consolidate player spelling variants into one identity name each.
-- Spreadsheet imports introduced typos, nickname forms, and inconsistent
-- hyphenation. Player Profile / Records merge careers by exact players.name.

update public.players set name = 'DAVIS KEILLOR-DUNN'
where name in ('DAVIS KELLIOR-DUNN', 'DAVIS KEILLOR DUNN');

update public.players set name = 'MOHAMED SALAH'
where name = 'MOHAMMED SALAH';

update public.players set name = 'GABRIEL MAGALHAES'
where name = 'GABRIEL MAGAELHAES';

update public.players set name = 'KELECHI IHEANACHO'
where name = 'KELECHI IHEANCHO';

update public.players set name = 'ROBERTO FIRMINO'
where name = 'ROBERTO FIRMINIO';

update public.players set name = 'NICOLAS JACKSON'
where name = 'NICHOLAS JACKSON';

update public.players set name = 'GEORGINIO RUTTER'
where name = 'GEORGINO RUTTER';

update public.players set name = 'MAXWEL CORNET'
where name = 'MAXWELL CORNET';

update public.players set name = 'RIYAD MAHREZ'
where name = 'RIYADH MAHREZ';

update public.players set name = 'ADAM PHILLIPS'
where name = 'ADAM PHILIPS';

update public.players set name = 'YOANE WISSA'
where name = 'YOANNE WISSA';

update public.players set name = 'MALLIK WILKS'
where name = 'MALIK WILKS';

update public.players set name = 'KYLE WOOTTON'
where name = 'KYLE WOOTON';

update public.players set name = 'ALEKSANDER MITROVIC'
where name = 'ALEXSANDER MITROVIC';

update public.players set name = 'ALEXANDER ISAK'
where name in ('ALEKSANDER ISAK', 'ALEXSANDER ISAK');

update public.players set name = 'VIRGIL VAN DIJK'
where name = 'VIRGIL VAN DJIK';

update public.players set name = 'SAID BENRAHMA'
where name = 'SAID BENRHAMA';

update public.players set name = 'KIEFFER MOORE'
where name = 'KEIFFER MOORE';

update public.players set name = 'RAUL JIMENEZ'
where name = 'RAUL JIMINEZ';

update public.players set name = 'BRYAN MBEUMO'
where name = 'BRYAN MBUEMO';

update public.players set name = 'BUKAYO SAKA'
where name = 'BUKAYA SAKA';

update public.players set name = 'DIOGO JOTA'
where name = 'DIEGO JOTA';

update public.players set name = 'DANILO ORSI'
where name = 'DANIEL ORSI';

update public.players set name = 'ALEXIS MAC ALLISTER'
where name in ('ALEXIS MACALLISTER', 'ALEX MAC ALLISTER');

update public.players set name = 'BRANDON THOMAS-ASANTE'
where name = 'BRANDON THOMAS ASANTE';

update public.players set name = 'DOMINIC CALVERT-LEWIN'
where name = 'DOMINIC CALVERT LEWIN';

update public.players set name = 'SON HEUNG-MIN'
where name in ('HEUNG MIN SON', 'HEUNG MIN-SON', 'HEUNG-MIN SON');

update public.players set name = 'JEAN-PHILIPPE MATETA'
where name = 'JEAN PHILIPPE MATETA';

update public.players set name = 'JONSON CLARKE-HARRIS'
where name = 'JONSON CLARKE HARRIS';

update public.players set name = 'KIERNAN DEWSBURY-HALL'
where name = 'KIERNAN DEWSBURY HALL';

update public.players set name = 'KI-JANA HOEVER'
where name = 'KI JANA HOEVER';

update public.players set name = 'PIERRE-EMERICK AUBAMEYANG'
where name = 'PIERRE EMERICK AUBAMEYANG';

update public.players set name = 'RICKY-JADE JONES'
where name = 'RICKY JADE-JONES';

update public.players set name = 'MATT GODDEN'
where name = 'MATTY GODDEN';

update public.players set name = 'ELLIOT LEE'
where name = 'ELLIOTT LEE';

update public.players set name = 'ELLIOT NEVITT'
where name = 'ELLIOTT NEVITT';

update public.players set name = 'JOE TAYLOR'
where name = 'JOEY TAYLOR';
