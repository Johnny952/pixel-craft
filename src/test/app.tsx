import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { Route as ImageRoute } from "@/routes/imagen";
import { Route as MenuRoute } from "@/routes/index";
import { Route as FabricsRoute } from "@/routes/tejidos";

/** The three pages of the app, on a history kept in memory. */
export function renderApp(url: string) {
  const root = createRootRoute();
  const at = (route: { update(options: never): unknown }, path: string) =>
    route.update({ id: path, path, getParentRoute: () => root } as never) as never;
  const router = createRouter({
    routeTree: root.addChildren([
      at(MenuRoute, "/"),
      at(ImageRoute, "/imagen"),
      at(FabricsRoute, "/tejidos"),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  return { ...render(<RouterProvider router={router as never} />), router };
}

/** A chosen file, with the `text()` jsdom does not have. */
export function jsonFile(value: unknown, name = "archivo.json") {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  const file = new File([text], name);
  if (!file.text) file.text = async () => text;
  return file;
}
