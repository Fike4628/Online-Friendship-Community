import { withTransaction } from '../config/db.js';
import { commentModel, postModel } from '../models/postModel.js';
import { mediaUrl, removePostImages, storePostImages } from './mediaService.js';
import { AppError } from '../utils/AppError.js';
import { encodeCursor } from '../utils/cursor.js';
import { publicComment, publicPost } from '../utils/serialize.js';
import { notify } from './notificationService.js';
import { toOffset } from '../utils/pagination.js';

const notFound = () => new AppError(404, 'This post is no longer available.', { code: 'POST_NOT_FOUND' });
export const toPost = (row, viewer) => publicPost(row, viewer.id, mediaUrl);

/** Shape a keyset page (rows fetched with limit + 1). */
export function postPage(rows, limit, viewer) {
  const page = rows.slice(0, limit);
  return { posts: page.map((r) => toPost(r, viewer)), nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null };
}

export async function visibleOr404(viewer, postId) {
  const row = await postModel.findVisible(viewer.id, postId);
  if (!row) throw notFound();
  return row;
}

export async function getFeed(viewer, { cursor, limit }) {
  // Fetch one extra row to know whether another page exists.
  return postPage(await postModel.feed(viewer.id, { cursor, limit: limit + 1 }), limit, viewer);
}

export async function getPost(viewer, postId) {
  return toPost(await visibleOr404(viewer, postId), viewer);
}

export async function createPost(viewer, { body, visibility }, files = [], { groupId = null } = {}) {
  if (!body && files.length === 0) {
    throw new AppError(422, 'Write something or add a photo before posting.', { code: 'EMPTY_POST', errors: { body: 'Write something or add a photo.' } });
  }
  const media = await storePostImages(files);
  try {
    const postId = await withTransaction(async (tx) => {
      const id = await postModel.create({ authorId: viewer.id, body, visibility: groupId ? 'public' : visibility, groupId }, tx);
      await postModel.addMedia(id, media, tx);
      return id;
    });
    return getPost(viewer, postId);
  } catch (err) {
    await removePostImages(media.map((m) => m.storageKey)); // don't leave orphaned files
    throw err;
  }
}

async function ownPost(viewer, postId) {
  const row = await visibleOr404(viewer, postId);
  if (row.author_id !== viewer.id) throw new AppError(403, 'You can only change your own posts.', { code: 'NOT_POST_OWNER' });
  return row;
}

export async function updatePost(viewer, postId, changes) {
  const row = await ownPost(viewer, postId);
  const body = changes.body ?? row.body;
  if (!body && row.media.length === 0) {
    throw new AppError(422, 'A post needs text or a photo.', { code: 'EMPTY_POST', errors: { body: 'A post needs text or a photo.' } });
  }
  await postModel.update(postId, changes);
  return getPost(viewer, postId);
}

export async function deletePost(viewer, postId) {
  await ownPost(viewer, postId);
  // Soft delete: the post and its images are kept for moderation review.
  await postModel.softDelete(postId, viewer.id);
}

export async function react(viewer, postId, type) {
  const post = await visibleOr404(viewer, postId);
  if (type) {
    const isNew = await postModel.setReaction(postId, viewer.id, type);
    if (isNew) await notify({ userId: post.author_id, type: 'post_reaction', actorId: viewer.id, entityType: 'post', entityId: postId, data: { reaction: type } });
  } else {
    await postModel.removeReaction(postId, viewer.id);
  }
  const { reactionCounts, totalReactions, myReaction } = await getPost(viewer, postId);
  return { reactionCounts, totalReactions, myReaction };
}

export async function listComments(viewer, postId, { cursor, limit }) {
  const post = await visibleOr404(viewer, postId);
  const rows = await commentModel.listForPost(postId, { cursor, limit: limit + 1 });
  const page = rows.slice(0, limit);
  return {
    comments: page.map((c) => publicComment(c, viewer.id, post.author_id)),
    nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
  };
}

export async function addComment(viewer, postId, body) {
  const post = await visibleOr404(viewer, postId);
  const id = await commentModel.create({ postId, authorId: viewer.id, body });
  await notify({ userId: post.author_id, type: 'post_comment', actorId: viewer.id, entityType: 'post', entityId: postId, data: { excerpt: body.slice(0, 80) } });
  return publicComment(await commentModel.findById(id), viewer.id, post.author_id);
}

export async function deleteComment(viewer, commentId) {
  const comment = await commentModel.findById(commentId);
  if (!comment || !(await postModel.findVisible(viewer.id, comment.post_id))) {
    throw new AppError(404, 'This comment is no longer available.', { code: 'COMMENT_NOT_FOUND' });
  }
  if (comment.author_id !== viewer.id && comment.post_author_id !== viewer.id) {
    throw new AppError(403, 'You can only remove your own comments or comments on your posts.', { code: 'NOT_COMMENT_OWNER' });
  }
  await commentModel.softDelete(commentId, viewer.id);
}

export async function savePost(viewer, postId) {
  await visibleOr404(viewer, postId);
  await postModel.save(viewer.id, postId);
}

export async function unsavePost(viewer, postId) {
  await postModel.unsave(viewer.id, postId);
}

export async function savedPosts(viewer, paging) {
  const { offset, limit } = toOffset(paging);
  const rows = await postModel.saved(viewer.id, { offset, limit: limit + 1 });
  return { posts: rows.slice(0, limit).map((r) => toPost(r, viewer)), page: paging.page, hasMore: rows.length > limit };
}
