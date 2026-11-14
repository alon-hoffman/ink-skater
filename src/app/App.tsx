import { useState } from 'react';
import { GameScreen } from '../components/GameScreen';
import { LevelSelect } from '../components/LevelSelect';
import { MainMenu } from '../components/MainMenu';
import { Splash } from '../components/Splash';
import { MyLevels } from '../components/MyLevels';
import { Tutorial } from '../components/Tutorial';
import { Editor } from '../editor/Editor';
import { BUILT_IN_LEVELS, getBuiltInLevel } from '../levels/builtInLevels';
import type { Level } from '../levels/levelTypes';
import { MENU } from './navigation';
import type { Route } from './navigation';
import { repositories } from './services';
import { useEffect } from 'react';

const APP_NAME = 'Ink Skater';

/** Browser tab / window title for the current screen, so tabs and history entries are distinguishable. */
function titleFor(route: Route): string {
  switch (route.name) {
    case 'splash':
    case 'menu':
      return APP_NAME;
    case 'levels':
      return `Levels · ${APP_NAME}`;
    case 'myLevels':
      return `My levels · ${APP_NAME}`;
    case 'tutorial':
      return `How to play · ${APP_NAME}`;
    case 'editor':
      return `Level editor · ${APP_NAME}`;
    case 'play':
      return `Playing · ${APP_NAME}`;
  }
}

export function App(): React.JSX.Element {
  const [route, setRoute] = useState<Route>({ name: 'splash' });

  useEffect(() => {
    document.title = titleFor(route);
  }, [route]);

  switch (route.name) {
    case 'splash':
      return <Splash go={setRoute} />;
    case 'menu':
      return <MainMenu go={setRoute} />;
    case 'levels':
      return <LevelSelect go={setRoute} worldId={route.worldId} />;
    case 'myLevels':
      return <MyLevels go={setRoute} />;
    case 'tutorial':
      return <Tutorial go={setRoute} />;
    case 'editor':
      return (
        <Editor
          key={`${route.levelId ?? 'new'}-${route.fresh ? 'fresh' : 'resume'}`}
          levelId={route.levelId}
          fresh={route.fresh}
          onExit={() => setRoute(MENU)}
        />
      );
    case 'play':
      return <PlayRoute route={route} go={setRoute} />;
  }
}

function PlayRoute(props: {
  route: Extract<Route, { name: 'play' }>;
  go: (route: Route) => void;
}): React.JSX.Element {
  const { route, go } = props;
  const builtIn = getBuiltInLevel(route.levelId);
  const [custom, setCustom] = useState<Level | null | 'loading'>(builtIn ? null : 'loading');

  useEffect(() => {
    if (builtIn) return;
    let alive = true;
    void repositories.levels.get(route.levelId).then((l) => {
      if (alive) setCustom(l);
    });
    return () => {
      alive = false;
    };
  }, [builtIn, route.levelId]);

  const level = builtIn ?? (custom === 'loading' ? null : custom);
  if (custom === 'loading' && !builtIn) {
    return (
      <main className="screen">
        <p className="muted">Loading…</p>
      </main>
    );
  }
  if (!level) {
    return (
      <main className="screen">
        <p>That level could not be found.</p>
        <button className="btn" onClick={() => go({ name: route.from })}>
          Back
        </button>
      </main>
    );
  }
  const index = BUILT_IN_LEVELS.findIndex((l) => l.id === level.id);
  const next = index >= 0 ? BUILT_IN_LEVELS[index + 1] : undefined;
  return (
    <GameScreen
      key={level.id}
      level={level}
      mode="play"
      onExit={() => go({ name: 'menu' })}
      onNext={next ? () => go({ name: 'play', levelId: next.id, from: route.from }) : undefined}
    />
  );
}
