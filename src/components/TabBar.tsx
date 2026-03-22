import { Link, useMatchRoute } from "@tanstack/react-router";

const tabs = [
	{ to: "/", label: "Search" },
	{ to: "/recent", label: "Recent" },
	{ to: "/favourites", label: "Favourites" },
] as const;

export function TabBar() {
	const matchRoute = useMatchRoute();

	return (
		<div className="tab-bar">
			{tabs.map((tab) => {
				const isActive = matchRoute({ to: tab.to, fuzzy: false });
				return (
					<Link key={tab.to} to={tab.to} className={`tab ${isActive ? "active" : ""}`}>
						{tab.label}
					</Link>
				);
			})}
		</div>
	);
}
