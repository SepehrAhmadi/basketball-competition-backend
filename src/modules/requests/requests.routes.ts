import { Router } from "express";
import membershipRequestsRoutes from "./membership/membership-requests.routes.ts";

const router = Router();

router.use("/", membershipRequestsRoutes);

export default router;
