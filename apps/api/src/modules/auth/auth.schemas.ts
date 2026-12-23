import { z } from "zod";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(80),
    lastName: z.string().trim().min(1, "Last name is required").max(80),
    email: z.string().trim().toLowerCase().email("Valid email address is required"),
    password: passwordSchema.optional(),
    confirmPassword: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== undefined || data.confirmPassword !== undefined) {
      if (!data.password || data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["confirmPassword"],
          message: "Passwords do not match",
        });
      }
    }
  });

export const setPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(6, "Invalid verification code"),
  email: z.string().trim().toLowerCase().email("Valid email address is required").optional(),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email address is required"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email address is required"),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email address is required"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid reset token"),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

const NIGERIA_PHONE_REGEX = /^(\+234[789][01]\d{8}|0[789][01]\d{8})$/;
const E164_PHONE_REGEX = /^\+[1-9]\d{7,14}$/;

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Country code must be a 2-letter ISO code")
      .optional(),
    phoneNumber: z.string().trim().min(7).max(20).optional(),
    expectedSalaryDay: z.number().int().min(1).max(31).nullable().optional(),
    notificationPrefs: z.record(z.unknown()).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.phoneNumber && data.countryCode === "NG") {
      if (!NIGERIA_PHONE_REGEX.test(data.phoneNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phoneNumber"],
          message: "Enter a valid Nigerian phone number (e.g. +2348012345678 or 08012345678)",
        });
      }
    } else if (data.phoneNumber && data.countryCode && data.countryCode !== "NG") {
      if (!E164_PHONE_REGEX.test(data.phoneNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phoneNumber"],
          message: "Enter a valid international phone number in E.164 format (e.g. +14155550100)",
        });
      }
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
