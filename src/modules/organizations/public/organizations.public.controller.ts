import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import organizationsPublicService from "./organizations.public.service.ts";

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await organizationsPublicService.getPublicOrganization(
      Number(req.params.id),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organization.found,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { getById };
