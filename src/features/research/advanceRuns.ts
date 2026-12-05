import { Err, Ok, type Result } from "ts-results";

import { GROW_TIMEOUT_MS, SECOND_HOP_TIMEOUT_MS } from "@/config/choices";
import {
  isAudiencePerson,
  toAudienceMember,
  toAudiencePerson,
} from "@/features/maps/audience/person";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { PersonInput } from "@/features/maps/types";
import {
  AutumnError,
  type AutumnClient,
  type AutumnFailure,
  type AutumnRow,
  type AutumnTaskStatus,
} from "@/features/research/autumn/client";
import {
  buildPastJobs,
  mergeResearch,
  readMapResearchRows,
} from "@/features/research/autumn/tasks";
import { rememberResearch } from "@/features/research/cache";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import { saveGrowPeople } from "@/features/research/saveGrow";
import { saveSecondHopPeople } from "@/features/research/saveSecondHop";
import type { ResearchRun, RunKind } from "@/features/research/types";
import type { DBError } from "@/server/errors";

// Moves a map's research forward by one step. The progress screen calls this on
// every poll, so there is no background worker. Every step is worked out from
// what is saved and from what Autumn says right now, so it is safe to call from
// two tabs at once and after a crash at any point.

type AdvanceError = DBError | AutumnFailure;

// How long the caller that finished a run has to send the follow-up before
// another caller may take over. Longer than three Autumn request timeouts.
const START_LEASE_MS = 2 * 60_000;
const MAX_MESSAGE_LENGTH = 140;
const NEVER_STARTED_REASON = "Mapping did not start. Try again.";
const CANNOT_START_REASON = "This step could not be started.";
const TOOK_TOO_LONG_REASON =
  "Autumn took too long, so the research was stopped.";

type RunStep = {
  // Saves what a finished turn found. Returns how many people it saved.
  saveRows(
    run: ResearchRun,
    rows: AutumnRow[],
    now: Date,
  ): Promise<Result<number, DBError>>;
  // True for the run that builds the map. When it ends, the map becomes READY,
  // or FAILED if it ended badly with no one on the map.
  settlesMap: boolean;
  // The run that follows a good finish, as a new turn on the same Autumn task.
  followUp: RunKind | null;
  // For a run that is itself a follow-up: what to tell Autumn, and a column
  // that turn adds. The column is how a retry sees the message already arrived.
  continueWith: { message: () => string; addsColumn: string } | null;
  // A run still working after this long is stopped and failed. Null for a run
  // that may take as long as it needs.
  timeoutMs: number | null;
};

// One entry per kind of run. To add a kind, add its entry: what to save when
// Autumn is done and what follows.
const RUN_STEPS: Record<RunKind, RunStep> = {
  MAP_RESEARCH: {
    saveRows: (run, rows, now) => saveMapPeople(run, rows, false, now),
    settlesMap: true,
    followUp: "PAST_JOBS",
    continueWith: null,
    timeoutMs: null,
  },
  PAST_JOBS: {
    saveRows: (run, rows, now) => saveMapPeople(run, rows, true, now),
    settlesMap: false,
    followUp: null,
    continueWith: { message: buildPastJobs, addsColumn: "past_company_1" },
    timeoutMs: null,
  },
  // Started by startRunOnce, with a task of its own. Someone watches these
  // from a search panel, so they have a time limit.
  SECOND_HOP: {
    saveRows: saveSecondHopPeople,
    settlesMap: false,
    followUp: null,
    continueWith: null,
    timeoutMs: SECOND_HOP_TIMEOUT_MS,
  },
  GROW: {
    saveRows: saveGrowPeople,
    settlesMap: false,
    followUp: null,
    continueWith: null,
    timeoutMs: GROW_TIMEOUT_MS,
  },
};

// Someone in the audience can also turn up as a public collaborator, under the
// same key. They stay one person, who keeps what the audience data says.
function joinSamePeople(
  people: PersonInput[],
  known: PersonInput[],
): PersonInput[] {
  const knownByKey = new Map<string, PersonInput>();
  for (const person of known) {
    knownByKey.set(person.identityKey, person);
  }

  const byKey = new Map<string, PersonInput>();
  for (const person of people) {
    if (isAudiencePerson(person)) {
      byKey.set(person.identityKey, person);
    }
  }
  for (const person of people) {
    if (isAudiencePerson(person)) {
      continue;
    }
    const sameKey =
      byKey.get(person.identityKey) ?? knownByKey.get(person.identityKey);
    byKey.set(
      person.identityKey,
      sameKey === undefined ? person : mergeResearch(sameKey, person),
    );
  }
  return [...byKey.values()];
}

// Map research and past jobs read the same rows of the same task, so one
// function saves both. Each person is built from their audience data plus
// their row, never from what an earlier pass saved, so saving twice gives the
// same person.
async function saveMapPeople(
  run: ResearchRun,
  rows: AutumnRow[],
  pastJobsChecked: boolean,
  now: Date,
): Promise<Result<number, DBError>> {
  const saved = await MAPS_DB.listPeople(run.mapId);
  if (saved.err) {
    return Err(saved.val);
  }

  // People served from the cache were left out of the task, so no row is theirs.
  const audience: PersonInput[] = [];
  for (const person of saved.val) {
    if (isAudiencePerson(person) && !person.cached) {
      audience.push(toAudiencePerson(toAudienceMember(person)));
    }
  }

  const read = readMapResearchRows(rows, audience);
  const people = joinSamePeople(read.people, audience);
  for (const person of people) {
    const savedPerson = await MAPS_DB.savePerson(run.mapId, person);
    if (savedPerson.err) {
      return Err(savedPerson.val);
    }
    const remembered = await rememberResearch(person, pastJobsChecked, now);
    if (remembered.err) {
      return Err(remembered.val);
    }
  }
  return Ok(people.length);
}

// The run a follow-up of this kind continues: the newest finished run whose
// step names this kind as its follow-up.
function findSource(
  kind: RunKind,
  runs: ResearchRun[],
): ResearchRun | undefined {
  let source: ResearchRun | undefined;
  for (const run of runs) {
    if (run.status === "DONE" && RUN_STEPS[run.kind].followUp === kind) {
      source = run;
    }
  }
  return source;
}

// Autumn counts credits per task, across every turn. A follow-up's own share
// is what the task has used, less what the runs before it used.
function creditsBefore(run: ResearchRun, runs: ResearchRun[]): number {
  let total = 0;
  let source = findSource(run.kind, runs);
  while (source !== undefined) {
    total += source.creditsUsed;
    source = findSource(source.kind, runs);
  }
  return total;
}

// True when asking again cannot work: Autumn refused the request itself.
function isPermanent(failure: AutumnFailure): boolean {
  return failure instanceof AutumnError && !failure.retryable;
}

function shorten(text: string | null): string | null {
  if (text === null) {
    return null;
  }
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length <= MAX_MESSAGE_LENGTH
    ? oneLine
    : `${oneLine.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}

function failureReason(status: AutumnTaskStatus): string {
  if (status.errorCode === "out_of_credits") {
    return "Autumn is out of credits.";
  }
  if (status.state === "canceled") {
    return "The research was stopped.";
  }
  if (status.state === "needs_input") {
    return "Autumn asked a question it needed answered.";
  }
  return shorten(status.error) ?? "Autumn could not finish the research.";
}

async function failRun(
  run: ResearchRun,
  step: RunStep,
  reason: string,
  creditsUsed: number,
): Promise<Result<void, DBError>> {
  const finished = await RESEARCH_DB.finishRun({
    runId: run.id,
    mapId: run.mapId,
    searchId: run.searchId,
    status: "FAILED",
    message: null,
    rowsSaved: run.rowsSaved,
    creditsUsed,
    error: reason,
    settlesMap: step.settlesMap,
    followUpKind: null,
  });
  if (finished.err) {
    return Err(finished.val);
  }
  return Ok.EMPTY;
}

// Sends an owed run's message to Autumn and records the task to poll. Only a
// caller that holds the run may call this: the one that just created it, or
// one that claimed it after the lease ran out.
async function sendFollowUp(
  autumn: AutumnClient,
  run: ResearchRun,
  step: RunStep,
  sourceTaskId: string,
): Promise<Result<void, AdvanceError>> {
  if (step.continueWith === null) {
    return failRun(run, step, CANNOT_START_REASON, 0);
  }

  const continued = await autumn.continueTask(
    sourceTaskId,
    step.continueWith.message(),
  );
  if (continued.err) {
    if (!isPermanent(continued.val)) {
      // The run stays owed. A later call retries once the lease runs out.
      return Err(continued.val);
    }
    return failRun(run, step, continued.val.message, 0);
  }

  // Autumn keeps the task id on a follow-up. The fake returns a new one.
  const recorded = await RESEARCH_DB.setRunTask(run.id, continued.val.taskId);
  if (recorded.err) {
    return Err(recorded.val);
  }
  if (recorded.val) {
    return Ok.EMPTY;
  }

  // The run did not take the task. If the map was deleted while the message
  // was on its way, nothing will ever read this turn, so stop paying for it.
  const remaining = await RESEARCH_DB.listRuns(run.mapId);
  if (remaining.err) {
    return Err(remaining.val);
  }
  if (remaining.val.length === 0) {
    await autumn.stopTask(continued.val.taskId);
  }
  return Ok.EMPTY;
}

// A run with no task id is owed a start. The caller that created it sends the
// follow-up right away, so this only acts when that caller crashed or failed:
// once the lease has run out, it checks whether the message reached Autumn
// before sending it again, because a second message costs credits.
async function startOwedRun(
  autumn: AutumnClient,
  run: ResearchRun,
  step: RunStep,
  runs: ResearchRun[],
  now: Date,
): Promise<Result<void, AdvanceError>> {
  const staleBefore = new Date(now.getTime() - START_LEASE_MS);
  if (step.continueWith === null) {
    // This kind starts a task of its own, and the caller that made the run is
    // doing that now. If that caller is gone, no one can tell whether the task
    // reached Autumn, so the run fails instead of being paid for twice.
    if (run.updatedAt >= staleBefore) {
      return Ok.EMPTY;
    }
    return failRun(run, step, CANNOT_START_REASON, 0);
  }

  const source = findSource(run.kind, runs);
  const sourceTaskId = source?.autumnTaskId ?? null;
  if (sourceTaskId === null) {
    return failRun(run, step, CANNOT_START_REASON, 0);
  }
  if (run.updatedAt >= staleBefore) {
    return Ok.EMPTY;
  }

  const state = await autumn.getState(sourceTaskId);
  if (state.err) {
    return Err(state.val);
  }
  // The earlier turn completed, so anything else means a newer turn exists.
  let alreadySent = state.val.state !== "completed";
  if (!alreadySent) {
    const page = await autumn.getRows(sourceTaskId, null);
    if (page.err) {
      return Err(page.val);
    }
    const column = step.continueWith.addsColumn;
    alreadySent = page.val.rows.some((row) => Object.hasOwn(row.cells, column));
  }
  if (alreadySent) {
    const adopted = await RESEARCH_DB.setRunTask(run.id, sourceTaskId);
    if (adopted.err) {
      return Err(adopted.val);
    }
    return Ok.EMPTY;
  }

  const claimed = await RESEARCH_DB.claimRunStart(run.id, staleBefore, now);
  if (claimed.err) {
    return Err(claimed.val);
  }
  if (!claimed.val) {
    return Ok.EMPTY;
  }
  return sendFollowUp(autumn, run, step, sourceTaskId);
}

async function advanceRun(
  autumn: AutumnClient,
  run: ResearchRun,
  taskId: string,
  step: RunStep,
  runs: ResearchRun[],
  now: Date,
): Promise<Result<void, AdvanceError>> {
  const state = await autumn.getState(taskId);
  if (state.err) {
    if (isPermanent(state.val)) {
      return failRun(run, step, state.val.message, run.creditsUsed);
    }
    return Err(state.val);
  }
  const status = state.val;
  const creditsUsed = Math.max(
    0,
    status.creditsUsed - creditsBefore(run, runs),
  );

  // Rows read before the turn is done are drafts: Autumn still merges and
  // removes them. So while it works, only the numbers are saved.
  if (!status.done) {
    const runningForMs = now.getTime() - run.createdAt.getTime();
    if (step.timeoutMs !== null && runningForMs > step.timeoutMs) {
      // No one is going to wait for the rest, so stop paying for it.
      await autumn.stopTask(taskId);
      return failRun(run, step, TOOK_TOO_LONG_REASON, creditsUsed);
    }

    const progress = await RESEARCH_DB.saveRunProgress(run, {
      message: shorten(status.message),
      rowsSaved: status.rows,
      creditsUsed,
    });
    if (progress.err) {
      return Err(progress.val);
    }
    return Ok.EMPTY;
  }

  if (status.state !== "completed") {
    return failRun(run, step, failureReason(status), creditsUsed);
  }

  const page = await autumn.getRows(taskId, null);
  if (page.err) {
    if (isPermanent(page.val)) {
      return failRun(run, step, page.val.message, creditsUsed);
    }
    return Err(page.val);
  }
  const saved = await step.saveRows(run, page.val.rows, now);
  if (saved.err) {
    return Err(saved.val);
  }

  const finished = await RESEARCH_DB.finishRun({
    runId: run.id,
    mapId: run.mapId,
    searchId: run.searchId,
    status: "DONE",
    message: null,
    rowsSaved: saved.val,
    creditsUsed,
    error: null,
    settlesMap: step.settlesMap,
    followUpKind: step.followUp,
  });
  if (finished.err) {
    return Err(finished.val);
  }

  const followUp = finished.val.followUp;
  if (followUp === null) {
    return Ok.EMPTY;
  }
  return sendFollowUp(autumn, followUp, RUN_STEPS[followUp.kind], taskId);
}

export async function advanceRuns(
  mapId: string,
  autumn: AutumnClient,
  now: Date = new Date(),
): Promise<Result<void, AdvanceError>> {
  const runs = await RESEARCH_DB.listRuns(mapId);
  if (runs.err) {
    return Err(runs.val);
  }

  if (runs.val.length === 0) {
    const failed = await RESEARCH_DB.failMapThatNeverStarted(
      mapId,
      new Date(now.getTime() - START_LEASE_MS),
      NEVER_STARTED_REASON,
    );
    if (failed.err) {
      return Err(failed.val);
    }
    return Ok.EMPTY;
  }

  for (const run of runs.val) {
    const step = RUN_STEPS[run.kind];
    if (run.status !== "RUNNING") {
      continue;
    }

    const advanced =
      run.autumnTaskId === null
        ? await startOwedRun(autumn, run, step, runs.val, now)
        : await advanceRun(autumn, run, run.autumnTaskId, step, runs.val, now);
    if (advanced.err) {
      return Err(advanced.val);
    }
  }
  return Ok.EMPTY;
}
