type Store = "android" | "ios";

type App = {
  name: string;
  /** Only when somebody says that it does. The pages of Charge+ in the stores do not. */
  showsFreePorts: boolean;
} & Record<Store, string>;

// Where a driver starts a charge and pays. The names are the ones that the server gives
// the operators.
const APPS = new Map<string, App>([
  [
    "PLN",
    {
      name: "PLN Mobile",
      showsFreePorts: true,
      android: "com.icon.pln123",
      ios: "id1299581030",
    },
  ],
  [
    "Voltron",
    {
      name: "Voltron",
      showsFreePorts: true,
      android: "id.voltron",
      ios: "id6448490407",
    },
  ],
  [
    "Starvo",
    {
      name: "Starvo",
      showsFreePorts: true,
      android: "com.moizasia.starvo_mobile",
      ios: "id1564681962",
    },
  ],
  [
    "Charge+",
    {
      name: "Charge+",
      showsFreePorts: false,
      android: "com.chargeplus.chargeapp",
      ios: "id1481750244",
    },
  ],
]);

const STORES: Record<Store, string> = {
  android: "https://play.google.com/store/apps/details?id=",
  ios: "https://apps.apple.com/id/app/",
};

type Device = Pick<Navigator, "userAgent" | "maxTouchPoints">;

const storesOf = ({ userAgent, maxTouchPoints }: Device): Store[] => {
  if (/android/i.test(userAgent)) return ["android"];
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const isIpad = /macintosh/i.test(userAgent) && maxTouchPoints > 1;
  if (isIpad || /iphone|ipad|ipod/i.test(userAgent)) return ["ios"];
  return ["android", "ios"];
};

/**
 * The app of whoever runs a station, with where to get it for this device. On a computer
 * that is both stores. Null when we do not know of one.
 */
export const operatorApp = (
  operator: string | undefined,
  device: Device = navigator,
) => {
  const app = operator ? APPS.get(operator) : undefined;
  if (!app) return null;
  return {
    name: app.name,
    showsFreePorts: app.showsFreePorts,
    links: storesOf(device).map((store) => ({
      store,
      href: STORES[store] + app[store],
    })),
  };
};
