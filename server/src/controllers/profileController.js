import { completeOnboarding, deleteAvatar, setAvatar } from '../services/profileService.js';

export const profileController = {
  async onboarding(req, res) {
    res.json({ user: await completeOnboarding(req.user, req.valid.body) });
  },
  async uploadAvatar(req, res) {
    res.json(await setAvatar(req.user, req.file, req.ip));
  },
  async removeAvatar(req, res) {
    res.json(await deleteAvatar(req.user, req.ip));
  },
};
