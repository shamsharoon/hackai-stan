-- CreateEnum
CREATE TYPE "MapStatus" AS ENUM ('MAPPING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "ResearchRunKind" AS ENUM ('MAP_RESEARCH', 'PAST_JOBS', 'SECOND_HOP', 'GROW');

-- CreateEnum
CREATE TYPE "ResearchRunStatus" AS ENUM ('RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "PersonKind" AS ENUM ('KNOWN', 'TO_MEET');

-- CreateEnum
CREATE TYPE "AffiliationKind" AS ENUM ('NOW', 'BEFORE', 'COLLAB');

-- CreateEnum
CREATE TYPE "Goal" AS ENUM ('PROMOTE', 'PARTNER', 'RETAIL');

-- CreateEnum
CREATE TYPE "SearchOutcome" AS ENUM ('direct', 'second_hop', 'none');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagicLinkToken" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MagicLinkToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Map" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "links" TEXT[],
    "audienceFileName" TEXT,
    "status" "MapStatus" NOT NULL DEFAULT 'MAPPING',
    "creditsUsed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Map_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchRun" (
    "id" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "searchId" TEXT,
    "kind" "ResearchRunKind" NOT NULL,
    "status" "ResearchRunStatus" NOT NULL DEFAULT 'RUNNING',
    "autumnTaskId" TEXT,
    "rowsCursor" TEXT,
    "message" TEXT,
    "rowsSaved" INTEGER NOT NULL DEFAULT 0,
    "creditsUsed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "identityKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PersonKind" NOT NULL DEFAULT 'KNOWN',
    "hop" INTEGER NOT NULL DEFAULT 1,
    "viaPersonId" TEXT,
    "profileLinks" TEXT[],
    "email" TEXT,
    "handle" TEXT,
    "platform" TEXT,
    "relation" TEXT,
    "sharedContext" TEXT,
    "interactions" JSONB NOT NULL,
    "currentRole" TEXT,
    "sources" JSONB NOT NULL,
    "cached" BOOLEAN NOT NULL DEFAULT false,
    "suggestion" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Affiliation" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "entityKey" TEXT NOT NULL,
    "kind" "AffiliationKind" NOT NULL,
    "role" TEXT,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Search" (
    "id" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "userId" TEXT,
    "goal" "Goal" NOT NULL,
    "query" TEXT NOT NULL,
    "target" JSONB,
    "outcome" "SearchOutcome",
    "paths" JSONB NOT NULL,
    "draft" JSONB,
    "creditsUsed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Search_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CachedPerson" (
    "id" TEXT NOT NULL,
    "keys" TEXT[],
    "data" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CachedPerson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CachedCompany" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CachedCompany_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "MagicLinkToken_tokenHash_key" ON "MagicLinkToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "McpKey_keyHash_key" ON "McpKey"("keyHash");

-- CreateIndex
CREATE INDEX "McpKey_userId_idx" ON "McpKey"("userId");

-- CreateIndex
CREATE INDEX "Map_ownerId_idx" ON "Map"("ownerId");

-- CreateIndex
CREATE INDEX "ResearchRun_mapId_idx" ON "ResearchRun"("mapId");

-- CreateIndex
CREATE INDEX "ResearchRun_searchId_idx" ON "ResearchRun"("searchId");

-- CreateIndex
CREATE UNIQUE INDEX "Person_mapId_identityKey_key" ON "Person"("mapId", "identityKey");

-- CreateIndex
CREATE INDEX "Affiliation_entityKey_idx" ON "Affiliation"("entityKey");

-- CreateIndex
CREATE UNIQUE INDEX "Affiliation_personId_entityKey_kind_key" ON "Affiliation"("personId", "entityKey", "kind");

-- CreateIndex
CREATE INDEX "Search_mapId_idx" ON "Search"("mapId");

-- CreateIndex
CREATE INDEX "Search_userId_idx" ON "Search"("userId");

-- CreateIndex
CREATE INDEX "CachedPerson_keys_idx" ON "CachedPerson" USING GIN ("keys");

-- CreateIndex
CREATE UNIQUE INDEX "CachedCompany_key_key" ON "CachedCompany"("key");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpKey" ADD CONSTRAINT "McpKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Map" ADD CONSTRAINT "Map_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchRun" ADD CONSTRAINT "ResearchRun_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "Map"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchRun" ADD CONSTRAINT "ResearchRun_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "Search"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "Map"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_viaPersonId_fkey" FOREIGN KEY ("viaPersonId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Affiliation" ADD CONSTRAINT "Affiliation_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Search" ADD CONSTRAINT "Search_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "Map"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Search" ADD CONSTRAINT "Search_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
