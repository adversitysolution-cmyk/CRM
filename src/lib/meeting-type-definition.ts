import { z } from "zod";

export const meetingQuestionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/),
  label: z.string().trim().min(3).max(160),
  type: z.enum(["TEXT", "TEXTAREA", "SELECT"]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).max(12),
});

export const meetingTypeInputSchema = z
  .object({
    name: z.string().trim().min(3).max(100),
    description: z.string().trim().max(500),
    durationMinutes: z.number().int().min(15).max(180),
    bufferMinutes: z.number().int().min(0).max(120),
    minimumNoticeHours: z.number().int().min(0).max(720),
    bookingHorizonDays: z.number().int().min(1).max(180),
    locationType: z.enum(["VIDEO", "PHONE", "IN_PERSON", "EXTERNAL_LINK"]),
    locationDetails: z.string().trim().max(500),
    questions: z.array(meetingQuestionSchema).max(10),
  })
  .superRefine((value, ctx) => {
    if (
      ["IN_PERSON", "EXTERNAL_LINK"].includes(value.locationType) &&
      !value.locationDetails
    )
      ctx.addIssue({
        code: "custom",
        path: ["locationDetails"],
        message: "Enter the location or meeting link",
      });
    if (value.locationType === "EXTERNAL_LINK") {
      try {
        if (new URL(value.locationDetails).protocol !== "https:")
          throw new Error();
      } catch {
        ctx.addIssue({
          code: "custom",
          path: ["locationDetails"],
          message: "Enter an HTTPS meeting link",
        });
      }
    }
    const ids = new Set<string>();
    for (const [index, question] of value.questions.entries()) {
      if (ids.has(question.id))
        ctx.addIssue({
          code: "custom",
          path: ["questions", index],
          message: "Question IDs must be unique",
        });
      ids.add(question.id);
      if (question.type === "SELECT" && question.options.length < 2)
        ctx.addIssue({
          code: "custom",
          path: ["questions", index],
          message: "Add at least two choices",
        });
      if (
        new Set(question.options.map((option) => option.toLowerCase())).size !==
        question.options.length
      )
        ctx.addIssue({
          code: "custom",
          path: ["questions", index],
          message: "Choices must be unique",
        });
    }
  });

export type MeetingTypeInput = z.infer<typeof meetingTypeInputSchema>;
