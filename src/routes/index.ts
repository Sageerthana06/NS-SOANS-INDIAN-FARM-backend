import { Router } from "express";
import adminRouter from "./admin.routes.js";
import customerRouter from "./customer.routes.js";
import healthRouter from "./health.routes.js";
import ordersRouter from "./orders.routes.js";
import productsRouter from "./products.routes.js";

const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/customer", customerRouter);
apiRouter.use("/orders", ordersRouter);
apiRouter.use("/products", productsRouter);

export default apiRouter;
