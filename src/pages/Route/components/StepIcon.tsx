import type { SvgIconProps } from "@mui/material";
import DirectionsBoatIcon from "@mui/icons-material/DirectionsBoat";
import ForkLeftIcon from "@mui/icons-material/ForkLeft";
import ForkRightIcon from "@mui/icons-material/ForkRight";
import MergeIcon from "@mui/icons-material/Merge";
import NavigationIcon from "@mui/icons-material/Navigation";
import RoundaboutLeftIcon from "@mui/icons-material/RoundaboutLeft";
import SportsScoreIcon from "@mui/icons-material/SportsScore";
import StraightIcon from "@mui/icons-material/Straight";
import TurnLeftIcon from "@mui/icons-material/TurnLeft";
import TurnRightIcon from "@mui/icons-material/TurnRight";
import TurnSharpLeftIcon from "@mui/icons-material/TurnSharpLeft";
import TurnSharpRightIcon from "@mui/icons-material/TurnSharpRight";
import TurnSlightLeftIcon from "@mui/icons-material/TurnSlightLeft";
import TurnSlightRightIcon from "@mui/icons-material/TurnSlightRight";
import UTurnLeftIcon from "@mui/icons-material/UTurnLeft";
import UTurnRightIcon from "@mui/icons-material/UTurnRight";
import type { StepKind } from "../../../api/directions";

const ICONS: Record<StepKind, typeof StraightIcon> = {
  start: NavigationIcon,
  arrive: SportsScoreIcon,
  straight: StraightIcon,
  slightRight: TurnSlightRightIcon,
  right: TurnRightIcon,
  sharpRight: TurnSharpRightIcon,
  uturnRight: UTurnRightIcon,
  uturnLeft: UTurnLeftIcon,
  sharpLeft: TurnSharpLeftIcon,
  left: TurnLeftIcon,
  slightLeft: TurnSlightLeftIcon,
  keepRight: ForkRightIcon,
  keepLeft: ForkLeftIcon,
  merge: MergeIcon,
  // Clockwise, as everywhere in Indonesia.
  roundabout: RoundaboutLeftIcon,
  roundaboutExit: TurnSlightLeftIcon,
  ferry: DirectionsBoatIcon,
};

/** What to do at a step. The words next to it say the same. */
export default function StepIcon({ kind, ...props }: { kind: StepKind } & SvgIconProps) {
  const Icon = ICONS[kind] ?? StraightIcon;
  return <Icon aria-hidden {...props} />;
}
