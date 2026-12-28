import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Box, Button, type SxProps } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";

const MORE = 20;

const RULED_SX = {
  py: 1.5,
  "&:first-of-type": { pt: 0.5 },
  "& + &": { borderTop: `1px solid ${UI.border2}` },
};

/**
 * Starts with a few rows, so that whatever comes after the list stays within reach and
 * a slow phone does not freeze while it draws hundreds of them.
 */
export default function LongList<T extends { id: string }>({
  items,
  first = 10,
  rowSx = RULED_SX,
  children,
}: {
  items: T[];
  first?: number;
  rowSx?: SxProps;
  children: (item: T) => ReactNode;
}) {
  const { t } = useTranslation("common");
  const [shown, setShown] = useState(first);
  const list = useRef<HTMLUListElement>(null);
  const left = items.length - shown;

  const showMore = () => {
    flushSync(() => setShown(shown + MORE));
    // The button can be gone now. Whoever uses a keyboard goes on from the first new row.
    const row = list.current?.children[shown] as HTMLElement | undefined;
    if (!row) return;
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
  };

  return (
    <>
      <Box component="ul" ref={list} sx={{ m: 0, p: 0, listStyle: "none" }}>
        {items.slice(0, shown).map((item) => (
          <Box component="li" key={item.id} sx={rowSx}>
            {children(item)}
          </Box>
        ))}
      </Box>
      {left > 0 ? (
        <Button variant="outlined" onClick={showMore}>
          {t("showMore", { left })}
        </Button>
      ) : null}
    </>
  );
}
