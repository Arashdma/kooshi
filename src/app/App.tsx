import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../components/Button';
import { Checkbox } from '../components/Checkbox';
import { Dialog } from '../components/Dialog';
import { demoState } from '../domain/demo';
import { identify, rememberAnswers } from '../domain/identify';
import { nextMonth } from '../domain/recurring';
import { reportMonths } from '../domain/report';
import { emptyState } from '../domain/state';
import { formatNumber } from '../domain/text';
import type { AppState, CategoryId, Entry, Month } from '../domain/types';
import { AheadPage } from '../features/ahead/AheadPage';
import { IncomePage } from '../features/income/IncomePage';
import { IdentifyPage } from '../features/identify/IdentifyPage';
import { Onboarding } from '../features/onboarding/Onboarding';
import { ReportPage } from '../features/report/ReportPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TransactionsPage } from '../features/transactions/TransactionsPage';
import { exportBackup, FILE_TYPES, isWindowsApp, reportToMenu } from '../platform/storage';
import { BackupReminder, dayFromNow, isBackupDue } from './BackupReminder';
import { FileDrop } from './FileDrop';
import { importFiles, isBackup, type Notice } from './import-files';
import { commandFor, type MenuCommand } from './menu-commands';
import { MonthPicker } from './MonthPicker';
import { Notices } from './Notices';
import { Sidebar, type View } from './Sidebar';
import { useAppState, type Update } from './use-app-state';

/** What every page receives. */
export interface PageProps {
  state: AppState;
  entries: Entry[];
  month: Month;
  update: Update;
}

const DAMAGED: Notice = {
  tone: 'error',
  title: 'داده‌ی قبلی خونده نشد.',
  detail: 'نسخه‌ی پشتیبانت رو بازیابی کن.',
};

export function App() {
  const { state, latest, commit, update, damaged } = useAppState();
  const [view, setView] = useState<View>('report');
  const [chosenMonth, setChosenMonth] = useState<Month | null>(null);
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<CategoryId[]>([]);
  const [depositsFirst, setDepositsFirst] = useState(false);
  const [isAddingCash, setIsAddingCash] = useState(false);
  const [notices, setNotices] = useState<Notice[]>(damaged ? [DAMAGED] : []);
  const [isReading, setIsReading] = useState(false);
  const [isAskingAgain, setIsAskingAgain] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [alsoForget, setAlsoForget] = useState(false);
  const [restoring, setRestoring] = useState<File[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const inbox = useRef<File[]>([]);
  const isBusy = useRef(false);

  const entries = useMemo(() => identify(state), [state]);
  const { months, first } = useMemo(() => reportMonths(entries), [entries]);
  const month = chosenMonth && months.includes(chosenMonth) ? chosenMonth : first;

  const ahead = useMemo(() => nextMonth(entries, first ?? '1400/01'), [entries, first]);

  const pickFile = () => fileInput.current?.click();
  const show = (next: View, search = '', only: CategoryId[] = []) => {
    setView(next);
    setQuery(search);
    setCategories(only);
    setDepositsFirst(false);
    setIsAddingCash(false);
    scrollTo(0, 0);
  };
  /** A backup replaces everything, so ask first when there is something to lose. */
  const addFiles = (files: File[]) => {
    const hasBackup = files.some(isBackup);
    if (hasBackup && state.transactions.length && !state.demo) setRestoring(files);
    else void readFiles(files);
  };
  const readFiles = async (files: File[]) => {
    inbox.current.push(...files);
    if (!inbox.current.length || isBusy.current) return;
    isBusy.current = true;
    setIsReading(true);
    setNotices([]);
    const all: Notice[] = [];
    // Another app hands over its files one by one, so more may arrive while one is read.
    while (inbox.current.length) {
      const batch = inbox.current.splice(0);
      const result = await importFiles(batch, latest.current);
      if (result.state !== latest.current) {
        commit(result.state);
        // Coming from onboarding or a backup, the report is what there is to see.
        if (!month || batch.some(isBackup)) show('report');
      }
      all.push(...result.notices);
    }
    isBusy.current = false;
    setNotices(all);
    setIsReading(false);
  };
  const backedUp = useEffectEvent(() =>
    update((s) => ({ ...s, backup: { at: dayFromNow(0), count: s.transactions.length } })),
  );
  const openBackup = useEffectEvent((name: string, content: string) =>
    addFiles([new File([content], name)]),
  );
  /** Shared from another app. The report says what came in. */
  const openBytes = useEffectEvent((name: string, base64: string) => {
    if (hasReport) show('report');
    const file = new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name);
    if (isBackup(file)) return addFiles([file]);
    // The others of the same share are right behind it, and one answer for all of them reads better.
    inbox.current.push(file);
    setTimeout(() => readFiles([]), 200);
  });
  /** The back button of a phone: closes a dialog, then goes to the report, then leaves. */
  const goBack = useEffectEvent((): boolean => {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) dialog.close();
    else if (month && isAskingAgain) setIsAskingAgain(false);
    else if (month && view !== 'report') show('report');
    else return false;
    return true;
  });
  const hasReport = month !== undefined && !isAskingAgain;
  const runCommand = useEffectEvent((command: MenuCommand) => {
    if (document.querySelector('dialog[open]')) return;
    if (command === 'addStatement' || command === 'restore') return pickFile();
    if (!hasReport) return;
    switch (command) {
      case 'addCash':
        show('transactions');
        setIsAddingCash(true);
        break;
      case 'find':
        flushSync(() => show('transactions'));
        document.querySelector<HTMLInputElement>('input[type=search]')?.focus();
        break;
      case 'backup':
        exportBackup(state);
        break;
      case 'previousMonth':
      case 'nextMonth': {
        const next = months[months.indexOf(month) + (command === 'nextMonth' ? 1 : -1)];
        if (next) setChosenMonth(next);
        break;
      }
      default:
        show(command);
    }
  });
  useEffect(() => {
    window.onKooshiBackup = () => backedUp();
    window.openKooshiFile = (name, content) => openBackup(name, content);
    window.runKooshiCommand = (command) => runCommand(command);
    window.openKooshiBytes = (name, base64) => openBytes(name, base64);
    window.goBackInKooshi = () => goBack();
    return () => {
      delete window.onKooshiBackup;
      delete window.openKooshiFile;
      delete window.runKooshiCommand;
      delete window.openKooshiBytes;
      delete window.goBackInKooshi;
    };
  }, []);
  useEffect(() => {
    if (!isWindowsApp) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const command = commandFor(event);
      if (!command) return;
      event.preventDefault();
      runCommand(command);
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, []);
  useEffect(() => void reportToMenu(hasReport), [hasReport]);
  const files = (
    <>
      <FileDrop onFiles={addFiles} />
      {restoring && (
        <Dialog
          title="این نسخه جای داده‌ی الانت بیاد؟"
          description={`${formatNumber(state.transactions.length)} تراکنش الانت عوض می‌شه.`}
          onClose={() => setRestoring(null)}
          footer={
            <>
              <Button
                onClick={() => {
                  setRestoring(null);
                  void readFiles(restoring);
                }}
              >
                برگردون
              </Button>
              <Button variant="outline" onClick={() => setRestoring(null)}>
                نه
              </Button>
            </>
          }
        />
      )}
      <input
        ref={fileInput}
        type="file"
        accept={FILE_TYPES}
        multiple
        hidden
        onChange={(event) => {
          addFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </>
  );

  if (!month || isAskingAgain) {
    return (
      <>
        {files}
        <Onboarding
          startAtFile={state.onboarded && !isAskingAgain}
          hasStatements={month !== undefined}
          isReading={isReading}
          error={notices.find((n) => n.tone === 'error')?.detail}
          muted={state.muted}
          onMute={(muted) => update((s) => ({ ...s, muted }))}
          onAnswers={(profile) =>
            update((s) => ({
              ...s,
              profile: { ...s.profile, ...profile },
              onboarded: true,
            }))
          }
          onDone={() => {
            setIsAskingAgain(false);
            show('report');
          }}
          onPickFile={pickFile}
          onDemo={() => {
            setNotices([]);
            update((s) => ({ ...demoState(), profile: s.profile, muted: s.muted }));
            show('report');
          }}
        />
      </>
    );
  }

  const page: PageProps = { state, entries, month, update };
  const unknownCount = entries.filter((e) => !e.known && e.month === month).length;
  const picker = <MonthPicker month={month} months={months} onChange={setChosenMonth} />;
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {files}
      <Sidebar
        view={view}
        unknownCount={unknownCount}
        isReading={isReading}
        onView={show}
        onAddFile={pickFile}
      />
      <main className="min-w-0 flex-1 p-4 pb-[calc(144px+var(--safe-bottom))] md:px-8 md:pt-9 md:pb-16">
        <div className="mx-auto max-w-[1080px]">
          {state.demo && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line py-2 ps-5 pe-2">
              <span className="flex-1">این‌ها نمونه‌ست.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  update((s) => ({
                    ...emptyState(),
                    profile: s.profile,
                    muted: s.muted,
                    onboarded: true,
                  }))
                }
              >
                صورت‌حساب خودم
              </Button>
            </div>
          )}
          {view === 'report' && isBackupDue(state) && (
            <BackupReminder
              onBackup={() => exportBackup(state)}
              onLater={() =>
                update((s) => ({ ...s, backup: { ...s.backup, remindFrom: dayFromNow(14) } }))
              }
            />
          )}
          <Notices notices={notices} onClose={() => setNotices([])} />
          {view === 'ahead' && (
            <AheadPage
              ahead={ahead}
              state={state}
              onSearch={(text) => {
                setChosenMonth(first ?? null);
                show('transactions', text);
              }}
            />
          )}
          {view === 'report' && (
            <ReportPage
              months={months.filter((m) => m <= first! || m <= month)}
              ahead={ahead}
              onMonth={setChosenMonth}
              onAhead={() => show('ahead')}
              onAddFile={pickFile}
              {...page}
              picker={picker}
              onIdentify={() => show('identify')}
              onSearch={(search) => show('transactions', search)}
              onCategories={(only) => show('transactions', '', only)}
            />
          )}
          {view === 'income' && (
            <IncomePage
              {...page}
              picker={picker}
              onIdentify={() => {
                show('identify');
                setDepositsFirst(true);
              }}
              onSearch={(search) => show('transactions', search)}
            />
          )}
          {view === 'identify' && (
            <IdentifyPage
              depositsFirst={depositsFirst}
              {...page}
              picker={picker}
              onMonth={setChosenMonth}
              onReport={() => show('report')}
            />
          )}
          {view === 'settings' && (
            <SettingsPage
              state={state}
              update={update}
              onBackup={() => exportBackup(state)}
              onRestore={pickFile}
              onAskAgain={() => {
                setNotices([]);
                setIsAskingAgain(true);
              }}
              onClear={() => {
                setAlsoForget(false);
                setIsClearing(true);
              }}
            />
          )}
          {view === 'transactions' && (
            <TransactionsPage
              {...page}
              picker={picker}
              query={query}
              onQuery={setQuery}
              categories={categories}
              onAllCategories={() => setCategories([])}
              isAddingCash={isAddingCash}
              onAddingCash={setIsAddingCash}
            />
          )}
        </div>
      </main>
      {isClearing && (
        <Dialog
          title="تراکنش‌ها پاک بشن؟"
          onClose={() => setIsClearing(false)}
          footer={
            <>
              <Button
                variant="danger"
                onClick={() => {
                  setIsClearing(false);
                  setNotices([]);
                  update(
                    (s) =>
                      alsoForget
                        ? { ...emptyState(), muted: s.muted }
                        : {
                            ...s,
                            transactions: [],
                            manual: [],
                            overrides: {},
                            rules: rememberAnswers(s),
                          },
                    'پاک شد',
                  );
                }}
              >
                پاک کن
              </Button>
              <Button variant="outline" onClick={() => setIsClearing(false)}>
                نه
              </Button>
            </>
          }
        >
          <Checkbox
            label="اسم‌هایی که یادم دادی و جواب‌هات هم پاک بشن"
            checked={alsoForget}
            onChange={setAlsoForget}
          />
        </Dialog>
      )}
    </div>
  );
}
