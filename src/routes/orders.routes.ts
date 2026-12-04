import { Router } from "express";
import { postOrder, readOrder, readOrderTracking } from "../controllers/orders.controller.js";
import { optionalCustomer } from "../middleware/customer-session.middleware.js";

const ordersRouter = Router();

ordersRouter.post("/", optionalCustomer, postOrder);
ordersRouter.get("/:orderNumber/tracking", optionalCustomer, readOrderTracking);
ordersRouter.get("/:orderNumber", optionalCustomer, readOrder);

export default ordersRouter;
