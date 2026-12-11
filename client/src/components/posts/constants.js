import { Globe, Lock, Users } from 'lucide-react';

export const REACTIONS = [
  { type: 'like', emoji: '👍', label: 'Like', color: 'text-primary' },
  { type: 'love', emoji: '❤️', label: 'Love', color: 'text-rose-500' },
  { type: 'laugh', emoji: '😂', label: 'Haha', color: 'text-amber-500' },
  { type: 'wow', emoji: '😮', label: 'Wow', color: 'text-amber-500' },
  { type: 'support', emoji: '🤝', label: 'Support', color: 'text-success' },
];
export const reactionOf = (type) => REACTIONS.find((r) => r.type === type);

// Until friendships exist (priority 4), "Friends" posts are visible only to their author.
export const AUDIENCES = [
  { value: 'public', label: 'Public', detail: 'All community members', Icon: Globe },
  { value: 'friends', label: 'Friends', detail: 'Your friends (only you until friend connections launch)', Icon: Users },
  { value: 'private', label: 'Only me', detail: 'Visible only to you', Icon: Lock },
];
export const audienceOf = (v) => AUDIENCES.find((a) => a.value === v) ?? AUDIENCES[0];

export const MAX_POST_LENGTH = 5000;
export const MAX_COMMENT_LENGTH = 1000;
export const MAX_IMAGES = 4;
export const MAX_IMAGE_MB = 5;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
