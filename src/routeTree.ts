import { rootRoute } from "./routes/__root";
import { signInRoute } from "./routes/signin";
import { signUpRoute } from "./routes/signup";
import { protectedLayout } from "./routes/_protected";
import { indexRoute } from "./routes/index";
import { chordsRoute } from "./routes/chords";
import { playRoute, editChordsRoute } from "./routes/play";

export const routeTree = rootRoute.addChildren([
	signInRoute,
	signUpRoute,
	protectedLayout.addChildren([
		indexRoute,
		chordsRoute,
		playRoute.addChildren([
			editChordsRoute,
		]),
	]),
]);
