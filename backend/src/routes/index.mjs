import fs from "node:fs";
import path from "node:path";
import { getDb } from "../config/db.mjs";
import { resolveLocalUploadPath } from "../config/storage.mjs";
import {
  handleAddWishlist,
  handleCreateAddress,
  handleDeleteAddress,
  handleGetCart,
  handleGetCustomerOrderDetail,
  handleGetCustomerOrders,
  handleGetProfile,
  handleGetWishlist,
  handleListAddresses,
  handleMergeCart,
  handleRemoveWishlist,
  handleReplaceCart,
  handleUpdateProfile,
} from "../controllers/accountController.mjs";
import {
  handleAdminCreateCategory,
  handleAdminCreateCoupon,
  handleAdminCreateProduct,
  handleAdminDeleteCategory,
  handleAdminDeleteCoupon,
  handleAdminDeleteProduct,
  handleAdminExportCsv,
  handleAdminGetOrder,
  handleAdminGetProduct,
  handleAdminGetSettings,
  handleAdminListCategories,
  handleAdminListCouponRedemptions,
  handleAdminListCoupons,
  handleAdminListCustomers,
  handleAdminListOrders,
  handleAdminListProducts,
  handleAdminOverview,
  handleAdminSalesReport,
  handleAdminUpdateCategory,
  handleAdminUpdateCoupon,
  handleAdminUpdateOrder,
  handleAdminUpdateProduct,
  handleAdminUpdateSettings,
} from "../controllers/adminController.mjs";
import {
  handleAdminLogin,
  handleAdminLogout,
  handleAdminMe,
  handleAdminRefresh,
  handleAdminVerify2FA,
  handleCustomerLogin,
  handleCustomerLogout,
  handleCustomerMe,
  handleCustomerRefresh,
  handleCustomerRegister,
  handleForgotPassword,
  handleGetCsrfToken,
  handleResetPassword,
} from "../controllers/authController.mjs";
import {
  handleDisableAdmin2FA,
  handleGetAdminSecurity,
  handleRevokeOtherAdminSessions,
  handleSetupAdmin2FA,
  handleVerifyAdmin2FASetup,
} from "../controllers/securityController.mjs";
import { handleValidateCoupon } from "../controllers/couponController.mjs";
import {
  handleCancelPayment,
  handleConfirmPayment,
  handleCreateOrder,
  handleInitiatePayment,
  handleValidateCheckout,
} from "../controllers/orderController.mjs";
import {
  handleGetPublicCategories,
  handleGetPublicProductDetail,
  handleGetPublicProducts,
  handleGetPublicSettings,
} from "../controllers/productController.mjs";
import { handleAdminUpload } from "../controllers/uploadController.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { HttpError } from "../utils/httpError.mjs";

const MIME_MAP = {
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const ROUTES = [
  [
    "GET",
    /^\/api\/health$/,
    async (_req, res) => {
      try {
        getDb().prepare("SELECT 1").get();
        sendJson(res, 200, { ok: true, service: "maison-ambre-backend", database: "ready" });
      } catch {
        sendJson(res, 503, { ok: false, error: "Database connection unavailable." });
      }
    },
  ],

  // Public Storefront
  ["GET", /^\/api\/products$/, handleGetPublicProducts],
  ["GET", /^\/api\/products\/(?<id>[^/]+)$/, handleGetPublicProductDetail],
  ["GET", /^\/api\/categories$/, handleGetPublicCategories],
  ["GET", /^\/api\/settings\/public$/, handleGetPublicSettings],
  ["POST", /^\/api\/coupons\/validate$/, handleValidateCoupon],
  ["POST", /^\/api\/orders\/validate-checkout$/, handleValidateCheckout],
  ["POST", /^\/api\/orders$/, handleCreateOrder],
  ["POST", /^\/api\/payments\/initiate$/, handleInitiatePayment],
  ["POST", /^\/api\/payments\/confirm$/, handleConfirmPayment],
  ["POST", /^\/api\/payments\/cancel$/, handleCancelPayment],

  // Customer Authentication
  ["GET", /^\/api\/auth\/csrf$/, handleGetCsrfToken],
  ["POST", /^\/api\/auth\/register$/, handleCustomerRegister],
  ["POST", /^\/api\/auth\/login$/, handleCustomerLogin],
  ["POST", /^\/api\/auth\/refresh$/, handleCustomerRefresh],
  ["POST", /^\/api\/auth\/logout$/, handleCustomerLogout],
  ["GET", /^\/api\/auth\/me$/, handleCustomerMe],
  ["POST", /^\/api\/auth\/forgot-password$/, handleForgotPassword],
  ["POST", /^\/api\/auth\/reset-password$/, handleResetPassword],

  // Customer Account
  ["GET", /^\/api\/account\/profile$/, handleGetProfile],
  ["PATCH", /^\/api\/account\/profile$/, handleUpdateProfile],
  ["GET", /^\/api\/account\/orders$/, handleGetCustomerOrders],
  ["GET", /^\/api\/account\/orders\/(?<id>[^/]+)$/, handleGetCustomerOrderDetail],
  ["GET", /^\/api\/account\/cart$/, handleGetCart],
  ["PUT", /^\/api\/account\/cart$/, handleReplaceCart],
  ["POST", /^\/api\/account\/cart\/merge$/, handleMergeCart],
  ["GET", /^\/api\/account\/addresses$/, handleListAddresses],
  ["POST", /^\/api\/account\/addresses$/, handleCreateAddress],
  ["DELETE", /^\/api\/account\/addresses\/(?<id>[^/]+)$/, handleDeleteAddress],
  ["GET", /^\/api\/account\/wishlist$/, handleGetWishlist],
  ["POST", /^\/api\/account\/wishlist$/, handleAddWishlist],
  ["DELETE", /^\/api\/account\/wishlist\/(?<productId>[^/]+)$/, handleRemoveWishlist],

  // Admin Authentication
  ["POST", /^\/api\/admin\/auth\/login$/, handleAdminLogin],
  ["POST", /^\/api\/admin\/auth\/verify-2fa$/, handleAdminVerify2FA],
  ["POST", /^\/api\/admin\/auth\/refresh$/, handleAdminRefresh],
  ["POST", /^\/api\/admin\/auth\/logout$/, handleAdminLogout],
  ["GET", /^\/api\/admin\/auth\/me$/, handleAdminMe],

  // Admin Security & 2FA
  ["GET", /^\/api\/admin\/security$/, handleGetAdminSecurity],
  ["POST", /^\/api\/admin\/security\/sessions\/revoke-others$/, handleRevokeOtherAdminSessions],
  ["POST", /^\/api\/admin\/security\/2fa\/setup$/, handleSetupAdmin2FA],
  ["POST", /^\/api\/admin\/security\/2fa\/verify-setup$/, handleVerifyAdmin2FASetup],
  ["POST", /^\/api\/admin\/security\/2fa\/disable$/, handleDisableAdmin2FA],

  // Admin Protected Management
  ["GET", /^\/api\/admin\/overview$/, handleAdminOverview],
  ["GET", /^\/api\/admin\/products$/, handleAdminListProducts],
  ["POST", /^\/api\/admin\/products$/, handleAdminCreateProduct],
  ["GET", /^\/api\/admin\/products\/(?<id>[^/]+)$/, handleAdminGetProduct],
  ["PATCH", /^\/api\/admin\/products\/(?<id>[^/]+)$/, handleAdminUpdateProduct],
  ["DELETE", /^\/api\/admin\/products\/(?<id>[^/]+)$/, handleAdminDeleteProduct],

  ["GET", /^\/api\/admin\/categories$/, handleAdminListCategories],
  ["POST", /^\/api\/admin\/categories$/, handleAdminCreateCategory],
  ["PATCH", /^\/api\/admin\/categories\/(?<id>[^/]+)$/, handleAdminUpdateCategory],
  ["DELETE", /^\/api\/admin\/categories\/(?<id>[^/]+)$/, handleAdminDeleteCategory],

  ["GET", /^\/api\/admin\/coupons$/, handleAdminListCoupons],
  ["GET", /^\/api\/admin\/coupons\/redemptions$/, handleAdminListCouponRedemptions],
  ["POST", /^\/api\/admin\/coupons$/, handleAdminCreateCoupon],
  ["PATCH", /^\/api\/admin\/coupons\/(?<id>[^/]+)$/, handleAdminUpdateCoupon],
  ["DELETE", /^\/api\/admin\/coupons\/(?<id>[^/]+)$/, handleAdminDeleteCoupon],

  ["GET", /^\/api\/admin\/orders$/, handleAdminListOrders],
  ["GET", /^\/api\/admin\/orders\/(?<id>[^/]+)$/, handleAdminGetOrder],
  ["PATCH", /^\/api\/admin\/orders\/(?<id>[^/]+)$/, handleAdminUpdateOrder],
  ["GET", /^\/api\/admin\/customers$/, handleAdminListCustomers],
  ["GET", /^\/api\/admin\/reports$/, handleAdminSalesReport],
  ["GET", /^\/api\/admin\/reports\/export$/, handleAdminExportCsv],

  ["GET", /^\/api\/admin\/settings$/, handleAdminGetSettings],
  ["PATCH", /^\/api\/admin\/settings$/, handleAdminUpdateSettings],
  ["POST", /^\/api\/admin\/uploads$/, handleAdminUpload],
];

export async function dispatchRoute(req, res) {
  const host = req.headers.host || "localhost:4000";
  const url = new URL(req.url || "/", `http://${host}`);
  const pathname = url.pathname;
  const method = (req.method || "GET").toUpperCase();

  // Serve static uploaded assets cleanly (models & images)
  if ((method === "GET" || method === "HEAD") && pathname.startsWith("/uploads/")) {
    const filePath = resolveLocalUploadPath(pathname);
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new HttpError(404, "Uploaded asset not found.");
    }
    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": MIME_MAP[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    if (method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  for (const [routeMethod, pattern, handler] of ROUTES) {
    if (method !== routeMethod) continue;
    const match = pathname.match(pattern);
    if (match) {
      await handler(req, res, match.groups || {}, url.searchParams);
      return;
    }
  }

  throw new HttpError(404, `Endpoint ${method} ${pathname} not found.`);
}
