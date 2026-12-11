import { z } from 'zod';
import { parseContact } from '../utils/contact.js';
import { decodeCursor } from '../utils/cursor.js';

const contact = z.string().trim().max(254).transform((value, ctx) => {
  const parsed = parseContact(value);
  if (!parsed) {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid email address or Ethiopian phone number.' });
    return z.NEVER;
  }
  return parsed;
});

const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), 'Use letters and numbers.');

export const username = z.string().trim().regex(/^[A-Za-z0-9_]{3,20}$/, 'Use 3–20 letters, numbers or underscores.');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
  username,
  contact,
  password,
  acceptTerms: z.literal(true, { error: 'You need to accept the terms and privacy policy.' }),
});

export const loginSchema = z.object({
  // A badly formatted contact simply fails to match an account.
  contact: z.string().trim().max(254).transform((v) => parseContact(v)),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export const verifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

// Phone and email verification ---------------------------------------------------------

/** Ethiopian mobile number in any common form (09…, 07…, 2519…, +2519…), normalised to +251XXXXXXXXX. */
export const phoneSendSchema = z.object({
  // Only Ethiopia is supported by the SMS provider; the field exists so the UI can show it.
  countryCode: z.literal('+251', { error: 'Only Ethiopian (+251) numbers are supported.' }).optional().default('+251'),
  phone: z.string().trim().max(20).transform((value, ctx) => {
    const parsed = parseContact(value.replace(/[()\s.-]/g, ''));
    if (parsed?.channel !== 'phone') {
      ctx.addIssue({ code: 'custom', message: 'Enter an Ethiopian mobile number, e.g. 0911 234 567 or 0711 234 567.' });
      return z.NEVER;
    }
    return parsed.value;
  }),
});

export const emailSendSchema = z.object({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email({ error: 'Enter a valid email address.' })),
});

export const otpSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export const paymentSchema = z.object({
  // mobile_money | bank | card: hosted providers (sandbox). cbe | telebirr: manual transfer approved by an admin.
  method: z.enum(['mobile_money', 'bank', 'card', 'cbe', 'telebirr']),
  // Only the sandbox provider reads this.
  simulate: z.enum(['success', 'failure']).optional(),
  // Manual payments: the transfer's transaction ID from the bank receipt or telebirr SMS, and who sent it.
  transactionId: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{6,40}$/, 'Use the letters and numbers of the transaction ID (6–40 characters).').optional(),
  payerName: z.string().trim().min(2, 'Enter the sender name.').max(100).optional(),
  payerAccount: z.string().trim().max(50).optional().or(z.literal('')),
});

export const paymentReferenceSchema = z.object({
  reference: z.string().regex(/^[A-Z0-9-]{6,32}$/, 'Invalid reference.'),
});

export const onboardingSchema = z.object({
  bio: z.string().trim().max(160).optional().default(''),
  interests: z.array(z.string().trim().min(1).max(30)).max(20).optional().default([]),
  privacy: z.enum(['community', 'friends', 'private']).default('friends'),
  hasPhoto: z.boolean().optional(),
});

export const usernameQuerySchema = z.object({ u: username });

// ---- Feed ------------------------------------------------------------------

// Plain text only (the client renders it as text). Control characters other than
// newline and tab are removed; PostgreSQL rejects NUL outright.
const plainText = (max, label) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim())
    .pipe(z.string().max(max, `${label} can be at most ${max} characters.`));

const visibility = z.enum(['public', 'friends', 'private'], { error: 'Choose who can see this post.' });

export const createPostSchema = z.object({
  body: plainText(5000, 'Posts').optional().default(''),
  visibility: visibility.optional().default('public'),
});

export const updatePostSchema = z
  .object({ body: plainText(5000, 'Posts').optional(), visibility: visibility.optional() })
  .refine((v) => v.body !== undefined || v.visibility !== undefined, { message: 'Nothing to update.', path: ['body'] });

export const reactionSchema = z.object({ type: z.enum(['like', 'love', 'laugh', 'wow', 'support']) });

export const commentSchema = z.object({
  body: plainText(1000, 'Comments').pipe(z.string().min(1, 'Write a comment first.')),
});

export const postIdParams = z.object({ postId: z.uuid('Invalid post.') });
export const commentIdParams = z.object({ commentId: z.uuid('Invalid comment.') });

export const pageQuery = z.object({
  cursor: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const decoded = decodeCursor(v);
      if (!decoded) {
        ctx.addIssue({ code: 'custom', message: 'Invalid page cursor.' });
        return z.NEVER;
      }
      return decoded;
    }),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

// Community features -----------------------------------------------------------------------------
import { offsetPageQuery } from '../utils/pagination.js';
import { GROUP_CATEGORIES } from '../services/groupService.js';

const text = (min, max, label) => plainText(max, label).pipe(z.string().min(min, min === 1 ? `${label} cannot be empty.` : `${label} needs at least ${min} characters.`));
const optionalText = (max, label) => plainText(max, label).optional();
const uuid = (what = 'item') => z.uuid(`Invalid ${what}.`);
const searchText = z.string().trim().min(2, 'Type at least 2 characters.').max(100);

export const userIdParams = z.object({ userId: uuid('member') });
export const usernameParams = z.object({ username });
export const idParams = z.object({ id: uuid() });
export const numericIdParams = z.object({ id: z.coerce.number().int().positive() });
export const groupMemberParams = z.object({ id: uuid('group'), userId: uuid('member') });
export const offsetPage = z.object(offsetPageQuery());

export const friendRequestSchema = z.object({ userId: uuid('member') });

export const profileUpdateSchema = z
  .object({
    fullName: text(2, 100, 'Name').optional(),
    bio: optionalText(160, 'Bio'),
    location: optionalText(100, 'Location'),
    occupation: optionalText(100, 'Occupation'),
    interests: z.array(z.string().trim().min(1).max(30)).max(20, 'Choose at most 20 interests.').optional(),
    visibility: z.enum(['community', 'friends', 'private']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');

export const openConversationSchema = z.object({ userId: uuid('member') });
export const messageSchema = z.object({ body: text(1, 2000, 'Message') });

export const groupSchema = z.object({
  name: text(3, 80, 'Group name'),
  description: optionalText(1000, 'Description').default(''),
  category: z.enum(GROUP_CATEGORIES, { error: 'Choose a category.' }),
  privacy: z.enum(['public', 'private']).default('public'),
});
export const groupUpdateSchema = z
  .object({
    name: text(3, 80, 'Group name').optional(),
    description: optionalText(1000, 'Description'),
    category: z.enum(GROUP_CATEGORIES).optional(),
    privacy: z.enum(['public', 'private']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const groupListQuery = z.object({
  ...offsetPageQuery(30, 12),
  q: z.string().trim().max(100).optional(),
  category: z.enum(GROUP_CATEGORIES).optional(),
  mine: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});
export const groupMembersQuery = z.object({ status: z.enum(['active', 'pending']).default('active') });
export const groupRoleSchema = z.object({ role: z.enum(['admin', 'member']) });
export { GROUP_CATEGORIES };

const futureDate = z.coerce.date({ error: 'Enter a valid date and time.' });
const httpsUrl = z.string().trim().max(500).refine((u) => /^https:\/\/[^\s]+$/.test(u), 'Use a full https:// link.');
const eventFields = {
  title: text(3, 120, 'Title'),
  description: optionalText(2000, 'Description'),
  location: optionalText(200, 'Location'),
  onlineUrl: z.union([httpsUrl, z.literal('')]).optional(),
  startsAt: futureDate,
  endsAt: futureDate.nullable().optional(),
  capacity: z.coerce.number().int().min(1).max(10000).nullable().optional(),
};
export const eventSchema = z
  .object(eventFields)
  .refine((e) => e.startsAt > new Date(), { message: 'The start must be in the future.', path: ['startsAt'] })
  .refine((e) => !e.endsAt || e.endsAt > e.startsAt, { message: 'The end must be after the start.', path: ['endsAt'] })
  .refine((e) => e.location || e.onlineUrl, { message: 'Add a location or an online link.', path: ['location'] });
export const eventUpdateSchema = z
  .object(Object.fromEntries(Object.entries(eventFields).map(([k, v]) => [k, v.optional()])))
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const eventListQuery = z.object({
  ...offsetPageQuery(30, 12),
  scope: z.enum(['upcoming', 'past', 'mine', 'going']).default('upcoming'),
  q: z.string().trim().max(100).optional(),
});

export const reportSchema = z.object({
  targetType: z.enum(['post', 'comment', 'user', 'group', 'event', 'message']),
  targetId: z.string().trim().min(1).max(64),
  reason: z.enum(['spam', 'harassment', 'hate', 'scam', 'fake_account', 'fake_engagement', 'inappropriate', 'privacy', 'other'], { error: 'Choose a reason.' }),
  details: optionalText(1000, 'Details'),
}).refine((r) => r.targetType === 'user' || z.uuid().safeParse(r.targetId).success, { message: 'Invalid item.', path: ['targetId'] });

export const searchQuery = z.object({ q: searchText, type: z.enum(['all', 'members', 'posts', 'groups', 'events']).default('all') });

export const privacySchema = z
  .object({
    profileVisibility: z.enum(['community', 'friends', 'private']).optional(),
    friendRequestsFrom: z.enum(['everyone', 'nobody']).optional(),
    messagesFrom: z.enum(['friends', 'nobody']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const notificationSettingsSchema = z
  .object(Object.fromEntries(['friendRequests', 'reactions', 'comments', 'groups', 'events'].map((k) => [k, z.boolean().optional()])))
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const accountSchema = z
  .object({ fullName: text(2, 100, 'Name').optional(), username: username.optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1, 'Enter your current password.').max(128), newPassword: password });

export const ticketSchema = z.object({
  name: text(2, 100, 'Name'),
  contact: z.string().trim().max(254).refine((v) => parseContact(v) !== null, 'Enter an email address or Ethiopian phone number.'),
  category: z.enum(['account', 'payment', 'technical', 'report', 'feedback', 'other']),
  subject: text(3, 120, 'Subject'),
  message: text(10, 4000, 'Message'),
});

// Admin
const status = z.enum(['unverified', 'awaiting_payment', 'payment_pending', 'active', 'suspended']);
export const adminUsersQuery = z.object({
  ...offsetPageQuery(100, 20),
  q: z.string().trim().max(100).optional(),
  status: status.optional(),
  role: z.enum(['member', 'moderator', 'admin']).optional(),
  verified: z.enum(['email', 'phone', 'none']).optional(),
});
export const adminSearchQuery = z.object({ ...offsetPageQuery(100, 20), q: z.string().trim().max(100).optional() });
export const adminPostsQuery = adminSearchQuery.extend({ status: z.enum(['active', 'removed']).default('active') });
export const adminReportsQuery = z.object({
  ...offsetPageQuery(100, 20),
  status: z.enum(['open', 'resolved', 'dismissed']).optional(),
  type: z.enum(['post', 'comment', 'user', 'group', 'event', 'message']).optional(),
});
export const adminPaymentsQuery = adminSearchQuery.extend({ status: z.enum(['pending', 'confirmed', 'failed', 'refunded']).optional() });
export const adminAuditQuery = adminSearchQuery.extend({ actor: z.string().trim().max(20).optional() });
export const adminTicketsQuery = adminSearchQuery.extend({ status: z.enum(['open', 'answered', 'closed']).optional() });
export const reasonSchema = z.object({ reason: text(3, 500, 'Reason') });
export const warnSchema = z.object({ message: text(3, 500, 'Message') });
export const roleSchema = z.object({ role: z.enum(['member', 'moderator', 'admin']) });
export const resolveReportSchema = z.object({
  action: z.enum(['dismiss', 'remove_content', 'warn_user', 'suspend_user']),
  note: optionalText(1000, 'Note'),
});
export const ruleSchema = z.object({
  section: z.enum(['condition', 'rule']),
  title: text(2, 80, 'Title'),
  body: text(2, 500, 'Text'),
  position: z.coerce.number().int().min(0).max(1000).optional(),
});
export const ruleUpdateSchema = z
  .object({ title: text(2, 80, 'Title').optional(), body: text(2, 500, 'Text').optional(), position: z.coerce.number().int().min(0).max(1000).optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const announcementSchema = z.object({ title: text(3, 120, 'Title'), body: text(1, 2000, 'Text'), published: z.boolean().optional() });
export const announcementUpdateSchema = z
  .object({ title: text(3, 120, 'Title').optional(), body: text(1, 2000, 'Text').optional(), published: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');
export const ticketReplySchema = z.object({ reply: text(2, 4000, 'Reply') });
