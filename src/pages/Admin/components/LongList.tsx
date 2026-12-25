import { useState, type ReactNode } from "react";
import { Box, Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

const FIRST = 10;
const MORE = 20;

/** Starts with a few rows, so that whatever comes after the list stays within reach. */
export default function LongList<T extends { id: string }>({
  items,
  children,
}: {
  items: T[];
  children: (item: T) => ReactNode;
}) {
  const { t } = useTranslation("admin");
  const [shown, setShown] = useState(FIRST);
  const left = items.length - shown;

  return (
    <>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {items.slice(0, shown).map((item) => (
          <Box
            component="li"
            key={item.id}
            sx={{
              py: 1.5,
              "&:first-of-type": { pt: 0.5 },
              "& + &": { borderTop: `1px solid ${UI.border2}` },
            }}
          >
            {children(item)}
          </Box>
        ))}
      </Box>
      {left > 0 ? (
        <Button variant="outlined" onClick={() => setShown(shown + MORE)}>
          {t("showMore", { left })}
        </Button>
      ) : null}
    </>
  );
}
