/** Public path of a stored profile photo, or null when the member has none. */
export const avatarUrl = (key) => (key ? `/api/uploads/avatars/${key}` : null);

/** The account shape the client expects. Never includes password or payment secrets. */
export function publicUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    contact: row.email ?? row.phone,
    email: row.email ?? null,
    phone: row.phone ?? null,
    emailVerified: Boolean(row.email_verified_at),
    phoneVerified: Boolean(row.phone_verified_at),
    role: row.role,
    status: row.status,
    onboarded: Boolean(row.onboarded_at),
    avatarUrl: avatarUrl(row.avatar_url),
    createdAt: row.created_at,
  };
}

export function publicPayment(row) {
  return {
    reference: row.reference,
    amount: row.amount,
    currency: row.currency.trim(),
    method: row.method,
    status: row.status,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
    // Manual (bank/telebirr) payments: what the member submitted, and why a rejected one was refused.
    ...(row.provider === 'manual'
      ? { manual: true, transactionId: row.provider_reference, payerName: row.payer_name, payerAccount: row.payer_account, reviewedAt: row.reviewed_at ?? null, failureReason: row.failure_reason ?? null }
      : {}),
  };
}

const REACTION_TYPES = ['like', 'love', 'laugh', 'wow', 'support'];

/** A feed post as seen by `viewerId`. */
export function publicPost(row, viewerId, mediaUrl) {
  const counts = Object.fromEntries(REACTION_TYPES.map((t) => [t, row.reaction_counts?.[t] ?? 0]));
  return {
    id: row.id,
    author: { id: row.author_id, fullName: row.author_full_name, username: row.author_username, avatarUrl: avatarUrl(row.author_avatar) },
    body: row.body,
    visibility: row.visibility,
    media: row.media.map((m) => ({ id: m.id, url: mediaUrl(m.key), width: m.width, height: m.height })),
    reactionCounts: counts,
    totalReactions: Object.values(counts).reduce((a, b) => a + b, 0),
    myReaction: row.my_reaction,
    commentCount: row.comment_count,
    saved: Boolean(row.saved),
    group: row.group_id ? { id: row.group_id, name: row.group_name } : null,
    isOwner: row.author_id === viewerId,
    createdAt: row.created_at,
    editedAt: row.edited_at,
  };
}

export function publicComment(row, viewerId, postAuthorId) {
  return {
    id: row.id,
    postId: row.post_id,
    author: { id: row.author_id, fullName: row.author_full_name, username: row.author_username, avatarUrl: avatarUrl(row.author_avatar) },
    body: row.body,
    createdAt: row.created_at,
    // Comment authors and the post's author may remove a comment.
    canDelete: row.author_id === viewerId || postAuthorId === viewerId,
  };
}
