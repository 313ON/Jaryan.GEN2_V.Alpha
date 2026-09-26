CREATE TABLE "SiteLocation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "locationIdentity" TEXT NOT NULL,
    "latitudeDeg" DECIMAL(10,7) NOT NULL,
    "longitudeDeg" DECIMAL(10,7) NOT NULL,
    "state" TEXT NOT NULL,
    "source" TEXT,
    "provenance" JSONB NOT NULL,
    "boundary" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SiteLocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SiteLocation_projectId_key" ON "SiteLocation"("projectId");
ALTER TABLE "SiteLocation" ADD CONSTRAINT "SiteLocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Structure" ADD COLUMN "siteLocationId" TEXT;
CREATE INDEX "Structure_siteLocationId_idx" ON "Structure"("siteLocationId");
ALTER TABLE "Structure" ADD CONSTRAINT "Structure_siteLocationId_fkey" FOREIGN KEY ("siteLocationId") REFERENCES "SiteLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
