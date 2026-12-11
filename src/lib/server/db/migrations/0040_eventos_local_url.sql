-- Link opcional do local (Google Maps / Waze) no evento.
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "location_url" text;
