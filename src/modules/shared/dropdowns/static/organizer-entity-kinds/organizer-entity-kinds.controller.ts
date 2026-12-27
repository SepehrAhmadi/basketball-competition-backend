import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import organizerEntityKindsService from "./organizer-entity-kinds.service.ts";

async function getAll(_req: Request, res: Response, next: NextFunction) {
  try {
    const entityKinds = organizerEntityKindsService.getAllOrganizerEntityKinds();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerEntityKinds.fetched,
      { entityKinds },
    );
  } catch (error) {
    next(error);
  }
}

export default { getAll };
