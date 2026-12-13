-- CreateTable
CREATE TABLE "Tour" (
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tourId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "narrationText" TEXT,
    "narrationAudioPath" TEXT,
    "autopilotNote" TEXT,
    "planX" REAL,
    "planY" REAL,
    "photoPath" TEXT,
    "photoWidth" INTEGER,
    "photoHeight" INTEGER,
    "thumbPath" TEXT,
    "polygon" JSONB,
    "viewpoint" JSONB,
    CONSTRAINT "Room_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NavLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fromRoomId" TEXT NOT NULL,
    "toRoomId" TEXT NOT NULL,
    "x" REAL NOT NULL,
    "y" REAL NOT NULL,
    "arrow" TEXT NOT NULL DEFAULT 'STRAIGHT',
    "label" TEXT,
    CONSTRAINT "NavLink_fromRoomId_fkey" FOREIGN KEY ("fromRoomId") REFERENCES "Room" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "NavLink_toRoomId_fkey" FOREIGN KEY ("toRoomId") REFERENCES "Room" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InfoHotspot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tourId" TEXT NOT NULL,
    "roomId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "imagePath" TEXT,
    "icon" TEXT NOT NULL DEFAULT 'info',
    "x" REAL,
    "y" REAL,
    "position" JSONB,
    CONSTRAINT "InfoHotspot_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InfoHotspot_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Tour_slug_key" ON "Tour"("slug");
