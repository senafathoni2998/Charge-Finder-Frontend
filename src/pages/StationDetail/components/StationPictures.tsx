import { useMemo, useRef, useState } from "react";
import { Box, IconButton, Skeleton, Stack } from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useTranslation } from "react-i18next";
import { useOnlineStatus } from "../../../hooks/useOnlineStatus";
import { UI } from "../../../theme/theme";
import {
  picturesOf,
  type StationPictureView,
} from "../../../utils/stationPictures";
import type { Station } from "../types";

const HEIGHT = { xs: 208, sm: 188 };
const ALONE_HEIGHT = { xs: 208, sm: 260 };
const GAP = 10;
/** As many as fit next to each other on a wide screen. A phone shows one. */
const COLUMNS = 3;

/**
 * What there is to see of a station: photos, or illustrations as long as there are none.
 * Next to each other where there is room, and one at a time to swipe through on a phone.
 */
export default function StationPictures({
  station,
}: {
  /** Null while it is loading. */
  station: Station | null;
}) {
  return (
    <Box
      sx={{
        position: "relative",
        p: { xs: 0, sm: `${GAP}px` },
        pb: { sm: 0 },
        "&:has(ul:focus-visible)::after": {
          content: '""',
          position: "absolute",
          inset: { xs: 0, sm: `${GAP}px ${GAP}px 0` },
          border: `3px solid ${UI.brand}`,
          borderRadius: { xs: 0, sm: 3 },
          pointerEvents: "none",
        },
      }}
    >
      {station ? (
        <Strip station={station} />
      ) : (
        <Skeleton
          variant="rounded"
          sx={{ height: HEIGHT, borderRadius: { xs: 0, sm: 3 } }}
        />
      )}
    </Box>
  );
}

function Strip({ station }: { station: Station }) {
  const { t } = useTranslation("stationDetail");
  const isOnline = useOnlineStatus();
  const pictures = useMemo(() => picturesOf(station), [station]);
  const strip = useRef<HTMLUListElement>(null);
  const [first, setFirst] = useState(0);
  const count = pictures.length;
  const columns = Math.min(COLUMNS, count);

  const widthOfOne = () =>
    strip.current ? strip.current.scrollWidth / count : 0;
  const move = (by: number) =>
    strip.current?.scrollBy({ left: by * widthOfOne() });

  return (
    <>
      <Box
        component="ul"
        ref={strip}
        aria-label={t("pictures.list", { name: station.name })}
        // Lets the arrow keys move it.
        tabIndex={count > 1 ? 0 : undefined}
        onScroll={() =>
          setFirst(
            Math.round((strip.current?.scrollLeft ?? 0) / (widthOfOne() || 1)),
          )
        }
        sx={{
          display: "flex",
          gap: { xs: 0, sm: `${GAP}px` },
          m: 0,
          p: 0,
          listStyle: "none",
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          // Drawn below, on top of the pictures.
          outline: "none",
          "@media (prefers-reduced-motion: no-preference)": {
            scrollBehavior: "smooth",
          },
        }}
      >
        {pictures.map((picture, i) => (
          <Picture
            // One that did not load gets another chance.
            key={`${picture.src} ${isOnline}`}
            picture={picture}
            name={station.name}
            isFirst={i === 0}
            height={count === 1 ? ALONE_HEIGHT : HEIGHT}
            width={`calc((100% - ${(columns - 1) * GAP}px) / ${columns})`}
          />
        ))}
      </Box>
      {count > 1 ? <Dots count={count} current={first} /> : null}
      {count > COLUMNS ? (
        <>
          <Arrow
            side="left"
            label={t("pictures.previous")}
            isAtEnd={first <= 0}
            onClick={() => move(-1)}
          />
          <Arrow
            side="right"
            label={t("pictures.next")}
            isAtEnd={first >= count - COLUMNS}
            onClick={() => move(1)}
          />
        </>
      ) : null}
    </>
  );
}

function Picture({
  picture,
  name,
  isFirst,
  height,
  width,
}: {
  picture: StationPictureView;
  name: string;
  isFirst: boolean;
  height: typeof HEIGHT;
  width: string;
}) {
  const { t } = useTranslation("stationDetail");
  const [failed, setFailed] = useState(false);
  const [description, caption] = (() => {
    switch (picture.kind) {
      case "photo":
        return [picture.label ?? t("pictures.photo", { name }), picture.label];
      case "place":
        return [t(`pictures.place.${picture.place}`), t("pictures.ofPlace")];
      case "charger":
        return [
          t(`pictures.charger.${picture.speed}`),
          t("pictures.ofCharger"),
        ];
      case "plug":
        return [
          t("pictures.plug", { type: picture.type }),
          t("pictures.ofPlug", { type: picture.type }),
        ];
    }
  })();

  return (
    <Box
      component="li"
      sx={{
        position: "relative",
        flex: { xs: "0 0 100%", sm: `0 0 ${width}` },
        height,
        scrollSnapAlign: "start",
        overflow: "hidden",
        borderRadius: { xs: 0, sm: 3 },
        // What there is to see until it has loaded, and when it does not.
        background: UI.brandGrad,
      }}
    >
      {failed ? (
        <Box role="img" aria-label={description} sx={{ height: "100%" }} />
      ) : (
        <Box
          component="img"
          src={picture.src}
          alt={description}
          loading={isFirst ? "eager" : "lazy"}
          fetchPriority={isFirst ? "high" : undefined}
          decoding="async"
          onError={() => setFailed(true)}
          sx={{
            display: "block",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            // Not the description, on top of the caption, while it is loading.
            color: "transparent",
          }}
        />
      )}
      {caption ? (
        <Box
          // It says the same as the description of the picture.
          aria-hidden
          sx={{
            position: "absolute",
            left: 10,
            bottom: 10,
            boxSizing: "border-box",
            // On a phone there are up to five dots next to it.
            maxWidth: { xs: "calc(100% - 106px)", sm: "calc(100% - 20px)" },
            px: 1.1,
            py: 0.35,
            borderRadius: 999,
            border: `1px solid ${UI.border2}`,
            backgroundColor: "rgba(255,255,255,0.88)",
            color: UI.text,
            fontSize: 12.5,
            fontWeight: 750,
            lineHeight: 1.5,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {caption}
        </Box>
      ) : null}
    </Box>
  );
}

/** How many there are and which one this is, on a phone. */
function Dots({ count, current }: { count: number; current: number }) {
  return (
    <Stack
      direction="row"
      spacing={0.75}
      aria-hidden
      sx={{
        display: { xs: "flex", sm: "none" },
        position: "absolute",
        right: 12,
        bottom: 18,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <Box
          key={i}
          sx={{
            width: i === current ? 20 : 7,
            height: 7,
            borderRadius: 999,
            backgroundColor: i === current ? "#fff" : "rgba(255,255,255,0.65)",
            boxShadow: "0 0 3px rgba(10,10,16,0.45)",
            transition: "width 160ms ease",
          }}
        />
      ))}
    </Stack>
  );
}

/** Only on a wide screen. On a phone there is swiping. */
function Arrow({
  side,
  label,
  isAtEnd,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  /** Nothing more on this side. It stays, or a keyboard would lose its place. */
  isAtEnd: boolean;
  onClick: () => void;
}) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <IconButton
      aria-label={label}
      aria-disabled={isAtEnd}
      onClick={isAtEnd ? undefined : onClick}
      sx={{
        display: { xs: "none", sm: "inline-flex" },
        position: "absolute",
        top: "50%",
        [side]: 18,
        transform: "translateY(-50%)",
        backgroundColor: "rgba(255,255,255,0.92)",
        color: UI.text,
        boxShadow: "0 4px 14px rgba(10,10,16,0.22)",
        opacity: isAtEnd ? 0.45 : 1,
        cursor: isAtEnd ? "default" : "pointer",
        "&:hover": { backgroundColor: "#fff" },
      }}
    >
      <Icon />
    </IconButton>
  );
}
