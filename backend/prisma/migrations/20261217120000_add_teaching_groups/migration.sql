-- CreateTable
CREATE TABLE "TeachingGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "TeachingGroupMember" (
    "groupId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,

    PRIMARY KEY ("groupId", "studentId"),
    CONSTRAINT "TeachingGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TeachingGroup" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeachingGroupMember_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TeachingGroup_name_key" ON "TeachingGroup"("name");

