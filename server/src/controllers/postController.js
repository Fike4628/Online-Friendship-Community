import * as posts from '../services/postService.js';

export const postController = {
  async feed(req, res) {
    res.json(await posts.getFeed(req.user, req.valid.query));
  },
  async create(req, res) {
    res.status(201).json({ post: await posts.createPost(req.user, req.valid.body, req.files ?? []) });
  },
  async show(req, res) {
    res.json({ post: await posts.getPost(req.user, req.valid.params.postId) });
  },
  async update(req, res) {
    res.json({ post: await posts.updatePost(req.user, req.valid.params.postId, req.valid.body) });
  },
  async remove(req, res) {
    await posts.deletePost(req.user, req.valid.params.postId);
    res.status(204).end();
  },
  async react(req, res) {
    res.json(await posts.react(req.user, req.valid.params.postId, req.valid.body.type));
  },
  async unreact(req, res) {
    res.json(await posts.react(req.user, req.valid.params.postId, null));
  },
  async comments(req, res) {
    res.json(await posts.listComments(req.user, req.valid.params.postId, req.valid.query));
  },
  async addComment(req, res) {
    res.status(201).json({ comment: await posts.addComment(req.user, req.valid.params.postId, req.valid.body.body) });
  },
  async removeComment(req, res) {
    await posts.deleteComment(req.user, req.valid.params.commentId);
    res.status(204).end();
  },
};
