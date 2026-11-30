import React, { useEffect, useState } from 'react';

/**
 * A polite live region for one sentence. The sentence is put in after the first render so that
 * screen readers announce it when the view opens, and it is only replaced when the sentence
 * itself changes. It is never tied to typing, so it cannot announce every keystroke.
 */
export function Announcer({ message }: { message: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    setText(message);
  }, [message]);
  return (
    <div className="visually-hidden" aria-live="polite" aria-atomic="true" data-screen-only data-testid="announcer">
      {text}
    </div>
  );
}
