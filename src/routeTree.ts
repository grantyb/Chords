import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";
import { chordsRoute } from "./routes/chords";
import { playRoute } from "./routes/play";

export const routeTree = rootRoute.addChildren([
	indexRoute,
	chordsRoute,
	playRoute,
]);
