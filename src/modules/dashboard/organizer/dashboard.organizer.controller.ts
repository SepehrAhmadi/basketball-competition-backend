import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import dashboardOrganizerService from "./dashboard.organizer.service.ts";

async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await dashboardOrganizerService.getDashboard(
      req.organizerContext!.organizerId,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.dashboard,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  getDashboard,
};
