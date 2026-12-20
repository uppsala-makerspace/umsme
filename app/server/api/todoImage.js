import { WebApp } from "meteor/webapp";
import { makeTodoImageHandler } from "/imports/common/server/todo/images";

// Serves the images of Att göra with signed URLs, minted by the methods after
// their own checks (common/server/todo/images.js).
WebApp.handlers.use("/api/todo", makeTodoImageHandler());
