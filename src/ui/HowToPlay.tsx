// How to play, for whichever way you're playing: keys where there's a keyboard, buttons on a phone (styles.css).
import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** What to press. */
function Press({ button, keys }: { button: ReactNode; keys: string }) {
  return (
    <>
      <b className="on-touch">{button}</b>
      <b className="on-keys">{keys}</b>
    </>
  );
}

interface Step {
  what: string;
  button: ReactNode;
  keys: string;
  how: string;
}

const RIDING: Step[] = [
  { what: 'Go faster or slower', button: <><Icon name="up" /> <Icon name="down" /></>, keys: '↑ ↓', how: 'One pace at a time, up to a gallop. Galloping tires your horse; cantering rests it.' },
  { what: 'Turn', button: <><Icon name="left" /> <Icon name="right" /></>, keys: '← →', how: 'Slow down for tight turns.' },
  { what: 'Jump', button: 'JUMP', keys: 'Space', how: 'Canter or gallop straight at the fence, between its flags, and jump just before it. Too slow and the horse stops and circles back.' },
  { what: 'Use your weapon', button: 'LASSO…', keys: 'R', how: 'Pick one before you ride: lasso, sword, magic book or lance. Point your horse at a rider and knock them off. It works on animals and people too. There are none in a steeplechase.' },
  { what: 'Get off and on', button: 'GET OFF', keys: 'F', how: 'Stop first. Online you can climb up behind a friend, or take the horse of anyone who is off theirs.' },
  { what: 'Race menu', button: <Icon name="close" />, keys: 'Esc', how: 'Restart or leave the race. Online the race keeps going while it is open.' },
];

const JOUSTING: Step[] = [
  { what: '1. Go fast', button: 'SPUR', keys: 'Space', how: 'Tap each time the ring shrinks onto the button. Hits at a slow speed score nothing.' },
  { what: '2. Aim', button: 'the left stick', keys: 'arrow keys', how: 'Move the red dot onto the knight in the picture at the top. Head 3 points, shield 2, body 1.' },
  { what: '3. Hold on', button: 'BRACE', keys: 'B', how: "Tap when it lights up, just before you meet, so you aren't knocked off. You can do it once a round." },
];

const TOGETHER: Step[] = [
  { what: 'Hit', button: 'SWORD…', keys: 'R', how: 'Tap for a quick hit. Hold, and let go as the ring closes, for a big one. The yellow mark shows who you will hit.' },
  { what: 'Dodge', button: 'JUMP', keys: 'Space', how: 'A red mark means it is about to strike. Turn away, jump, or hit it first for double. Get out of red circles: something is about to land there.' },
  { what: 'Ropes', button: 'GRAB ROPE', keys: 'F', how: 'Pull the wagon or hold a bull. You cannot fight meanwhile, so your friends must guard you.' },
  { what: 'Help', button: 'ride close', keys: 'ride close', how: 'Slow down beside a friend who is down to get them up. If one is pinned, hit what is on them. A red arrow points to them. If everyone is down, the stage starts again.' },
];

function Steps({ title, goal, steps }: { title: string; goal: string; steps: Step[] }) {
  return (
    <div className="panel how">
      <h2>{title}</h2>
      <p>{goal}</p>
      <dl>
        {steps.map((s) => (
          <div key={s.what}>
            <dt>
              {s.what} <Press button={s.button} keys={s.keys} />
            </dt>
            <dd>{s.how}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** `joust`: only the jousting. */
export function HowToPlay({ joust = false, onBack }: { joust?: boolean; onBack: () => void }) {
  return (
    <div className="overlay">
      <h1>How to play</h1>
      {!joust && <Steps title="Riding" goal="Jump every fence in order and be first through the finish posts. Running past a fence costs 10 seconds." steps={RIDING} />}
      {!joust && <Steps title="Ride Together" goal="Two missions for two or more. Hitting the same enemy together does more damage." steps={TOGETHER} />}
      <Steps title="Jousting" goal="Ride at the other knight and hit them with your lance. Most points after three rounds wins. Knock them off and you win at once." steps={JOUSTING} />
      <p>
        <small>
          Horses based on <a href="https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9" target="_blank" rel="noreferrer">“Horse” by henrysteve973</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, changed.
        </small>
      </p>
      <button className="big" onClick={onBack}>
        Got it
      </button>
    </div>
  );
}
