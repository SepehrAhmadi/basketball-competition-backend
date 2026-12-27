import type { Request, Response, NextFunction } from "express";
import organizersService, {
  type CreateOrganizerInput,
  type UpdateOrganizerProfileInput,
} from "./organizers.service.ts";
import { extractUploadedOrganizerMedia } from "./lib/organizer.media.ts";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.validatedBody as CreateOrganizerInput;
    const media = extractUploadedOrganizerMedia(req.files);
    const result = await organizersService.createOrganizer(
      input,
      req.userId as number,
      media,
    );
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.organizer.created,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await organizersService.listMyOrganizers(req.userId as number);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizer.myList,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function checkSlug(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as { slug: string };
    const result = await organizersService.checkOrganizerSlug(query.slug);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizer.slugChecked,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await organizersService.getCurrentOrganizerProfile(
      req.organizerContext!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizer.found,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.validatedBody as UpdateOrganizerProfileInput;
    const media = extractUploadedOrganizerMedia(req.files);
    const result = await organizersService.updateCurrentOrganizerProfile(
      req.organizerContext!,
      input,
      media,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizer.updated,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default { create, listMine, checkSlug, getProfile, updateProfile };
