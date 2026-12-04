DROP TABLE `radio_station_tag`;--> statement-breakpoint
-- FTS5 trigram index was removed from the catalog (name search now uses instr on name_lower).
DROP TABLE IF EXISTS `radio_station_fts`;
