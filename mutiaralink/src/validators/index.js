// Every request body and query string is checked here before it reaches a service.
const { z } = require('zod');
const { NOTICE_TYPES, CATEGORIES, STATUSES, STAFF_ROLES } = require('../utils/constants');

const text = (max, label) => z.string({ error: `Enter ${label}.` }).trim()
  .min(1, `Enter ${label}.`).max(max, `Keep ${label} under ${max} characters.`);
const optionalText = max => z.string().trim().max(max, `Keep this under ${max} characters.`).default('');
const blankToUndefined = schema => z.preprocess(v => (v === '' || v === null ? undefined : v), schema.optional());
const date = label => z.iso.date(`Choose ${label}.`);
const id = z.coerce.number().int().positive();
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
const password = z.string().min(10, 'Use at least 10 characters.').max(128, 'Use at most 128 characters.');

const register = z.strictObject({
  name: text(80, 'your name'),
  email,
  password,
  publicType: z.enum(['resident', 'commuter', 'business'], 'Choose one.')
});

const login = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.').max(128)
});

const noticeQuery = z.object({
  area: z.string().max(40).optional(),
  type: z.enum(['All', ...NOTICE_TYPES]).optional(),
  status: z.enum(['All', 'Active', 'Upcoming', 'Completed']).optional(),
  q: z.string().max(100).optional()
});

const notice = z.strictObject({
  title: text(140, 'a title'),
  type: z.enum(NOTICE_TYPES, 'Choose a type.'),
  priority: z.enum(['normal', 'urgent']).default('normal'),
  areaId: id,
  roads: text(200, 'the roads affected'),
  startDate: date('a start date'),
  endDate: date('an end date'),
  hours: text(80, 'the times'),
  summary: text(240, 'a short summary'),
  details: text(3000, 'what is changing'),
  action: text(1500, 'what people should do'),
  closure: z.strictObject({
    road: text(120, 'the closed road'),
    detourRoute: text(200, 'the detour'),
    accessInfo: optionalText(500),
    weekendsOnly: z.boolean().default(false)
  }).nullable().default(null)
}).refine(n => n.endDate >= n.startDate, { path: ['endDate'], message: 'The end date is before the start date.' });

const feedback = z.strictObject({
  category: z.enum(CATEGORIES, 'Choose what the problem is about.'),
  areaId: blankToUndefined(id),
  location: optionalText(200),
  occurredAt: blankToUndefined(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Choose a date and time.')),
  description: text(2000, 'a description'),
  name: optionalText(80),
  email: z.union([z.literal(''), email]).default('')
});

const feedbackUpdate = z.strictObject({
  status: z.enum(STATUSES).optional(),
  assignedTo: id.nullable().optional()
}).refine(v => v.status !== undefined || v.assignedTo !== undefined, { message: 'Nothing to change.' });

const response = z.strictObject({ message: text(2000, 'a reply') });

const newUser = z.strictObject({
  name: text(80, 'a name'),
  email,
  password,
  role: z.enum(STAFF_ROLES, 'Choose a role.'),
  staffId: optionalText(30)
});

const userUpdate = z.strictObject({ isActive: z.boolean() });

module.exports = { register, login, noticeQuery, notice, feedback, feedbackUpdate, response, newUser, userUpdate };
