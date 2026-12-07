CREATE TABLE "AppRelease" (
    "id" TEXT NOT NULL DEFAULT 'stable',
    "version" TEXT NOT NULL,
    "downloadUrl" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppRelease_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AppRelease_stable" CHECK ("id" = 'stable')
);
