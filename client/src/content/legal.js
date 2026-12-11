// Text of the legal pages. It describes what the site actually does (see server/ and docs/);
// keep it in step when features change, and update LAST_UPDATED.
export const LAST_UPDATED = '11 December 2026';

export const legalPages = {
  terms: {
    title: 'Terms of Service',
    intro:
      'These terms are the agreement between you and Online Friendship Community ("we", "us") for using this website and app. By creating an account you accept them. Please read them together with the Privacy Policy, the Refund Policy and the Community Rules.',
    sections: [
      {
        heading: 'Who can join',
        body: [
          'You must be at least 18 years old.',
          'Use your real name and a contact (email address or phone number) that belongs to you. You verify it with a one-time code.',
          'One person, one account. Accounts cannot be sold, shared or transferred.',
        ],
      },
      {
        heading: 'Membership and payment',
        body: [
          'Membership costs a one-time fee of 100 ETB. There are no subscriptions, renewals or hidden charges.',
          'You pay by transfer to the Commercial Bank of Ethiopia (CBE) account or telebirr number shown on the payment page, then submit the transaction ID. Pay only to the account shown there, in the name displayed on that page.',
          'Your membership starts when an administrator has found your transfer and approved it. Until then you cannot enter the community. If a transfer cannot be matched we tell you why, and you can submit the details again.',
          'Submitting a transaction ID that is not yours, or that was already used, is fraud. We will reject it and may close the account.',
          'Refunds are covered by the Refund Policy.',
        ],
      },
      {
        heading: 'Your account',
        body: [
          'Keep your password secret. We will never ask for your password, PIN or verification code by phone, SMS, Telegram or email.',
          'You are responsible for what happens under your account. Tell us at once if you think someone else has used it.',
        ],
      },
      {
        heading: 'What you post',
        body: [
          'You keep ownership of the posts, comments, photos and messages you share. You give us permission to store and show them to the people you choose (for example "Public", "Friends" or a group), only to run the community.',
          'Only share content you have the right to share. Your profile photo and name are visible to all members.',
          'Follow the Community Rules: no harassment, hate, threats, sexual content, scams, spam or sharing other people\'s private information.',
        ],
      },
      {
        heading: 'Moderation and suspension',
        body: [
          'Members can report posts, comments, messages and profiles. Moderators review reports and can remove content (including a profile photo), send warnings, or suspend an account. You are told the reason.',
          'Administrators may suspend accounts that break these terms or the Community Rules. A suspended account cannot sign in until the suspension is lifted.',
          'Important actions by staff are recorded in an audit log.',
        ],
      },
      {
        heading: 'Our service',
        body: [
          'We work to keep the site available and secure, but we cannot promise it will always be available or free of errors. We may change or improve features.',
          'We are not responsible for what members say or do, or for meetings between members outside the site. Take care when meeting someone in person: meet in a public place and tell a friend.',
          'Nothing in these terms limits rights you have under Ethiopian law that cannot be limited.',
        ],
      },
      {
        heading: 'Changes and contact',
        body: [
          'If we change these terms we will update the date at the top and, for important changes, tell members in the community before the change applies.',
          'These terms are governed by the laws of the Federal Democratic Republic of Ethiopia.',
          'Questions? Contact us through Help & support.',
        ],
      },
    ],
  },

  privacy: {
    title: 'Privacy Policy',
    intro:
      'This policy explains what information Online Friendship Community collects, why, who can see it and what you can do about it. We collect only what we need to run the community.',
    sections: [
      {
        heading: 'What we collect',
        body: [
          'Account: full name, username, email address or phone number, and your password (stored only as a secure one-way hash; we cannot read it).',
          'Verification: one-time codes sent to your email or phone. Codes are stored only as a hash and expire quickly.',
          'Profile: what you choose to add, such as photo, bio, location, occupation and interests.',
          'Activity: posts, comments, reactions, photos you upload, messages, friend connections, groups, events and saved posts.',
          'Payments: amount, method (CBE or telebirr), the transaction ID, the sender name and, if you give it, the sender account or phone number, plus the approval or rejection. We never ask for or store your bank PIN, password or card details.',
          'Safety and support: reports you make or that are made about you, support requests, and a security log of important actions (with date and IP address).',
        ],
      },
      {
        heading: 'How we use it',
        body: [
          'To create and secure your account, verify your contact and check your payment.',
          'To show your profile and posts to the people you choose, deliver messages and send notifications.',
          'To keep the community safe: review reports, prevent fraud and abuse, and investigate problems.',
          'We do not sell your information and we do not show advertising based on it.',
        ],
      },
      {
        heading: 'Who can see what',
        body: [
          'Your name, username and profile photo are visible to all members.',
          'Other profile details follow your privacy setting: everyone in the community, friends only, or only you.',
          'Posts are visible to the audience you pick for each one; group posts to that group.',
          'Private messages are seen only by you and the friend you are talking to. Moderators see a message only if it is reported to them.',
          'Administrators can see account and payment records to approve payments and handle support and safety.',
        ],
      },
      {
        heading: 'Photos',
        body: [
          'Uploaded photos are re-encoded on our server. This removes hidden information such as the GPS location where the photo was taken.',
        ],
      },
      {
        heading: 'Service providers',
        body: [
          'Verification codes are delivered through an email or SMS provider, which receives your email address or phone number and the message. Our servers and database are run by a hosting provider. They may use this information only to provide their service to us.',
        ],
      },
      {
        heading: 'Security',
        body: [
          'Passwords and codes are hashed, sign-in is protected against repeated guessing, and staff access is limited by role. Private account and payment data is not stored in shared or offline caches on your device.',
        ],
      },
      {
        heading: 'How long we keep it',
        body: [
          'We keep your information while your account exists. Payment records and the security log are kept for as long as needed for accounting, fraud prevention and legal obligations, even after an account is closed.',
        ],
      },
      {
        heading: 'Your choices and rights',
        body: [
          'You can view and change your profile, photo and privacy settings at any time, and delete your posts and photo.',
          'To get a copy of your information, correct it, or close your account and delete your data, contact us through Help & support. We will confirm the request comes from you before acting on it.',
        ],
      },
      {
        heading: 'Changes and contact',
        body: [
          'If we change this policy we will update the date at the top and tell members about important changes.',
          'Questions about privacy? Contact us through Help & support.',
        ],
      },
    ],
  },

  'refund-policy': {
    title: 'Refund Policy',
    intro:
      'Membership is a one-time payment of 100 ETB for lifetime access. This policy explains when that payment can be refunded.',
    sections: [
      {
        heading: 'When you will get a refund',
        body: [
          'You paid twice, or paid more than 100 ETB by mistake: we refund the extra amount.',
          'Your transfer arrived in our account but we could not approve your membership (for example, we cannot accept your account): we refund the full amount.',
          'You change your mind within 14 days of payment and have not yet used the community (no posts, comments, messages or friend requests): we refund the full amount.',
        ],
      },
      {
        heading: 'When a refund is not given',
        body: [
          'After 14 days, or once you have used the community.',
          'If your account was suspended or closed for breaking the Terms of Service or the Community Rules.',
          'If the money was sent to an account other than the one shown on our payment page. Always check the account name before confirming a transfer.',
        ],
      },
      {
        heading: 'A transfer that was not approved',
        body: [
          'A rejection usually means we could not find the transfer from the details you gave (for example a mistyped transaction ID). You can correct the details and submit again from the payment page. If you are sure the money left your account, contact us with your receipt before paying again.',
        ],
      },
      {
        heading: 'How to ask for a refund',
        body: [
          'Contact us through Help & support, choose "Membership payment", and include your username, the transaction ID and a copy of your receipt.',
          'We reply within 5 working days. Approved refunds are sent back to the same CBE account or telebirr number the payment came from, within 10 working days. When a refund is made, the membership ends.',
          'Transfer fees charged by your bank or telebirr are not refundable.',
        ],
      },
    ],
  },
};
