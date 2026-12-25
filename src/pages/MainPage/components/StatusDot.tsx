import { Box } from "@mui/material";

type StatusDotProps = {
  color: string;
  /** Set by MUI when the dot is used as a chip's icon. */
  className?: string;
};

// The colour a status has on the map, so the filters double as its legend.
export default function StatusDot({ color, className }: StatusDotProps) {
  return (
    <Box
      component="span"
      className={className}
      sx={{
        width: 9,
        height: 9,
        flexShrink: 0,
        borderRadius: 999,
        backgroundColor: color,
      }}
    />
  );
}
