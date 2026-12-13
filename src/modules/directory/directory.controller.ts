import type { Request, Response, NextFunction } from "express";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import directoryService from "./directory.service.ts";
import type { DirectoryQuery } from "./directory.validation.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as DirectoryQuery;
    const data = await directoryService.searchDirectory(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.directory.list,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { list };
