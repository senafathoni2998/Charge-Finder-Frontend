import { Stack, Typography } from "@mui/material";
import { UI } from "../theme/theme";

/** A name and what belongs to it. Goes in a `dl`. */
const InfoRow = ({ label, value }: { label: string; value: string }) => {
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ justifyContent: "space-between", alignItems: "baseline" }}
    >
      <Typography
        component="dt"
        variant="body2"
        sx={{ color: UI.text3, fontWeight: 750 }}
      >
        {label}
      </Typography>
      <Typography
        component="dd"
        variant="body2"
        sx={{ m: 0, color: UI.text, fontWeight: 900, textAlign: "right" }}
      >
        {value}
      </Typography>
    </Stack>
  );
};

export default InfoRow;
