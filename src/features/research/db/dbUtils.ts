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

// Research runs and the graph cache. finishRun also writes the run's map,
// because a run ending and its map turning READY must happen together.

export type CachedPersonRow = {
  id: string;
  keys: string[];
  // Shape: CachedPersonData in src/features/research/cache.ts.
  data: unknown;
  fetchedAt: Date;
};

export type RunFinish = {
  runId: string;
  mapId: string;
  // The search that started the run, when one did. Its credits are kept in step.
  searchId: string | null;
  status: Exclude<RunStatus, "RUNNING">;
  message: string | null;
  rowsSaved: number;
  creditsUsed: number;
  error: string | null;
  // True for the run that builds the map: its end makes the map READY, or
  // FAILED when it ends badly with no one on the map.
  settlesMap: boolean;
  // The run to start next. Its row is created here, owed a start.
  followUpKind: RunKind | null;
};

type Transaction = Prisma.TransactionClient;

// Map.creditsUsed is always the sum of its runs.
async function sumMapCredits(tx: Transaction, mapId: string): Promise<void> {
  const total = await tx.researchRun.aggregate({
    where: { mapId },
    _sum: { creditsUsed: true },
  });
  await tx.map.updateMany({
    where: { id: mapId },
    data: { creditsUsed: total._sum.creditsUsed ?? 0 },
  });
}

// Search.creditsUsed is always the sum of the runs that search started.
async function sumSearchCredits(
  tx: Transaction,
  searchId: string | null,
): Promise<void> {
  if (searchId === null) {
    return;
  }
  const total = await tx.researchRun.aggregate({
    where: { searchId },
    _sum: { creditsUsed: true },
  });
  await tx.search.updateMany({
    where: { id: searchId },
    data: { creditsUsed: total._sum.creditsUsed ?? 0 },
  });
}

// One cached person per strongest key, so two writers that both find no row
// write the same one.
function cachedPersonId(strongestKey: string): string {
  const hash = createHash("sha256").update(strongestKey).digest("hex");
  return `cp_${hash.slice(0, 24)}`;
}

export const DB_UTILS = {
  async createRun(input: {
    mapId: string;
    kind: RunKind;
    autumnTaskId: string;
  }): Promise<Result<ResearchRun, DBError>> {
    try {
      const run = await db.researchRun.create({ data: input });
      return Ok(run);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Makes a run that is owed a start, under an id the caller worked out from
  // what the run is for. Many callers can ask at the same moment: one row is
  // made, and `created` is true only for the caller that made it. Everyone
  // else gets the run that is already there.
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

  // Removes a run whose task never reached Autumn, so it can be started again.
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

  // Every run of a map, oldest first.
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

  // Changes nothing once the run has finished.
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

  // Ends a run once. Many callers can ask at the same moment: the update only
  // matches a RUNNING run, so one caller wins, and only that caller's
  // transaction settles the map and creates the follow-up run. `won` is false
  // for everyone else.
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

  // Takes over a run that is owed a start and that no one has touched since
  // `staleBefore`. True for the one caller who got it.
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

  // Records the Autumn task a run is on. False when the run already has one,
  // has finished, or is gone.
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

  // A map still MAPPING with no run was left behind by a start that crashed.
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

  // Every cached person who has one of these keys, newest first.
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

  // Writes one cached person. Pass the id of the row being refreshed, or null
  // for a person not cached before. `keys` is strongest first.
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
