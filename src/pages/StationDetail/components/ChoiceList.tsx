import { useId } from "react";
import {
  Box,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from "@mui/material";
import { UI } from "../../../theme/theme";

export type Choice<T extends string> = {
  value: T;
  label: string;
  detail?: string;
  /** Shown at the far end, for something to compare the choices by. */
  aside?: string;
  disabled?: boolean;
};

type ChoiceListProps<T extends string> = {
  label: string;
  choices: Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
};

const boxSx = (selected: boolean) => ({
  borderRadius: 3,
  border: `1px solid ${selected ? "rgba(124,92,255,0.45)" : UI.border2}`,
  backgroundColor: selected ? "rgba(124,92,255,0.07)" : "rgba(10,10,16,0.02)",
});

/** Pick one. When only one thing is possible it is shown as a fact, not a question. */
export default function ChoiceList<T extends string>({
  label,
  choices,
  value,
  onChange,
}: ChoiceListProps<T>) {
  const labelId = useId();
  const onlyChoice =
    choices.length === 1 && !choices[0].disabled ? choices[0] : null;

  return (
    <Stack spacing={1}>
      <Typography
        id={labelId}
        variant="body2"
        sx={{ fontWeight: 800, color: UI.text }}
      >
        {label}
      </Typography>
      {onlyChoice ? (
        <Box sx={{ px: 1.5, py: 1.25, ...boxSx(false) }}>
          <ChoiceText {...onlyChoice} />
        </Box>
      ) : (
        <RadioGroup
          aria-labelledby={labelId}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value as T)}
          sx={{ gap: 1, flexWrap: "nowrap" }}
        >
          {choices.map((choice) => (
            <FormControlLabel
              key={choice.value}
              value={choice.value}
              disabled={choice.disabled}
              control={<Radio />}
              disableTypography
              label={<ChoiceText {...choice} />}
              sx={{
                m: 0,
                pr: 1.5,
                py: 0.5,
                ...boxSx(choice.value === value),
              }}
            />
          ))}
        </RadioGroup>
      )}
    </Stack>
  );
}

function ChoiceText({ label, detail, aside, disabled }: Choice<string>) {
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ flex: 1, alignItems: "center", opacity: disabled ? 0.55 : 1 }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 800, color: UI.text }}>{label}</Typography>
        {detail ? (
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {detail}
          </Typography>
        ) : null}
      </Box>
      {aside ? (
        <Typography
          variant="body2"
          sx={{ fontWeight: 700, color: UI.text, whiteSpace: "nowrap" }}
        >
          {aside}
        </Typography>
      ) : null}
    </Stack>
  );
}
