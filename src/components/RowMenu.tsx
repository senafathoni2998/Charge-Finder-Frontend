import { useState, type ReactNode } from "react";
import { IconButton, ListItemIcon, Menu, MenuItem } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { UI } from "../theme/theme";

type RowAction = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Shown in red. */
  danger?: boolean;
  disabled?: boolean;
};

/** The button at the end of a row in a list, with what can be done to that row. */
export default function RowMenu({
  label,
  actions,
}: {
  label: string;
  actions: RowAction[];
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);

  return (
    <>
      <IconButton
        aria-label={label}
        aria-haspopup="menu"
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ my: -1, mr: -0.5 }}
      >
        <MoreVertIcon />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {actions.map((action) => (
          <MenuItem
            key={action.label}
            disabled={action.disabled}
            onClick={() => {
              close();
              action.onClick();
            }}
            sx={{
              ...(action.danger && { color: "error.main" }),
              // The label can say why it is off, so it has to stay readable.
              "&.Mui-disabled": { opacity: 1, color: UI.text2 },
            }}
          >
            <ListItemIcon sx={{ color: "inherit" }}>{action.icon}</ListItemIcon>
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
