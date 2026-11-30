import './styles.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';

import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context } from '@devvit/web/client';
import type { StateResponse } from '../shared/api.ts';
import { prettyDate, weekdayName } from '../shared/engine/date.ts';
import { devAddCoins, getApi, jumpToDay, dayOffset, STANDALONE, type Api } from './lib/api.ts';
import { onSoundChange, setSound, sfx, soundOn, unlock } from './lib/sound.ts';
import { load as loadStored, save } from './lib/storage.ts';
import { ArmoryTab } from './ui/ArmoryTab.tsx';
import { FightTab } from './ui/FightTab.tsx';
import { money } from './ui/format.ts';
import { LabTab } from './ui/LabTab.tsx';
import { LedgerTab } from './ui/LedgerTab.tsx';

type Tab = 'fight' | 'armory' | 'lab' | 'ledger';
const TABS: { id: Tab; label: string }[] = [
  { id: 'fight', label: 'Fight' },
  { id: 'armory', label: 'Armory' },
  { id: 'lab', label: 'Lab' },
  { id: 'ledger', label: 'Ledger' }
];

function postDate(): string | undefined {
  const d = context?.postData?.date;
  if (typeof d === 'string') return d;
  return new URLSearchParams(window.location.search).get('date') ?? undefined;
}

function Dev({ reload }: { reload: () => void }) {
  return (
    <div className="dev">
      Standalone test tools. Day offset: +{dayOffset()}.
      <div className="lab-row">
        <button type="button" className="btn small ghost" onClick={() => jumpToDay(dayOffset() + 1)}>
          Next day
        </button>
        <button type="button" className="btn small ghost" onClick={() => jumpToDay(0)}>
          Back to today
        </button>
        <button type="button" className="btn small ghost" onClick={() => void devAddCoins(1000).then(reload)}>
          +1,000 coins
        </button>
        <button
          type="button"
          className="btn small ghost"
          onClick={() => {
            try {
              localStorage.clear();
            } catch {
              // nothing to clear
            }
            window.location.reload();
          }}
        >
          Wipe save
        </button>
      </div>
    </div>
  );
}

function App() {
  const [api, setApi] = useState<Api | null>(null);
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('fight');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sound, setSoundState] = useState(soundOn());
  const [day, setDay] = useState(0);
  const [helpOpen, setHelpOpen] = useState(() => !loadStored<boolean>('bb-help-dismissed', false));

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout((toast as unknown as { t?: number }).t);
    (toast as unknown as { t?: number }).t = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const load = useCallback(async () => {
    try {
      const a = await getApi();
      setApi(a);
      setState(await a.state(postDate()));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t load the fight.');
    }
  }, []);

  useEffect(() => {
    void load();
    const onDay = () => {
      setDay((d) => d + 1);
      void load();
    };
    const onToast = (e: Event) => toast((e as CustomEvent<string>).detail);
    window.addEventListener('bb-day', onDay);
    window.addEventListener('bb-toast', onToast);
    const off = onSoundChange(setSoundState);
    return () => {
      window.removeEventListener('bb-day', onDay);
      window.removeEventListener('bb-toast', onToast);
      off();
    };
  }, [load, toast]);

  const collect = async (): Promise<void> => {
    if (!api || !state?.me) return;
    unlock();
    try {
      const reward = state.me.nextClaim;
      setState(await api.claim());
      sfx.coin();
      toast(`+${reward} coins.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Couldn’t collect.');
    }
  };

  if (!state || !api) {
    return (
      <main className="page">
        <div className="loading">
          <p>{error ? error : 'Setting up the arena…'}</p>
          {error && <button type="button" className="btn small" onClick={() => void load()}>Retry</button>}
        </div>
      </main>
    );
  }

  const me = state.me;
  return (
    <main className="page" key={day}>
      <header className="mast">
        <div>
          <h1 className="wordmark">
            Ball<i />
            <i />
            Battles
          </h1>
          <p className="issue">
            No. {state.number} · {weekdayName(state.date)} {prettyDate(state.date)}
          </p>
        </div>
        <div className="purse">
          {me && (
            <div className="claim-stack">
              {!me.claimedToday && <button type="button" className="collect" onClick={() => void collect()}>Collect {me.nextClaim}</button>}
              <span>{me.claimedToday
                ? `${me.streak}-day streak`
                : me.nextClaim > 100
                  ? `${Math.min(30, me.streak + 1)}-day streak available`
                  : 'Start a streak'}</span>
            </div>
          )}
          <button type="button" className="linkish help-toggle" onClick={() => setHelpOpen(true)} aria-expanded={helpOpen}>Help</button>
          {me && (
            <span className="coins num" title="Your coins">
              <span className="coin" aria-hidden="true" />
              {money(me.coins)}
            </span>
          )}
        </div>
      </header>

      {helpOpen && (
        <section className="help-panel" aria-label="How to play">
          <div className="help-heading">
            <h2>How Ball Battles works</h2>
            <button type="button" className="linkish" onClick={() => { setHelpOpen(false); save('bb-help-dismissed', true); }}>Got it</button>
          </div>
          <ol>
            <li><b>Watch today’s shared fight.</b> Everyone in the community gets the same seeded matchup.</li>
            <li><b>Back tomorrow’s fight.</b> Watching today unlocks the betting book. Your odds lock when you place a ticket.</li>
            <li><b>Build the Armory.</b> Chip coins into a weapon’s shared upgrade pools. The whole community benefits.</li>
            <li><b>Check back daily.</b> Collect coins, follow your tickets, and see which weapons are improving.</li>
          </ol>
          <p>Your main weapon only changes your Lab practice fighter. Daily matchups are selected for the whole community.</p>
        </section>
      )}

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="tab" onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <div hidden={tab !== 'fight'}>
        <FightTab key={`${state.date}:${state.today}`} api={api} state={state} setState={setState} toast={toast} />
      </div>
      {tab === 'armory' && <ArmoryTab api={api} state={state} setState={setState} toast={toast} />}
      {tab === 'lab' && <LabTab state={state} />}
      {tab === 'ledger' && <LedgerTab api={api} state={state} />}

      <p className="note" style={{ marginTop: 22, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <span>New fight every day at 00:00 UTC.</span>
        <button type="button" className="linkish" onClick={() => setSound(!sound)}>
          Sound {sound ? 'on' : 'off'}
        </button>
      </p>
      {STANDALONE && <Dev reload={() => void load()} />}
      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
