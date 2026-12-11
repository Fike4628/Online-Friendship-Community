import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import { FlowLayout } from '../layouts/FlowLayout';
import { MemberLayout } from '../layouts/MemberLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { GuestOnly, RequireAccount, is } from './guards';
import { FullPageSpinner } from '../components/common/Spinner';

const page = (load) => {
  const Component = lazy(load);
  return (props) => (
    <Suspense fallback={<FullPageSpinner />}>
      <Component {...props} />
    </Suspense>
  );
};

const Landing = page(() => import('../pages/Home/LandingPage'));
const About = page(() => import('../pages/Home/AboutPage'));
const Community = page(() => import('../pages/Home/CommunityPage'));
const Membership = page(() => import('../pages/Home/MembershipPage'));
const Info = page(() => import('../pages/Home/InfoPage'));
const Legal = page(() => import('../pages/Home/LegalPage'));
const Rules = page(() => import('../pages/Home/RulesPage'));
const NotFound = page(() => import('../pages/Home/NotFoundPage'));
const Register = page(() => import('../pages/Authentication/RegisterPage'));
const Login = page(() => import('../pages/Authentication/LoginPage'));
const Verify = page(() => import('../pages/Authentication/VerifyPage'));
const Payment = page(() => import('../pages/Authentication/PaymentPage'));
const PaymentStatus = page(() => import('../pages/Authentication/PaymentStatusPage'));
const Onboarding = page(() => import('../pages/Authentication/OnboardingPage'));
const Feed = page(() => import('../pages/Dashboard/FeedPage'));
const PostView = page(() => import('../pages/Posts/PostPage'));
const Verification = page(() => import('../pages/Settings/VerificationPage'));
const AppNotFound = page(() => import('../pages/Dashboard/AppNotFoundPage'));
const Explore = page(() => import('../pages/Explore/ExplorePage'));
const Search = page(() => import('../pages/Explore/SearchPage'));
const Friends = page(() => import('../pages/Friends/FriendsPage'));
const Profile = page(() => import('../pages/Profile/ProfilePage'));
const Messages = page(() => import('../pages/Messages/MessagesPage'));
const Notifications = page(() => import('../pages/Notifications/NotificationsPage'));
const Groups = page(() => import('../pages/Groups/GroupsPage'));
const GroupDetail = page(() => import('../pages/Groups/GroupDetailPage'));
const Events = page(() => import('../pages/Events/EventsPage'));
const EventDetail = page(() => import('../pages/Events/EventDetailPage'));
const Saved = page(() => import('../pages/Saved/SavedPage'));
const Settings = page(() => import('../pages/Settings/SettingsPage'));
const Help = page(() => import('../pages/Help/HelpPage'));
const AdminOverview = page(() => import('../pages/Admin/AdminOverviewPage'));
const AdminUsers = page(() => import('../pages/Admin/AdminUsersPage'));
const AdminUser = page(() => import('../pages/Admin/AdminUserPage'));
const AdminReports = page(() => import('../pages/Admin/AdminReportsPage'));
const AdminPosts = page(() => import('../pages/Admin/AdminContentPages').then((m) => ({ default: m.AdminPostsPage })));
const AdminGroups = page(() => import('../pages/Admin/AdminContentPages').then((m) => ({ default: m.AdminGroupsPage })));
const AdminEvents = page(() => import('../pages/Admin/AdminContentPages').then((m) => ({ default: m.AdminEventsPage })));
const AdminTickets = page(() => import('../pages/Admin/AdminTicketsPage'));
const AdminPayments = page(() => import('../pages/Admin/AdminRecordsPages').then((m) => ({ default: m.AdminPaymentsPage })));
const AdminAudit = page(() => import('../pages/Admin/AdminRecordsPages').then((m) => ({ default: m.AdminAuditPage })));
const AdminRules = page(() => import('../pages/Admin/AdminRulesPage'));
const AdminAnnouncements = page(() => import('../pages/Admin/AdminAnnouncementsPage'));

// Legal pages; their text is in content/legal.js.
const legalPaths = ['terms', 'privacy', 'refund-policy'];

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <Landing /> },
      { path: 'about', element: <About /> },
      { path: 'community', element: <Community /> },
      { path: 'membership', element: <Membership /> },
      { path: 'rules', element: <Rules /> },
      { path: 'guidelines', element: <Rules /> },
      ...legalPaths.map((path) => ({ path, element: <Legal doc={path} /> })),
      { path: 'help', element: <Help /> },
      { path: 'contact', element: <Help contactFirst /> },
    ],
  },
  {
    element: <GuestOnly />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: 'register', element: <Register /> },
          { path: 'login', element: <Login /> },
        ],
      },
    ],
  },
  { path: 'forgot-password', element: <PublicLayout />, children: [{ index: true, element: <Info title="Reset your password" /> }] },
  {
    element: <FlowLayout />,
    children: [
      { element: <RequireAccount allow={is.unverified} />, children: [{ path: 'verify', element: <Verify /> }] },
      { element: <RequireAccount allow={is.payable} />, children: [{ path: 'membership/payment', element: <Payment /> }] },
      { element: <RequireAccount allow={is.checkingPayment} />, children: [{ path: 'membership/status', element: <PaymentStatus /> }] },
      { element: <RequireAccount allow={is.onboarding} />, children: [{ path: 'onboarding', element: <Onboarding /> }] },
    ],
  },
  {
    element: <RequireAccount allow={is.member} />,
    children: [
      {
        path: 'app',
        element: <MemberLayout />,
        children: [
          { index: true, element: <Feed /> },
          { path: 'posts/:postId', element: <PostView /> },
          { path: 'verification', element: <Verification /> },
          { path: 'explore', element: <Explore /> },
          { path: 'search', element: <Search /> },
          { path: 'friends', element: <Friends /> },
          { path: 'profile', element: <Profile /> },
          { path: 'members/:username', element: <Profile /> },
          { path: 'messages', element: <Messages /> },
          { path: 'messages/:conversationId', element: <Messages /> },
          { path: 'notifications', element: <Notifications /> },
          { path: 'groups', element: <Groups /> },
          { path: 'groups/:groupId', element: <GroupDetail /> },
          { path: 'events', element: <Events /> },
          { path: 'events/:eventId', element: <EventDetail /> },
          { path: 'saved', element: <Saved /> },
          { path: 'settings', element: <Settings /> },
          { path: 'help', element: <Help member /> },
          { path: '*', element: <AppNotFound /> },
        ],
      },
    ],
  },
  // Administration: moderators and admins. Admin-only pages are also refused by the API for moderators.
  {
    element: <RequireAccount allow={is.staff} />,
    children: [
      {
        path: 'admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminOverview /> },
          { path: 'users', element: <AdminUsers /> },
          { path: 'users/:userId', element: <AdminUser /> },
          { path: 'reports', element: <AdminReports /> },
          { path: 'posts', element: <AdminPosts /> },
          { path: 'groups', element: <AdminGroups /> },
          { path: 'events', element: <AdminEvents /> },
          { path: 'tickets', element: <AdminTickets /> },
          {
            element: <RequireAccount allow={is.admin} />,
            children: [
              { path: 'payments', element: <AdminPayments /> },
              { path: 'audit', element: <AdminAudit /> },
              { path: 'rules', element: <AdminRules /> },
              { path: 'announcements', element: <AdminAnnouncements /> },
            ],
          },
          { path: '*', element: <Navigate to="/admin" replace /> },
        ],
      },
      { path: 'moderation', element: <Navigate to="/admin" replace /> },
    ],
  },
  { path: '*', element: <NotFound /> },
]);
