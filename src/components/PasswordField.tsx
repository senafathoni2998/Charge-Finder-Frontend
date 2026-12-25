import { useState, type ReactNode } from "react";
import {
  IconButton,
  InputAdornment,
  TextField,
  type TextFieldProps,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { useTranslation } from "react-i18next";

/** A password that can be shown while typing. */
export default function PasswordField({
  startAdornment,
  ...props
}: TextFieldProps & { startAdornment?: ReactNode }) {
  const { t } = useTranslation("common");
  const [shown, setShown] = useState(false);

  return (
    <TextField
      fullWidth
      {...props}
      type={shown ? "text" : "password"}
      slotProps={{
        input: {
          startAdornment,
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                onClick={() => setShown((value) => !value)}
                aria-label={shown ? t("password.hide") : t("password.show")}
              >
                {shown ? <VisibilityOffIcon /> : <VisibilityIcon />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
