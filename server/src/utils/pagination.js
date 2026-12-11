import { z } from 'zod';

/** ?page=1&pageSize=20 for lists that show page numbers (admin tables, saved posts). */
export const offsetPageQuery = (maxSize = 50, defaultSize = 20) => ({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(maxSize).default(defaultSize),
});

export const toOffset = ({ page, pageSize }) => ({ offset: (page - 1) * pageSize, limit: pageSize });

export const pageResult = (items, total, { page, pageSize }) => ({
  items,
  page,
  pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

/** A "contains" ILIKE pattern with %, _ and \ escaped (use with ESCAPE '\'). */
export const likePattern = (text) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
