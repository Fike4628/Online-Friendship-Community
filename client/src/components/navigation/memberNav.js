import { Bell, Bookmark, CalendarDays, Compass, Home, MessageCircle, Settings, User, Users, UsersRound } from 'lucide-react';

// Member destinations (spec 4.1). `counter` names the badge from CountersContext.
export const memberNav = [
  { to: '/app', label: 'Home', Icon: Home, end: true },
  { to: '/app/explore', label: 'Explore', Icon: Compass },
  { to: '/app/friends', label: 'Friends', Icon: Users, counter: 'friendRequests' },
  { to: '/app/messages', label: 'Messages', Icon: MessageCircle, counter: 'messages' },
  { to: '/app/groups', label: 'Groups', Icon: UsersRound },
  { to: '/app/events', label: 'Events', Icon: CalendarDays },
  { to: '/app/saved', label: 'Saved posts', Icon: Bookmark },
  { to: '/app/profile', label: 'Profile', Icon: User },
  { to: '/app/settings', label: 'Settings', Icon: Settings },
];

export const notificationsNav = { to: '/app/notifications', label: 'Notifications', Icon: Bell };

// Mobile bottom bar: five main destinations (spec section 7).
export const bottomNav = ['/app', '/app/explore', '/app/friends', '/app/messages', '/app/profile'].map((to) => memberNav.find((n) => n.to === to));
