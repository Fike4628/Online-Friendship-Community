import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Clock, MessageCircle, UserMinus, UserPlus, X } from 'lucide-react';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCounters } from '../../context/CountersContext';
import { community } from '../../services/communityService';

/**
 * The friendship action for a member, based on `member.friendship`:
 * none → Add friend · request_sent → Cancel · request_received → Accept / Decline · friends → Message / Unfriend.
 * `onChange(state)` receives the new state.
 */
export function FriendButton({ member, onChange, size = 'sm', showMessage = true }) {
  const { token } = useAuth();
  const toast = useToast();
  const { refresh } = useCounters();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(false);

  async function run(kind, fn, done) {
    setBusy(kind);
    try {
      const res = await fn();
      onChange?.(res?.friendship ?? 'none');
      if (done) toast.success(done);
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
      setConfirm(false);
    }
  }

  async function message() {
    setBusy('message');
    try {
      const { conversation } = await community.openConversation(token, member.id);
      navigate(`/app/messages/${conversation.id}`);
    } catch (err) {
      toast.error(err.message);
      setBusy('');
    }
  }

  switch (member.friendship) {
    case 'self':
      return null;
    case 'request_sent':
      return (
        <Button size={size} variant="outline" loading={busy === 'cancel'} onClick={() => run('cancel', () => community.cancelRequest(token, member.id), 'Request cancelled.')}>
          <Clock className="h-4 w-4" aria-hidden="true" /> Cancel request
        </Button>
      );
    case 'request_received':
      return (
        <div className="flex flex-wrap gap-2">
          <Button size={size} loading={busy === 'accept'} disabled={Boolean(busy)} onClick={() => run('accept', () => community.acceptRequest(token, member.id), `You and ${member.fullName} are now friends.`)}>
            <Check className="h-4 w-4" aria-hidden="true" /> Accept
          </Button>
          <Button size={size} variant="outline" loading={busy === 'decline'} disabled={Boolean(busy)} onClick={() => run('decline', () => community.declineRequest(token, member.id))}>
            <X className="h-4 w-4" aria-hidden="true" /> Decline
          </Button>
        </div>
      );
    case 'friends':
      return (
        <div className="flex flex-wrap gap-2">
          {showMessage && (
            <Button size={size} loading={busy === 'message'} onClick={message}>
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Message
            </Button>
          )}
          <Button size={size} variant="outline" onClick={() => setConfirm(true)} aria-label={`Unfriend ${member.fullName}`}>
            <UserMinus className="h-4 w-4" aria-hidden="true" /> Unfriend
          </Button>
          <ConfirmDialog
            open={confirm}
            title={`Unfriend ${member.fullName}?`}
            message="You'll stop seeing each other's friends-only posts and can no longer message each other. Your old messages stay."
            confirmLabel="Unfriend"
            loading={busy === 'remove'}
            onCancel={() => setConfirm(false)}
            onConfirm={() => run('remove', () => community.unfriend(token, member.id), 'Friend removed.')}
          />
        </div>
      );
    default:
      return (
        <Button size={size} variant="accent" loading={busy === 'add'} onClick={() => run('add', () => community.sendRequest(token, member.id), 'Friend request sent.')}>
          <UserPlus className="h-4 w-4" aria-hidden="true" /> Add friend
        </Button>
      );
  }
}
