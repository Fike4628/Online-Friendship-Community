import { request, upload } from './api';

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null)).toString();
  return s ? `?${s}` : '';
};

export const postService = {
  feed: (token, { cursor, limit = 10, signal } = {}) => request(`/posts/feed${qs({ cursor, limit })}`, { token, signal }),
  get: (token, id) => request(`/posts/${id}`, { token }),

  /** `images` is an array of File objects; sends multipart so they upload in one request. */
  create: (token, { body, visibility, images = [] }, onProgress) => {
    const fd = new FormData();
    fd.append('body', body);
    fd.append('visibility', visibility);
    images.forEach((file) => fd.append('images', file));
    return upload('/posts', fd, { token, onProgress });
  },

  update: (token, id, changes) => request(`/posts/${id}`, { method: 'PATCH', token, body: changes }),
  remove: (token, id) => request(`/posts/${id}`, { method: 'DELETE', token }),
  react: (token, id, type) =>
    type ? request(`/posts/${id}/reaction`, { method: 'PUT', token, body: { type } }) : request(`/posts/${id}/reaction`, { method: 'DELETE', token }),

  comments: (token, id, { cursor, limit = 10 } = {}) => request(`/posts/${id}/comments${qs({ cursor, limit })}`, { token }),
  addComment: (token, id, body) => request(`/posts/${id}/comments`, { method: 'POST', token, body: { body } }),
  removeComment: (token, commentId) => request(`/comments/${commentId}`, { method: 'DELETE', token }),
};

export const memberService = {
  suggested: (token) => request('/members/suggested', { token }),
};
