import { useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { REACTIONS, reactionOf } from './constants';
import { cn } from '../../utils/cn';

/**
 * Tap: like, or remove your current reaction. Hover (desktop), long-press (touch)
 * or Tab into the picker to choose another reaction.
 */
export function ReactionButton({ myReaction, onReact, disabled }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pressTimer = useRef(null);
  const longPressed = useRef(false);
  const current = reactionOf(myReaction);

  const startPress = () => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      setPickerOpen(true);
    }, 450);
  };
  const endPress = () => clearTimeout(pressTimer.current);

  const choose = (type) => {
    setPickerOpen(false);
    onReact(type === myReaction ? null : type);
  };

  return (
    <div className="group relative flex-1" onMouseLeave={() => setPickerOpen(false)}>
      <div
        role="group"
        aria-label="Choose a reaction"
        className={cn(
          'absolute bottom-full left-0 z-20 mb-2 flex gap-1 rounded-full border border-border bg-white p-1.5 shadow-lg transition',
          'pointer-events-none translate-y-1 opacity-0 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100',
          '[@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100',
          pickerOpen && 'pointer-events-auto translate-y-0 opacity-100',
        )}
      >
        {REACTIONS.map((r) => (
          <button
            key={r.type}
            type="button"
            onClick={() => choose(r.type)}
            disabled={disabled}
            aria-label={`React with ${r.label}`}
            aria-pressed={myReaction === r.type}
            title={r.label}
            className={cn('rounded-full p-1.5 text-2xl leading-none transition-transform hover:scale-125 focus-visible:scale-125', myReaction === r.type && 'bg-primary-soft')}
          >
            <span aria-hidden="true">{r.emoji}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !longPressed.current && onReact(myReaction ? null : 'like')}
        onTouchStart={startPress}
        onTouchEnd={endPress}
        onTouchMove={endPress}
        onContextMenu={(e) => e.preventDefault()}
        aria-pressed={Boolean(myReaction)}
        className={cn(
          'flex w-full select-none items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors hover:bg-slate-100',
          current ? current.color : 'text-muted',
        )}
      >
        {current ? <span aria-hidden="true">{current.emoji}</span> : <ThumbsUp className="h-[18px] w-[18px]" aria-hidden="true" />}
        {current ? current.label : 'Like'}
      </button>
    </div>
  );
}
