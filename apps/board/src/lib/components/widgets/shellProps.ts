import type { ComponentProps } from "svelte";
import type WidgetShell from "./WidgetShell.svelte";

/** What the board gives every widget: its place, its layer and how to change them. */
export type WidgetShellProps = Pick<
  ComponentProps<typeof WidgetShell>,
  | "x"
  | "y"
  | "w"
  | "h"
  | "z"
  | "selected"
  | "onSelect"
  | "onMoveStart"
  | "onResizeStart"
  | "onBringForward"
  | "onSendBackward"
  | "onDelete"
>;
