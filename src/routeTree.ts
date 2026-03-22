import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";
import { songRoute } from "./routes/song";

export const routeTree = rootRoute.addChildren([indexRoute, songRoute]);
