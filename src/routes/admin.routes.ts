import { Router } from "express";
import { getAdminSession, loginAdmin, logoutAdmin } from "../controllers/admin.controller.js";
import { listCustomersForAdmin, readCustomerForAdmin } from "../controllers/admin-customers.controller.js";
import {
  changeInternalNote,
  changeOrderStatus,
  changePaymentStatus,
  changeOrderTracking,
  listOrdersForAdmin,
  readOrderStatsForAdmin,
  readOrderForAdmin,
} from "../controllers/admin-orders.controller.js";
import { requireAdmin } from "../middleware/require-admin.middleware.js";
import {
  createProductForAdmin,
  deleteProductForAdmin,
  listProductCategoriesForAdmin,
  listProductsForAdmin,
  removeProductCategoryForAdmin,
  renameProductCategoryForAdmin,
  updateProductForAdmin,
} from "../controllers/admin-products.controller.js";

const adminRouter = Router();

adminRouter.post("/login", loginAdmin);
adminRouter.get("/session", getAdminSession);
adminRouter.post("/logout", requireAdmin, logoutAdmin);
adminRouter.use(requireAdmin);
adminRouter.get("/products", listProductsForAdmin);
adminRouter.get("/products/categories", listProductCategoriesForAdmin);
adminRouter.post("/products", createProductForAdmin);
adminRouter.patch("/products/categories/:category", renameProductCategoryForAdmin);
adminRouter.delete("/products/categories/:category", removeProductCategoryForAdmin);
adminRouter.patch("/products/:id", updateProductForAdmin);
adminRouter.delete("/products/:id", deleteProductForAdmin);
adminRouter.get("/orders/stats", readOrderStatsForAdmin);
adminRouter.get("/customers", listCustomersForAdmin);
adminRouter.get("/customers/:customerId", readCustomerForAdmin);
adminRouter.get("/orders", listOrdersForAdmin);
adminRouter.get("/orders/:orderNumber", readOrderForAdmin);
adminRouter.patch("/orders/:orderNumber/status", changeOrderStatus);
adminRouter.patch("/orders/:orderNumber/payment", changePaymentStatus);
adminRouter.patch("/orders/:orderNumber/note", changeInternalNote);
adminRouter.patch("/orders/:orderNumber/tracking", changeOrderTracking);

export default adminRouter;
