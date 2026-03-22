import { createRoute, redirect, Outlet } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { fetchMe } from "../lib/api";

export const protectedLayout = createRoute({
	getParentRoute: () => rootRoute,
	id: "_protected",
	beforeLoad: async () => {
		try {
			const user = await fetchMe();
			return { user };
		} catch {
			throw redirect({ to: "/signin" });
		}
	},
	component: () => <Outlet />,
});
