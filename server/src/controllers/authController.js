import * as auth from '../services/authService.js';
import * as verification from '../services/verificationService.js';
import { publicUser } from '../utils/serialize.js';

/** Handlers for one verification type ('phone' or 'email'). */
const verificationHandlers = (type) => ({
  async send(req, res) {
    await verification.sendCode(req.user, type, req.valid.body[type], { ip: req.ip });
    const status = await verification.verificationStatus(req.user);
    res.json({ sent: true, verification: status[type], settings: status.settings });
  },
  async resend(req, res) {
    await verification.resendCode(req.user, type, { ip: req.ip });
    const status = await verification.verificationStatus(req.user);
    res.json({ sent: true, verification: status[type], settings: status.settings });
  },
  async verify(req, res) {
    const user = await verification.verifyCode(req.user, type, req.valid.body.code, { ip: req.ip });
    const status = await verification.verificationStatus(user);
    res.json({ verified: true, user: publicUser(user), verification: status[type] });
  },
});

export const authController = {
  async usernameAvailable(req, res) {
    res.json({ available: await auth.isUsernameAvailable(req.valid.query.u) });
  },
  async register(req, res) {
    res.status(201).json(await auth.register(req.valid.body, req.ip));
  },
  async login(req, res) {
    res.json(await auth.login(req.valid.body));
  },
  me(req, res) {
    res.json({ user: publicUser(req.user) });
  },
  // Sign-up step: verify the contact the account was registered with.
  async verify(req, res) {
    res.json({ user: await verification.verifyRegistrationCode(req.user, req.valid.body.code, req.ip) });
  },
  async resend(req, res) {
    await verification.resendRegistrationCode(req.user, req.ip);
    res.json({ sent: true });
  },
  async verificationStatus(req, res) {
    res.json(await verification.verificationStatus(req.user));
  },
  phone: verificationHandlers('phone'),
  email: verificationHandlers('email'),
};
