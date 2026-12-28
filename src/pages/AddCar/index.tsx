import { useState } from "react";
import { Box, Stack } from "@mui/material";
import { UI } from "../../theme/theme";
import { useAppSelector } from "../../app/hooks";
import { useDetourEnd } from "../../hooks/useDetour";
import type { CarFormValues } from "../../forms/schemas";
import { CONNECTOR_OPTIONS, POWER_MAX, POWER_MIN, POWER_STEP } from "./constants";
import { createCarRequest } from "./addCarRoute";
import AddCarHeader from "./components/AddCarHeader";
import AddCarFormCard from "./components/AddCarFormCard";

// Add car page container. The form state lives in AddCarFormCard
// (react-hook-form); this page owns the submit side-effect and navigation.
export default function AddCarPage() {
  const email = useAppSelector((state) => state.auth.email) || "";
  const userId = useAppSelector((state) => state.auth.userId) || "";
  const [serverError, setServerError] = useState<string | null>(null);

  // Back to the page that sent the person here to add a car first, if there is one.
  const leave = useDetourEnd("/profile");

  // Validated by zodResolver(carFormSchema) before this runs.
  const handleSubmit = async (values: CarFormValues) => {
    setServerError(null);
    const result = await createCarRequest({
      userId,
      email,
      name: values.name,
      connectorTypes: values.connectorTypes,
      minKW: values.minKW,
      batteryCapacity: values.batteryCapacity,
      batteryPercent: values.batteryPercent,
    });
    if (result.ok) {
      leave();
    } else {
      setServerError(result.error);
    }
  };

  return (
    <Box
      sx={{
        backgroundColor: UI.bg,
        px: { xs: 2, md: 3 },
        py: { xs: 2.5, md: 4 },
      }}
    >
      <Box sx={{ maxWidth: 720, mx: "auto" }}>
        <Stack spacing={2.5}>
          <AddCarHeader />
          <AddCarFormCard
            connectorOptions={CONNECTOR_OPTIONS}
            minPower={{ min: POWER_MIN, max: POWER_MAX, step: POWER_STEP }}
            serverError={serverError}
            onDismissError={() => setServerError(null)}
            onSubmit={handleSubmit}
            onCancel={leave}
          />
        </Stack>
      </Box>
    </Box>
  );
}
