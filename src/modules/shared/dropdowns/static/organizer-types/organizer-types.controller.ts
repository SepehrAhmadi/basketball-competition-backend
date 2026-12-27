import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import organizerTypesService from "./organizer-types.service.ts";

async function getAll(_req: Request, res: Response, next: NextFunction) {
  try {
    const organizerTypes = organizerTypesService.getAllOrganizerTypes();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerTypes.fetched,
      { organizerTypes },
    );
  } catch (error) {
    next(error);
  }
}

export default { getAll };
