-- Les rendez-vous existants conservent leur userId. Les nouvelles réservations
-- administratives peuvent être créées pour une cliente sans compte.
ALTER TABLE "Appointment" ALTER COLUMN "userId" DROP NOT NULL;
