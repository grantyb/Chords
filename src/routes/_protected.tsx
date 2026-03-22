import { createRoute, redirect, Outlet, useRouter } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { fetchMe } from "../lib/api";
import { AccountModal } from "../components/AccountModal";
import type { AuthUser } from "../types";

export const protectedLayout = createRoute({
	getParentRoute: () => rootRoute,
	id: "_protected",
	validateSearch: (search: Record<string, unknown>): { account?: boolean } => ({
		account: search.account === true || search.account === "true" ? true : undefined,
	}),
	beforeLoad: async () => {
		try {
			const user = await fetchMe();
			return { user };
		} catch {
			throw redirect({ to: "/signin" });
		}
	},
	component: ProtectedLayout,
});

function ProtectedLayout() {
	const router = useRouter();
	const { account } = protectedLayout.useSearch();
	const { user } = protectedLayout.useRouteContext() as { user: AuthUser };

	const closeModal = () => {
		router.history.back();
	};

	return (
		<>
			<Outlet />
			{account && <AccountModal user={user} onClose={closeModal} />}
		</>
	);
}
