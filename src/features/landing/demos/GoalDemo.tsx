"use client";

import { useState } from "react";

import { Avatar, Check, Count, Stage, type Act } from "@/components/stageshow";
import { DEMO_SIZES } from "@/features/landing/demos/sizes";

import "./demo.css";
import "./goal-demo.css";

// Each goal as a short story, ported from the team slides: the path is found,
// you ask the person you know, they make the intro, the target responds in its
// own way, and the result lands. All people and businesses here are made up.

export type GoalName = "promote" | "partner" | "retail";

type Message = { from: string; to: string; text: string };

type Goal = {
  // Its place in the row. The three stories take turns, so one moves at a time.
  turn: number;
  via: string;
  target: string;
  ask: Message;
  intro: Message;
  result: string;
  total: number;
  unit?: string;
  money?: boolean;
};

const GOALS: Record<GoalName, Goal> = {
  promote: {
    turn: 0,
    via: "Jordan",
    target: "Maya Chen",
    ask: {
      from: "You",
      to: "Jordan",
      text: "Could you intro me to Maya? Here's my program.",
    },
    intro: {
      from: "Jordan",
      to: "Maya",
      text: "Maya, you'd love Sam's program. Meet Sam!",
    },
    result: "Sales from Maya's post",
    total: 38,
    unit: "sales",
  },
  partner: {
    turn: 1,
    via: "Priya",
    target: "Oat & Co.",
    ask: {
      from: "You",
      to: "Priya",
      text: "Who runs creator deals at Oat & Co.?",
    },
    intro: {
      from: "Priya",
      to: "partnerships@oatco",
      text: "Intro: a creator our customers love",
    },
    result: "Sponsorship booked",
    total: 2400,
    money: true,
  },
  retail: {
    turn: 2,
    via: "Hana",
    target: "Northside",
    ask: {
      from: "You",
      to: "Hana",
      text: "Would your sister stock my candles?",
    },
    intro: {
      from: "Hana",
      to: "Northside Market",
      text: "Bringing Sam by on Saturday!",
    },
    result: "First order",
    total: 24,
    unit: "units",
  },
};

// 1 path found, 2 you ask, 3 the intro, 4 the target responds, 5 result, 6 total rolls up.
const LAST_STEP = 6;
const STEP_MS = 750;
const CLEAR_MS = 450;
// How long one story takes to clear and play, plus a breath before the next.
const TURN_MS = CLEAR_MS + LAST_STEP * STEP_MS + 700;
const LAST_TURN = 2;

type State = { step: number; leaving: boolean };

const DONE: State = { step: LAST_STEP, leaving: false };

// Every story rests finished. On its turn it clears and plays again, then waits
// out the other two, so all three loops stay the same length.
function makeScript(turn: number) {
  return async function script(act: Act<State>) {
    await act.wait(600 + turn * TURN_MS);
    await act.set({ leaving: true });
    await act.wait(CLEAR_MS);
    await act.snap({ step: 0, leaving: false });
    for (let step = 1; step <= LAST_STEP; step++) {
      await act.set({ step });
      await act.wait(STEP_MS);
    }
    await act.wait((LAST_TURN - turn) * TURN_MS);
  };
}

function Chain({ goal, shown }: { goal: Goal; shown: boolean }) {
  return (
    <div className="wp-in wpd-event" data-on={shown}>
      <p className="wp-kicker">Warm Path finds</p>
      <p className="wpd-chain">
        <span className="wpd-chip wpd-chip-you">You</span>
        <span className="wpd-arrow">→</span>
        <span className="wpd-chip">{goal.via}</span>
        <span className="wpd-arrow">→</span>
        <span className="wpd-chip wpd-chip-target">{goal.target}</span>
      </p>
    </div>
  );
}

function MessageBubble({
  message,
  shown,
  mine,
}: {
  message: Message;
  shown: boolean;
  mine: boolean;
}) {
  return (
    <div className="wp-in wpd-event" data-on={shown}>
      <p className="wp-kicker">
        {message.from} → {message.to}
      </p>
      <p className="wpd-bubble" data-mine={mine}>
        {message.text}
      </p>
    </div>
  );
}

// What the target does, different for each goal.
function Response({ name, shown }: { name: GoalName; shown: boolean }) {
  if (name === "promote") {
    return (
      <div className="wp-in wpd-post" data-on={shown}>
        <Avatar name="Maya Chen" size={22} tone="accent" />
        <span className="wpd-post-text">
          <span className="wp-name">Maya shared your program</span>
          <span className="wp-sub">@mayamoves · 410k · ♥ 3,200</span>
        </span>
      </div>
    );
  }
  if (name === "partner") {
    return (
      <div className="wp-in wpd-event" data-on={shown}>
        <p className="wp-kicker">Oat & Co. replies</p>
        <p className="wpd-bubble wpd-bubble-reply">Love this. Free Thursday?</p>
      </div>
    );
  }
  return (
    <div className="wp-in wpd-map" data-on={shown}>
      <span className="wpd-street wpd-street-h" />
      <span className="wpd-street wpd-street-v" />
      <span className="wpd-pin" style={{ left: 30, top: 14 }} />
      <span className="wpd-pin" style={{ left: 214, top: 44 }} />
      <span className="wpd-pin wpd-pin-target" style={{ left: 120, top: 14 }}>
        <span className="wpd-pin-label">Walk-in pitch</span>
      </span>
    </div>
  );
}

function formatMoney(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

export function GoalDemo({ goal: name }: { goal: GoalName }) {
  const goal = GOALS[name];
  const [script] = useState(() => makeScript(goal.turn));
  return (
    <Stage
      width={DEMO_SIZES.goal.width}
      height={DEMO_SIZES.goal.height}
      initial={DONE}
      poster={DONE}
      script={script}
      play="loop"
      unframed
      className="wp-demo wp-goal"
    >
      {(state: State) => (
        <div className="wpd-scene" data-leaving={state.leaving}>
          <ol className="wpd-timeline">
            <li>
              <Chain goal={goal} shown={state.step >= 1} />
            </li>
            <li>
              <MessageBubble message={goal.ask} shown={state.step >= 2} mine />
            </li>
            <li>
              <MessageBubble
                message={goal.intro}
                shown={state.step >= 3}
                mine={false}
              />
            </li>
            <li>
              <Response name={name} shown={state.step >= 4} />
            </li>
          </ol>
          <div className="wp-in wpd-deal" data-on={state.step >= 5}>
            <Check on={state.step >= 5} size={16} />
            <span className="wp-name">{goal.result}</span>
            <span className="wpd-total">
              {goal.money === true ? (
                <Count
                  value={state.step >= 6 ? goal.total : 0}
                  format={formatMoney}
                />
              ) : (
                <Count value={state.step >= 6 ? goal.total : 0} />
              )}
              {goal.unit !== undefined ? (
                <span className="wp-sub">{goal.unit}</span>
              ) : null}
            </span>
          </div>
        </div>
      )}
    </Stage>
  );
}
