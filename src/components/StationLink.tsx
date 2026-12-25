import { Typography } from "@mui/material";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { Link } from "react-router";
import { UI } from "../theme/theme";

/** The name of a station. Leads to its page when it is known which one it is. */
export default function StationLink({
  id,
  name,
}: {
  id?: string | null;
  name: string;
}) {
  const sx = { fontWeight: 800, color: UI.text, overflowWrap: "anywhere" };
  if (!id) return <Typography sx={sx}>{name}</Typography>;
  return (
    <Typography
      component={Link}
      to={`/station/${id}`}
      sx={{
        ...sx,
        display: "inline-flex",
        alignItems: "center",
        textDecoration: "none",
        "&:hover": { textDecoration: "underline" },
      }}
    >
      {name}
      <ChevronRightIcon fontSize="small" sx={{ color: UI.text3 }} />
    </Typography>
  );
}
