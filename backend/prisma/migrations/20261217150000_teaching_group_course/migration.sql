-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_TeachingGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "course" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TeachingGroup_course_fkey" FOREIGN KEY ("course") REFERENCES "Course" ("name") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_TeachingGroup" ("createdAt", "id", "name") SELECT "createdAt", "id", "name" FROM "TeachingGroup";
DROP TABLE "TeachingGroup";
ALTER TABLE "new_TeachingGroup" RENAME TO "TeachingGroup";
CREATE UNIQUE INDEX "TeachingGroup_name_key" ON "TeachingGroup"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

