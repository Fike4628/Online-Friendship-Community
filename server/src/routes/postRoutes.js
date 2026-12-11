import { Router } from 'express';
import { postController } from '../controllers/postController.js';
import { requireAuth, requireStatus } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { postImages } from '../middleware/upload.js';
import { commentLimiter, postLimiter } from '../middleware/rateLimit.js';
import { commentIdParams, commentSchema, createPostSchema, pageQuery, postIdParams, reactionSchema, updatePostSchema } from '../validators/schemas.js';

// The feed is for active (paid and verified) members only.
const member = [requireAuth, requireStatus('active')];

export const postRoutes = Router();
postRoutes.use(member);

postRoutes.get('/feed', validate(pageQuery, 'query'), postController.feed);
postRoutes.post('/', postLimiter, postImages, validate(createPostSchema), postController.create);
postRoutes.get('/:postId', validate(postIdParams, 'params'), postController.show);
postRoutes.patch('/:postId', validate(postIdParams, 'params'), validate(updatePostSchema), postController.update);
postRoutes.delete('/:postId', validate(postIdParams, 'params'), postController.remove);
postRoutes.put('/:postId/reaction', validate(postIdParams, 'params'), validate(reactionSchema), postController.react);
postRoutes.delete('/:postId/reaction', validate(postIdParams, 'params'), postController.unreact);
postRoutes.get('/:postId/comments', validate(postIdParams, 'params'), validate(pageQuery, 'query'), postController.comments);
postRoutes.post('/:postId/comments', commentLimiter, validate(postIdParams, 'params'), validate(commentSchema), postController.addComment);

export const commentRoutes = Router();
commentRoutes.use(member);
commentRoutes.delete('/:commentId', validate(commentIdParams, 'params'), postController.removeComment);
