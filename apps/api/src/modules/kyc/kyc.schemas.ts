import { z } from "zod";

export const submitIdentitySchema = z
  .object({
    idType: z.enum(["BVN", "NIN", "PASSPORT", "NATIONAL_ID"]),
    idNumber: z.string().trim().min(5, "Identity number is required").max(40),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be YYYY-MM-DD")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if ((data.idType === "BVN" || data.idType === "NIN") && !/^\d{11}$/.test(data.idNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["idNumber"],
        message: `${data.idType} must be exactly 11 digits`,
      });
    }
  });

export const submitLivenessSchema = z.object({
  kycRecordId: z.string().trim().min(1, "KYC record ID is required"),
  selfieBase64: z
    .string()
    .trim()
    .min(100, "Please capture or upload a clear selfie image")
    .max(5_000_000, "Selfie image is too large (max ~3.5MB)"),
});

export type SubmitIdentityInput = z.infer<typeof submitIdentitySchema>;
export type SubmitLivenessRequest = z.infer<typeof submitLivenessSchema>;
