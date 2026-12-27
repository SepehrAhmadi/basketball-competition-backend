import { z } from "zod";
import { registry } from "../../../../../swagger/registry.ts";
import { successResponseSchema } from "../../../../../swagger/helpers.ts";
import { messages } from "../../../../../language/message.ts";

const organizerTypeEnum = z
  .enum(["FEDERATION", "REGIONAL_BOARD", "CLUB_ACADEMY", "INDEPENDENT"])
  .openapi("OrganizerTypeOptionValue");

const organizerTypeItemSchema = z
  .object({
    value: organizerTypeEnum,
    label: z.string().openapi({ example: "هیئت استان / شهرستان" }),
  })
  .openapi("OrganizerTypeItem");

const organizerTypesDataSchema = z.object({
  organizerTypes: z.array(organizerTypeItemSchema),
});

registry.registerPath({
  method: "get",
  path: "/dropdown/organizer-types",
  tags: ["Dropdowns"],
  summary: "Get all organizer types with Persian labels",
  description:
    "Returns the list of organizer type enum values with Persian display labels for dropdown usage.",
  security: [],
  responses: {
    "200": {
      description: "List of organizer types",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerTypesDataSchema, {
            messageExample: messages.success.organizerTypes.fetched,
          }),
        },
      },
    },
  },
});
