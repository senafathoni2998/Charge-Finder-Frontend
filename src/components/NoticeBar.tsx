import { Button, Stack, Typography } from "@mui/material";
import { Link } from "react-router";
import type { ReactNode } from "react";
import { UI } from "../theme/theme";

type NoticeBarProps = {
  children: ReactNode;
  action: { label: string } & ({ to: string } | { onClick: () => void });
};

/** Something to know about what is on the page, with one thing to do about it. */
export default function NoticeBar({
  children,
  action: { label, ...way },
}: NoticeBarProps) {
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        pl: 1.5,
        pr: 0.5,
        py: 0.75,
        borderRadius: 3,
        border: `1px solid ${UI.border}`,
        // On a phone it lies over the map, and a tint alone would let that through.
        backgroundColor: UI.surface,
        backgroundImage: `linear-gradient(${UI.brandTint}, ${UI.brandTint})`,
      }}
    >
      <Typography
        role="status"
        variant="body2"
        sx={{ color: UI.text, fontWeight: 650 }}
      >
        {children}
      </Typography>
      <Button
        size="small"
        {...("to" in way ? { component: Link, to: way.to } : way)}
        sx={{
          flexShrink: 0,
          textTransform: "none",
          fontWeight: 800,
          color: UI.brand,
        }}
      >
        {label}
      </Button>
    </Stack>
  );
}
