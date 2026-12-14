-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Tour" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "coverPath" TEXT,
    "floorplanPath" TEXT,
    "autopilotSeconds" INTEGER NOT NULL DEFAULT 5,
    "voiceEnabled" BOOLEAN NOT NULL DEFAULT true,
    "splatPath" TEXT,
    "transform" JSONB,
    "planCalibration" JSONB,
    "eyeHeight" REAL NOT NULL DEFAULT 1.6,
    "walkable" JSONB,
    "spawn" JSONB,
    "reconStatus" TEXT NOT NULL DEFAULT 'IDLE',
    "reconStage" TEXT,
    "reconProgress" INTEGER NOT NULL DEFAULT 0,
    "reconMessage" TEXT,
    "reconQuality" TEXT,
    "reconStartedAt" DATETIME,
    "reconFinishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Tour" ("autopilotSeconds", "coverPath", "createdAt", "eyeHeight", "floorplanPath", "id", "mode", "planCalibration", "slug", "spawn", "splatPath", "title", "transform", "updatedAt", "voiceEnabled", "walkable") SELECT "autopilotSeconds", "coverPath", "createdAt", "eyeHeight", "floorplanPath", "id", "mode", "planCalibration", "slug", "spawn", "splatPath", "title", "transform", "updatedAt", "voiceEnabled", "walkable" FROM "Tour";
DROP TABLE "Tour";
ALTER TABLE "new_Tour" RENAME TO "Tour";
CREATE UNIQUE INDEX "Tour_slug_key" ON "Tour"("slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
