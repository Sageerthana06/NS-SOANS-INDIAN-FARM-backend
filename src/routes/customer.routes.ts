import { Router } from "express";
import {
  completeCustomerPasswordReset,
  loginCustomerAccount,
  logoutCustomer,
  readCustomerSession,
  registerCustomerAccount,
  requestCustomerPasswordReset,
} from "../controllers/customer-auth.controller.js";
import { listCustomerOrders, readCustomerOrder } from "../controllers/customer-orders.controller.js";
import { optionalCustomer, requireCustomer } from "../middleware/customer-session.middleware.js";

const customerRouter = Router();

customerRouter.post("/register", registerCustomerAccount);
customerRouter.post("/login", loginCustomerAccount);
customerRouter.post("/password-reset/request", requestCustomerPasswordReset);
customerRouter.post("/password-reset/complete", completeCustomerPasswordReset);
customerRouter.get("/session", optionalCustomer, readCustomerSession);
customerRouter.post("/logout", logoutCustomer);
customerRouter.use(requireCustomer);
customerRouter.get("/orders", listCustomerOrders);
customerRouter.get("/orders/:orderNumber", readCustomerOrder);

export default customerRouter;
