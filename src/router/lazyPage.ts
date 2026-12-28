import type { ComponentType } from "react";
import type { RouteObject } from "react-router";

type PageModule = { default: ComponentType };

/**
 * A page whose code is fetched when somebody goes there.
 *
 * When that fails, React Router takes the route for one that is still on its way and
 * empties the whole screen, whatever error element there is. A page that throws does
 * get to the error element, so that is what a failure becomes here.
 */
export const lazyPage =
  <Module extends PageModule>(
    load: () => Promise<Module>,
    rest?: (module: Module) => Pick<RouteObject, "loader" | "action">,
  ) =>
  async () => {
    try {
      const module = await load();
      return { Component: module.default, ...rest?.(module) };
    } catch (error) {
      return {
        Component: () => {
          throw error;
        },
      };
    }
  };
