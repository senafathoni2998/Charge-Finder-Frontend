import { Box } from "@mui/material";
import type { Station } from "../models/model";
import { UI } from "../theme/theme";
import { thumbOf } from "../utils/stationPictures";

const SIDE = 60;

/** The small picture next to the name of a station. It says nothing that the name does not. */
export default function StationThumb({ station }: { station: Station }) {
  const src = thumbOf(station);
  return (
    <Box
      component="img"
      // Otherwise the picture of the station before it stays until this one is there.
      key={src}
      src={src}
      alt=""
      width={SIDE}
      height={SIDE}
      // A list can be hundreds of stations long.
      loading="lazy"
      decoding="async"
      sx={{
        width: SIDE,
        height: SIDE,
        flexShrink: 0,
        objectFit: "cover",
        borderRadius: 2,
        background: UI.brandGrad,
      }}
    />
  );
}
