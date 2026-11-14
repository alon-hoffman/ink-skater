import { useEffect, useState } from 'react';
import { audio } from '../app/services';
import { arrowNavigate } from '../app/hooks';
import type { Route } from '../app/navigation';
import { MenuSkater } from './MenuSkater';
import { hasSeenTutorial } from './Tutorial';

export function MainMenu({ go }: { go: (route: Route) => void }): React.JSX.Element {
  const [muted, setMuted] = useState(audio.isMuted);
  const [autoTutorial] = useState(() => !hasSeenTutorial());
  const enter = (route: Route): void => {
    audio.unlock();
    audio.click();
    go(route);
  };
  // First launch only: open the tutorial once. It records the flag when it closes.
  useEffect(() => {
    if (autoTutorial) go({ name: 'tutorial' });
  }, [autoTutorial, go]);
  const canFullscreen =
    document.fullscreenEnabled && !window.matchMedia('(display-mode: fullscreen)').matches;
  return (
    <main className="screen menu-screen">
      <div className="title-block">
        <h1 className="logo">
          <span>Ink</span> <span>Skater</span>
        </h1>
        <MenuSkater />
        <p className="tagline">Reach the flag. Don't hit your head.</p>
        <p className="muted small keys-hint">
          Keyboard: Space jump · ←/→ tilt · Tab and Enter to navigate menus
        </p>
      </div>
      <nav className="menu-buttons" aria-label="Main menu" onKeyDown={(e) => arrowNavigate(e)}>
        <button className="btn big primary" onClick={() => enter({ name: 'levels' })} autoFocus>
          Play
        </button>
        <button className="btn big" onClick={() => enter({ name: 'tutorial' })}>
          How to play
        </button>
        <button
          className="btn big"
          onClick={() => enter({ name: 'editor', levelId: null, fresh: false })}
        >
          Level Editor
        </button>
        <button className="btn big" onClick={() => enter({ name: 'myLevels' })}>
          My Levels
        </button>
      </nav>
      {canFullscreen && (
        <button
          className="btn small corner-left"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen({ navigationUI: 'hide' });
          }}
        >
          ⛶ Fullscreen
        </button>
      )}
      <button
        className="btn small corner"
        onClick={() => {
          audio.unlock();
          audio.setMuted(!audio.isMuted);
          setMuted(audio.isMuted);
        }}
      >
        {muted ? '🔇 Sound off' : '🔊 Sound on'}
      </button>
    </main>
  );
}
