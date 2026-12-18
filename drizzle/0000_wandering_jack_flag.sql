CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`photo` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`content` text NOT NULL
);
