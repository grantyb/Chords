import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";
import { recentRoute } from "./routes/recent";
import { favouritesRoute } from "./routes/favourites";
import { playRoute } from "./routes/play";

export const routeTree = rootRoute.addChildren([
	indexRoute,
	recentRoute,
	favouritesRoute,
	playRoute,
]);
