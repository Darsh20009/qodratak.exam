import { Router, type IRouter } from "express";
import healthRouter from "./health";
import supportTicketsRouter from "./supportTickets";
import doctorPortalRouter from "./doctorPortal";

const router: IRouter = Router();

router.use(healthRouter);
router.use(supportTicketsRouter);
router.use("/doctor-portal", doctorPortalRouter);

export default router;
