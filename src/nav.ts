// Screens and what they take. Tabs (bottom bar, like the website's phone layout): Home, Arena,
// Runs, Ranks, Learn. Everything else is pushed on top of the tabs.
import type { NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { CompositeScreenProps } from "@react-navigation/native";

export type ArenaModeName = "puzzle" | "position";

export type TabParams = {
  Home: undefined;
  /** mode: which battle to show; invite: open the play-a-friend box */
  Arena: { mode?: ArenaModeName; invite?: boolean } | undefined;
  Runs: undefined;
  Ranks: undefined;
  Learn: undefined;
};

export type StackParams = {
  Tabs: NavigatorScreenParams<TabParams>;
  /** the live ranked or friendly match (state comes from useArena()) */
  Match: undefined;
  PuzzleRun: undefined;
  PositionRun: undefined;
  /** mode "signup" opens Create account */
  SignIn: { mode?: "signin" | "signup" } | undefined;
  /** no uid = your own profile */
  Profile: { uid?: string; tab?: "matches" | "puzzles" | "chesscom" | "lichess" } | undefined;
  Settings: { tab?: "profile" | "accounts" | "board" | "sound" | "appearance" } | undefined;
  Openings: undefined;
  Opening: { id: string };
  /** a game to review: its PGN, the side the player had, and how to name it ("your game vs X") */
  Review: { pgn: string; side?: "w" | "b"; label?: string };
};

export type StackScreen<K extends keyof StackParams> = NativeStackScreenProps<StackParams, K>;
export type TabScreen<K extends keyof TabParams> = CompositeScreenProps<BottomTabScreenProps<TabParams, K>, NativeStackScreenProps<StackParams>>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends StackParams {}
  }
}
