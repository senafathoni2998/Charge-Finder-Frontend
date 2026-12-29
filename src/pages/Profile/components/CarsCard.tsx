import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import EditIcon from "@mui/icons-material/Edit";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDialog, RowMenu, SectionCard, Tag } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import { useCars } from "../../../hooks/useCars";
import { ROW_SX, UI } from "../../../theme/theme";
import { batteryLevel, isCarCharging, MAX_CARS } from "../../../utils/cars";

const LOW_BATTERY_PERCENT = 20;

/** The driver's cars: which one is in use, and adding, editing or removing one. */
export default function CarsCard() {
  const { t } = useTranslation("profile");
  const navigate = useNavigate();
  const { cars, activeCar, loading, setActive, remove } = useCars();
  // The car that the question is about. Stays while the question closes.
  const [chosen, setChosen] = useState<UserCar | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const details = (car: UserCar) =>
    [
      car.connectorTypes.join(", ") || t("cars.noConnectors"),
      car.batteryCapacity && t("cars.capacity", { capacity: car.batteryCapacity }),
      car.minKW && t("cars.minPower", { power: car.minKW }),
    ]
      .filter(Boolean)
      .join(", ");

  return (
    <SectionCard
      title={t("cars.title")}
      subtitle={cars.length ? t("cars.subtitle") : undefined}
    >
      {loading ? (
        <Skeleton variant="rounded" height={104} sx={{ borderRadius: 3 }} />
      ) : null}

      {cars.length ? (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
          {cars.map((car) => {
            const inUse = car.id === activeCar?.id;
            const percent = car.batteryPercent;
            return (
              <Box
                component="li"
                key={car.id}
                sx={{
                  ...ROW_SX,
                  listStyle: "none",
                  ...(inUse && {
                    borderColor: "rgba(124,92,255,0.4)",
                    backgroundColor: "rgba(124,92,255,0.06)",
                  }),
                }}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "flex-start" }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={1}
                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                      <Typography
                        sx={{
                          fontWeight: 800,
                          color: UI.text,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {car.name}
                      </Typography>
                      {inUse ? (
                        <Tag tone="brand" label={t("cars.inUse")} />
                      ) : null}
                      {isCarCharging(car) ? (
                        <Tag tone="good" label={t("cars.charging")} />
                      ) : null}
                    </Stack>
                    <Typography
                      variant="body2"
                      sx={{ color: UI.text2, mt: 0.5 }}
                    >
                      {details(car)}
                    </Typography>
                  </Box>
                  <RowMenu
                    label={t("cars.options", { name: car.name })}
                    actions={[
                      {
                        label: t("actions.edit", { ns: "common" }),
                        icon: <EditIcon fontSize="small" />,
                        onClick: () => navigate(`/profile/cars/${car.id}/edit`),
                      },
                      {
                        label: isCarCharging(car)
                          ? t("cars.removeBusy")
                          : t("cars.remove"),
                        icon: <DeleteOutlineIcon fontSize="small" />,
                        danger: true,
                        disabled: isCarCharging(car),
                        onClick: () => {
                          setChosen(car);
                          setRemoving(true);
                        },
                      },
                    ]}
                  />
                </Stack>

                {percent != null ? (
                  <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: "center", mt: 1 }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ color: UI.text, fontWeight: 700 }}
                    >
                      {t("cars.battery", { level: batteryLevel(car) })}
                    </Typography>
                    <Box
                      aria-hidden
                      sx={{
                        flex: 1,
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: "rgba(10,10,16,0.06)",
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          width: `${percent}%`,
                          height: "100%",
                          borderRadius: 999,
                          backgroundColor:
                            percent <= LOW_BATTERY_PERCENT
                              ? UI.danger
                              : "#2e7d32",
                        }}
                      />
                    </Box>
                  </Stack>
                ) : null}

                {inUse ? null : (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => void setActive(car.id).then(setError)}
                    sx={{ mt: 1.25, minHeight: 36 }}
                  >
                    {t("cars.use")}
                  </Button>
                )}
              </Box>
            );
          })}
        </Stack>
      ) : null}

      {!loading && !cars.length ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("cars.empty")}
        </Typography>
      ) : null}

      {cars.length >= MAX_CARS ? (
        <Typography variant="body2" sx={{ color: UI.text3 }}>
          {t("cars.limit", { max: MAX_CARS })}
        </Typography>
      ) : loading ? null : (
        <Button
          variant={cars.length ? "outlined" : "contained"}
          startIcon={<AddIcon />}
          onClick={() => navigate("/profile/cars/new")}
          sx={{ alignSelf: { sm: "flex-start" } }}
        >
          {t("cars.add")}
        </Button>
      )}

      <ConfirmDialog
        open={removing}
        title={t("cars.removeTitle", { name: chosen?.name })}
        message={t("cars.removeMessage")}
        confirmLabel={t("cars.remove")}
        onConfirm={() => (chosen ? remove(chosen.id) : null)}
        onClose={() => setRemoving(false)}
      />

      <Snackbar
        open={!!error}
        autoHideDuration={6000}
        onClose={() => setError(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="error" variant="filled" onClose={() => setError(null)}>
          {error}
        </Alert>
      </Snackbar>
    </SectionCard>
  );
}
