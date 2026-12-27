import { z } from "zod";
import { registry } from "../../../../../swagger/registry.ts";
import { successResponseSchema } from "../../../../../swagger/helpers.ts";
import { messages } from "../../../../../language/message.ts";

const organizerEntityKindEnum = z
  .enum(["LEGAL_ENTITY", "INDIVIDUAL"])
  .openapi("OrganizerEntityKindOptionValue");

const organizerEntityKindItemSchema = z
  .object({
    value: organizerEntityKindEnum,
    label: z.string().openapi({ example: "شخص حقوقی" }),
  })
  .openapi("OrganizerEntityKindItem");

const organizerEntityKindsDataSchema = z.object({
  entityKinds: z.array(organizerEntityKindItemSchema),
});

registry.registerPath({
  method: "get",
  path: "/dropdown/organizer-entity-kinds",
  tags: ["Dropdowns"],
  summary: "Get all organizer entity kinds with Persian labels",
  description:
    "Returns the list of organizer entity kind enum values with Persian display labels for dropdown usage.",
  security: [],
  responses: {
    "200": {
      description: "List of organizer entity kinds",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerEntityKindsDataSchema, {
            messageExample: messages.success.organizerEntityKinds.fetched,
          }),
        },
      },
    },
  },
});
