import { z } from 'zod';

const METHOD_VALUES = ['studio', 'popup', 'postal'];
const methodSchema = z.enum(METHOD_VALUES, {
  errorMap: () => ({ message: 'Choose how you would like to hand over your device' }),
});

const detailsFields = {
  firstName: z
    .string({ required_error: 'Enter your first name', invalid_type_error: 'Enter your first name' })
    .trim()
    .min(1, 'Enter your first name')
    .max(60, 'First name must be 60 characters or fewer'),
  lastName: z
    .string({ required_error: 'Enter your last name', invalid_type_error: 'Enter your last name' })
    .trim()
    .min(1, 'Enter your last name')
    .max(60, 'Last name must be 60 characters or fewer'),
  email: z
    .string({ required_error: 'Enter your email address', invalid_type_error: 'Enter your email address' })
    .trim()
    .min(1, 'Enter your email address')
    .max(254, 'Email address is too long')
    .email('Enter a valid email address'),
  phone: z
    .string({ required_error: 'Enter a phone number', invalid_type_error: 'Enter a phone number' })
    .trim()
    .min(7, 'Enter a phone number we can reach you on')
    .max(20, 'Phone number must be 20 characters or fewer')
    .regex(/^[0-9+()\-\s]+$/, 'Use numbers, spaces and + ( ) - only'),
  brand: z
    .string({ required_error: 'Choose your device brand', invalid_type_error: 'Choose your device brand' })
    .trim()
    .min(1, 'Choose your device brand')
    .max(40, 'Brand must be 40 characters or fewer'),
  model: z
    .string({ required_error: 'Enter your device model', invalid_type_error: 'Enter your device model' })
    .trim()
    .min(2, 'Enter your device model')
    .max(80, 'Model must be 80 characters or fewer'),
  notes: z
    .string()
    .trim()
    .max(1000, 'Keep notes under 1,000 characters')
    .optional()
    .default(''),
  addressLine: z
    .string()
    .trim()
    .max(120, 'Address must be 120 characters or fewer')
    .optional()
    .default(''),
  postcode: z
    .string()
    .trim()
    .max(12, 'Postcode must be 12 characters or fewer')
    .optional()
    .default(''),
  termsAccepted: z
    .boolean({ required_error: 'Please accept the repair terms to continue', invalid_type_error: 'Please accept the repair terms to continue' })
    .refine((value) => value === true, { message: 'Please accept the repair terms to continue' }),
};

function addPostalIssues(data, ctx) {
  if (data.method !== 'postal') return;
  if (!data.addressLine || data.addressLine.trim().length < 5) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['addressLine'], message: 'Enter the address where your device is kept' });
  }
  if (!data.postcode || data.postcode.trim().length < 5) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['postcode'], message: 'Enter a valid postcode' });
  }
}

export const detailsSchema = z
  .object({
    method: methodSchema,
    ...detailsFields,
  })
  .superRefine(addPostalIssues);

export const bookingSchema = z
  .object({
    repairId: z.string().trim().min(1, 'Choose a repair to continue').max(60, 'Repair id is too long'),
    method: methodSchema,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
    slot: z.string().trim().min(1, 'Choose a time slot').max(30, 'Time slot is too long'),
    isStudent: z.boolean({ required_error: 'Tell us whether to apply the student discount', invalid_type_error: 'Tell us whether to apply the student discount' }),
    ...detailsFields,
  })
  .superRefine(addPostalIssues);

export const lookupSchema = z.object({
  reference: z
    .string({ required_error: 'Enter your booking reference', invalid_type_error: 'Enter your booking reference' })
    .trim()
    .min(4, 'Enter your booking reference')
    .max(20, 'Booking reference is too long')
    .regex(/^[A-Za-z0-9-]+$/, 'Use the reference from your booking, like RL-AB12CD34'),
  email: z
    .string({ required_error: 'Enter the email you booked with', invalid_type_error: 'Enter the email you booked with' })
    .trim()
    .min(1, 'Enter the email you booked with')
    .max(254, 'Email address is too long')
    .email('Enter a valid email address'),
});
