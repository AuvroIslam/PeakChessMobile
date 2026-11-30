// One icon set for the whole app, the same drawings as the website (Icon.tsx there). Never emoji.
import { memo } from "react";
import { SvgXml } from "react-native-svg";
import { C } from "../theme";
import { ICON_XML, type IconName } from "./iconSvgs";

export type { IconName } from "./iconSvgs";

export const Icon = memo(function Icon({ name, size = 18, color = C.chalk }: { name: IconName; size?: number; color?: string }) {
  return <SvgXml xml={ICON_XML[name]} width={size} height={size} color={color} />;
});
