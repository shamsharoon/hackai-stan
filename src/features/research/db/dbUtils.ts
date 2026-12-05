import { createHash } from "node:crypto";

import { Err, Ok, type Result } from "ts-results";

import type { Prisma } from "@/generated/prisma/client";
import type {
  ResearchRun,
  RunKind,
  RunStatus,
} from "@/features/research/types";
import { db } from "@/server/db/client";
import { DBError } from "@/server/errors";

export type CachedPersonRow = {
  id: string;
  keys: string[];
  data: unknown;
  fetchedAt: Date;
};

export type RunFinish = {
  runId: string;
  mapId: string;
  searchId: string | null;
  status: Exclude<RunStatus, "RUNNING">;
  message: string | null;
  rowsSaved: number;
  creditsUsed: number;
  error: string | null;
  settlesMap: boolean;
  followUpKind: RunKind | null;
};

export type NewMap = {
  ownerId: string;
  name: string;
  links: string[];
  audienceFileName: string | null;
};

type Transaction = Prisma.TransactionClient;

async function sumMapCredits(tx: Transaction, mapId: string): Promise<void> {
  await tx.$executeRaw`SELECT 1 FROM "Map" WHERE "id" = ${mapId} FOR NO KEY UPDATE`;
  const total = await tx.researchRun.aggregate({
    where: { mapId },
    _sum: { creditsUsed: true },
  });
  await tx.map.updateMany({
    where: { id: mapId },
    data: { creditsUsed: total._sum.creditsUsed ?? 0 },
  });
}

async function sumSearchCredits(
  tx: Transaction,
  searchId: string | null,
): Promise<void> {
  if (searchId === null) {
    return;
  }
  await tx.$executeRaw`SELECT 1 FROM "Search" WHERE "id" = ${searchId} FOR NO KEY UPDATE`;
  const total = await tx.researchRun.aggregate({
    where: { searchId },
    _sum: { creditsUsed: true },
  });
  await tx.search.updateMany({
    where: { id: searchId },
    data: { creditsUsed: total._sum.creditsUsed ?? 0 },
  });
}

function cachedPersonId(strongestKey: string): string {
  const hash = createHash("sha256").update(strongestKey).digest("hex");
  return `cp_${hash.slice(0, 24)}`;
}

export const DB_UTILS = {
  async claimMapStart(
    input: NewMap,
  ): Promise<
    Result<{ mapId: string; runId: string; created: boolean }, DBError>
  > {
    try {
      const claim = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.ownerId}))`;

        const stillMapping = await tx.researchRun.findFirst({
          where: {
            status: "RUNNING",
            map: { ownerId: input.ownerId, status: "MAPPING" },
          },
          orderBy: { createdAt: "desc" },
          select: { id: true, mapId: true },
        });
        if (stillMapping !== null) {
          return {
            mapId: stillMapping.mapId,
            runId: stillMapping.id,
            created: false,
          };
        }

        const run = await tx.researchRun.create({
          data: {
            kind: "MAP_RESEARCH",
            map: { create: { ...input, status: "MAPPING" } },
          },
          select: { id: true, mapId: true },
        });
        return { mapId: run.mapId, runId: run.id, created: true };
      });
      return Ok(claim);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async createOwedRun(input: {
    id: string;
    mapId: string;
    searchId: string;
    kind: RunKind;
  }): Promise<Result<{ run: ResearchRun; created: boolean }, DBError>> {
    try {
      const made = await db.researchRun.createMany({
        data: [input],
        skipDuplicates: true,
      });
      const run = await db.researchRun.findUnique({ where: { id: input.id } });
      if (run === null) {
        return Err(new DBError(null, "The research run is gone."));
      }
      return Ok({ run, created: made.count === 1 });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async findRun(runId: string): Promise<Result<ResearchRun | null, DBError>> {
    try {
      const run = await db.researchRun.findUnique({ where: { id: runId } });
      return Ok(run);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async removeUnstartedRun(runId: string): Promise<Result<void, DBError>> {
    try {
      await db.researchRun.deleteMany({
        where: { id: runId, status: "RUNNING", autumnTaskId: null },
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async listRuns(mapId: string): Promise<Result<ResearchRun[], DBError>> {
    try {
      const runs = await db.researchRun.findMany({
        where: { mapId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      return Ok(runs);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async saveRunProgress(
    run: { id: string; mapId: string; searchId: string | null },
    progress: {
      message: string | null;
      rowsSaved: number;
      creditsUsed: number;
    },
  ): Promise<Result<void, DBError>> {
    try {
      await db.$transaction(async (tx) => {
        await tx.researchRun.updateMany({
          where: { id: run.id, status: "RUNNING" },
          data: progress,
        });
        await sumMapCredits(tx, run.mapId);
        await sumSearchCredits(tx, run.searchId);
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async finishRun(
    finish: RunFinish,
  ): Promise<Result<{ won: boolean; followUp: ResearchRun | null }, DBError>> {
    try {
      const outcome = await db.$transaction(async (tx) => {
        const finished = await tx.researchRun.updateMany({
          where: { id: finish.runId, status: "RUNNING" },
          data: {
            status: finish.status,
            message: finish.message,
            rowsSaved: finish.rowsSaved,
            creditsUsed: finish.creditsUsed,
            error: finish.error,
          },
        });
        if (finished.count !== 1) {
          return { won: false, followUp: null };
        }

        if (finish.settlesMap) {
          const peopleCount = await tx.person.count({
            where: { mapId: finish.mapId },
          });
          const isUsable = finish.status === "DONE" || peopleCount > 0;
          await tx.map.updateMany({
            where: { id: finish.mapId, status: "MAPPING" },
            data: {
              status: isUsable ? "READY" : "FAILED",
              failureReason: finish.error,
            },
          });
        }
        await sumMapCredits(tx, finish.mapId);
        await sumSearchCredits(tx, finish.searchId);

        if (finish.followUpKind === null) {
          return { won: true, followUp: null };
        }
        const followUp = await tx.researchRun.create({
          data: { mapId: finish.mapId, kind: finish.followUpKind },
        });
        return { won: true, followUp };
      });
      return Ok(outcome);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async claimRunStart(
    runId: string,
    staleBefore: Date,
    now: Date,
  ): Promise<Result<boolean, DBError>> {
    try {
      const claimed = await db.researchRun.updateMany({
        where: {
          id: runId,
          status: "RUNNING",
          autumnTaskId: null,
          updatedAt: { lt: staleBefore },
        },
        data: { updatedAt: now },
      });
      return Ok(claimed.count === 1);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async setRunTask(
    runId: string,
    autumnTaskId: string,
  ): Promise<Result<boolean, DBError>> {
    try {
      const updated = await db.researchRun.updateMany({
        where: { id: runId, status: "RUNNING", autumnTaskId: null },
        data: { autumnTaskId },
      });
      return Ok(updated.count === 1);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async failMapThatNeverStarted(
    mapId: string,
    createdBefore: Date,
    reason: string,
  ): Promise<Result<void, DBError>> {
    try {
      await db.map.updateMany({
        where: {
          id: mapId,
          status: "MAPPING",
          createdAt: { lt: createdBefore },
          runs: { none: {} },
        },
        data: { status: "FAILED", failureReason: reason },
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async findCachedPeople(
    keys: string[],
  ): Promise<Result<CachedPersonRow[], DBError>> {
    if (keys.length === 0) {
      return Ok([]);
    }
    try {
      const rows = await db.cachedPerson.findMany({
        where: { keys: { hasSome: keys } },
        orderBy: { fetchedAt: "desc" },
      });
      return Ok(rows);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async saveCachedPerson(input: {
    id: string | null;
    keys: [string, ...string[]];
    data: Prisma.InputJsonValue;
    fetchedAt: Date;
  }): Promise<Result<void, DBError>> {
    const id = input.id ?? cachedPersonId(input.keys[0]);
    const fields = {
      keys: input.keys,
      data: input.data,
      fetchedAt: input.fetchedAt,
    };
    try {
      await db.cachedPerson.upsert({
        where: { id },
        create: { id, ...fields },
        update: fields,
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },
};
