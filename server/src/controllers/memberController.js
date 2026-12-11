import { userModel } from '../models/userModel.js';
import { avatarUrl } from '../utils/serialize.js';

export const memberController = {
  async suggested(req, res) {
    const rows = await userModel.suggested(req.user.id);
    res.json({
      members: rows.map((r) => ({ id: r.id, fullName: r.full_name, username: r.username, avatarUrl: avatarUrl(r.avatar_url), interests: (r.interests ?? []).slice(0, 3) })),
    });
  },
};
