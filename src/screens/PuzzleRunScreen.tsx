// Puzzle Run (the website's PuzzleRunPage, phone layout): 3 lives, the puzzles get harder with every
// solve. The bar (score and lives), the board as big as the screen allows, and one status line under
// it all fit on the screen without scrolling.
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { loadPracticePuzzles } from "../lib/banks";
import { PuzzleBoard, makeLocalJudge, solverSide, type PuzzlePhase } from "../components/PuzzleBoard";
import { FOOT_H, GAP, NextBtn, RunBar, RunFoot, RunFrame, RunLoading, RunOver, STATUS_H, Status, TurnChip, useBank, useRun } from "./runs/shared";
import { PAD } from "../theme";
import type { StackScreen } from "../nav";

export function PuzzleRunScreen({ navigation }: StackScreen<"PuzzleRun">) {
  const { bank, error, retry } = useBank(loadPracticePuzzles);
  const run = useRun(bank, "puzzle");
  // the board's phase and the result belong to one puzzle (run.count), so a new puzzle starts clean
  const [phaseState, setPhaseState] = useState<{ n: number; p: PuzzlePhase }>({ n: 0, p: "setup" });
  const phase: PuzzlePhase = phaseState.n === run.count ? phaseState.p : "setup";
  // the current puzzle is over (true: solved): its result and Next stay up until "Next"
  const [doneState, setDoneState] = useState<{ n: number; ok: boolean } | null>(null);
  const done: boolean | null = doneState && doneState.n === run.count ? doneState.ok : null;
  const cur = run.current;
  const judge = useMemo(() => (cur ? makeLocalJudge(cur) : null), [cur]);
  const { width } = useWindowDimensions();
  const [bodyH, setBodyH] = useState(0);

  // straight into the run once the puzzles are here (the rules are on the Runs card)
  useEffect(() => {
    if (bank && run.stage === "intro") run.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, run.stage]);

  const back = () => navigation.goBack();

  if (run.stage === "intro") return <RunLoading title="Puzzle Run" error={error} onRetry={retry} onBack={back} />;
  if (run.stage === "over" || !cur || !judge)
    return <RunOver type="puzzle" solved={run.solved} bestBefore={run.bestBefore} onAgain={run.start} unit={run.solved === 1 ? "puzzle solved" : "puzzles solved"} />;

  const solver = solverSide(cur.fen, cur.setup);
  const out = run.lives === 0;
  const waiting = done !== null;
  const missed = phase === "review" || phase === "failed";
  // "White to move" shows while solving; the line only speaks up for a result
  const verdict: { tone: "good" | "bad"; title: string; sub?: string } | null =
    phase === "solved"
      ? { tone: "good", title: "Solved" }
      : missed
        ? { tone: "bad", title: out ? "Out of lives" : "Not this one", sub: phase === "review" ? "Watch the right line on the board." : out ? "That was your last life." : "That costs one life." }
        : null;
  const solvedNow = run.solved + (done ? 1 : 0);
  const n = run.count;
  const next = () => (done ? run.solve() : out ? run.finish() : run.advance());

  // as wide as the phone, unless the screen is so short that the status line would fall off
  const boardSize = bodyH > 0 ? Math.floor(Math.min(width - 2 * PAD, bodyH - STATUS_H - FOOT_H - 2 * GAP)) : 0;

  return (
    <RunFrame>
      <RunBar title={`Puzzle ${run.count}`} sub={`Rated ${cur.rating}`} solved={solvedNow} best={Math.max(run.bestBefore, solvedNow)} lives={run.lives} onBack={back} />
      <View style={st.body} onLayout={(e) => setBodyH(e.nativeEvent.layout.height - GAP)}>
        {boardSize > 0 && (
          <>
            <View style={{ alignSelf: "center" }}>
              <PuzzleBoard
                key={run.count}
                size={boardSize}
                fen={cur.fen}
                setup={cur.setup}
                onMove={(uci) => judge(uci)}
                onPhase={(p) => setPhaseState({ n, p })}
                reviewStepMs={750}
                onFinished={(ok) => {
                  if (!ok) run.miss();
                  setDoneState({ n, ok });
                }}
              />
            </View>
            {verdict ? (
              <Status tone={verdict.tone} title={verdict.title} sub={verdict.sub} action={waiting ? <NextBtn title={out && !done ? "See result" : "Next"} onPress={next} /> : undefined} />
            ) : (
              <Status tone="plain" lead={<TurnChip side={solver} />} />
            )}
            <RunFoot gameUrl={waiting ? cur.gameUrl : null} onEnd={run.finish} />
          </>
        )}
      </View>
    </RunFrame>
  );
}

const st = StyleSheet.create({
  body: { flex: 1, paddingTop: GAP, paddingHorizontal: PAD, gap: GAP },
});
