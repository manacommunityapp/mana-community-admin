import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';

const ext = createPortalModulesApi(api);
type GovTab = 'elections' | 'bylaws' | 'polls' | 'surveys';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

const HOUSE_RULES = [
  ['quietHoursStart', 'Quiet hours start', 'time'],
  ['quietHoursEnd', 'Quiet hours end', 'time'],
  ['petRules', 'Pets', 'text'],
  ['parkingRules', 'Parking', 'text'],
  ['renovationRules', 'Renovation and interior work', 'text'],
] as const;

/** Some governance answers are wrapped in {data}. */
function unwrap(answer: unknown): PortalRecord {
  const record = (answer ?? {}) as PortalRecord;
  return record.data && typeof record.data === 'object' ? (record.data as PortalRecord) : record;
}

function surveyOf(view: PortalRecord): PortalRecord {
  return view.survey && typeof view.survey === 'object' ? (view.survey as PortalRecord) : view;
}

export default function CommunityGovernanceExtPage() {
  const [tab, setTab] = useState<GovTab>('elections');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [elections, setElections] = useState<PortalRecord[]>([]);
  const [bylaws, setBylaws] = useState<PortalRecord>({});
  const [polls, setPolls] = useState<PortalRecord[]>([]);
  const [surveys, setSurveys] = useState<PortalRecord[]>([]);

  const [electionTitle, setElectionTitle] = useState('');
  const [positions, setPositions] = useState<PortalRecord[]>([]);
  const [rules, setRules] = useState<Record<string, string>>({});
  const [pollQuestion, setPollQuestion] = useState('');
  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyQuestions, setSurveyQuestions] = useState<Array<{ prompt: string; type: string; options: string[] }>>([]);
  const [question, setQuestion] = useState('');
  const [questionType, setQuestionType] = useState('RATING');
  const [questionOptions, setQuestionOptions] = useState('');
  const isChoice = questionType === 'SINGLE' || questionType === 'MULTI';
  const choiceList = questionOptions.split(',').map((option) => option.trim()).filter(Boolean);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listElections(),
        ext.getBylaws(),
        ext.listAllPollsAdmin(),
        ext.listSurveys(),
        api.get<{ data?: PortalRecord[] } | PortalRecord[]>('/governance/positions'),
      ]);
      setProblems(findLoadProblems([
        'elections',
        'bylaws',
        'polls',
        'surveys',
        'committee positions',
      ], res));
      if (res[0].status === 'fulfilled') setElections(res[0].value);
      if (res[1].status === 'fulfilled') {
        setBylaws(res[1].value);
        const saved = unwrap(res[1].value);
        setRules(Object.fromEntries(HOUSE_RULES.map(([key]) => [key, String(saved[key] ?? '')])));
      }
      if (res[2].status === 'fulfilled') setPolls(res[2].value);
      if (res[3].status === 'fulfilled') setSurveys(res[3].value);
      if (res[4].status === 'fulfilled') setPositions(Array.isArray(res[4].value) ? res[4].value : res[4].value?.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function positionName(election: PortalRecord): string {
    const position = positions.find((item) => item.id === election.positionId);
    return position ? textOf(position, 'title') : 'Committee election';
  }

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Elections, Society Bylaws, Polls & Surveys"
        description="Run RWA committee elections, maintain community bylaws, publish resident polls, and launch feedback surveys."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['elections', 'RWA Elections'],
            ['bylaws', 'Society Bylaws'],
            ['polls', 'Polls Admin'],
            ['surveys', 'Resident Surveys'],
          ] as Array<[GovTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading governance controls" /></div> : null}

      {!loading && tab === 'elections' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create Association Election</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input aria-label="Committee position" list="committee-positions" placeholder="Position to elect (e.g. Secretary)" value={electionTitle} onChange={(e) => setElectionTitle(e.target.value)} className="max-w-md" />
              <Button disabled={busy || !electionTitle.trim()} onClick={() => void runAction('Election created.', async () => {
                const title = electionTitle.trim();
                const known = positions.find((position) => textOf(position, 'title').toLowerCase() === title.toLowerCase());
                const saved = known ?? unwrap(await api.post<unknown>('/governance/positions', { title }));
                await ext.createElection({ positionId: saved.id });
                setElectionTitle('');
              })}>Launch Election</Button>
              <datalist id="committee-positions">{positions.map((position) => <option key={String(position.id)} value={textOf(position, 'title')} />)}</datalist>
              <p className="w-full text-xs text-slate-500">Nominations open today. The bylaws set how long nominations and voting stay open.</p>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('elections') ? <NotLoaded /> : elections.length === 0 ? <EmptyState title="No elections created" description="Committee elections appear here." /> : elections.map((el, idx) => (
              <Card key={String(el.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{positionName(el)}</p><p className="text-xs text-slate-500">Voting {textOf(el, 'votingStart').slice(0, 10)} to {textOf(el, 'votingEnd').slice(0, 10)}</p></div>
                <Badge>{textOf(el, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'bylaws' && (
        <Card>
          <CardHeader><CardTitle>Community Bylaws & House Rules (Version {textOf(bylaws, 'version')})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {HOUSE_RULES.map(([key, label, kind]) => (
              <label key={key} className="block space-y-1 text-sm font-medium">
                <span>{label}</span>
                {kind === 'time' ? (
                  <Input type="time" className="max-w-40" value={rules[key] ?? ''} onChange={(e) => setRules((current) => ({ ...current, [key]: e.target.value }))} />
                ) : (
                  <textarea className="min-h-20 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal" value={rules[key] ?? ''} onChange={(e) => setRules((current) => ({ ...current, [key]: e.target.value }))} />
                )}
              </label>
            ))}
            <Button disabled={busy || problems.failed.has('bylaws')} onClick={() => void runAction('Bylaws updated.', () => ext.updateBylaws(rules))}>Save Bylaws</Button>
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'polls' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Publish Resident Poll</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Poll question" value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} className="max-w-md" />
              <Button disabled={busy || !pollQuestion.trim() || problems.failed.has('polls')} onClick={() => void runAction('Poll published.', async () => {
                await ext.createPoll({ question: pollQuestion.trim(), options: ['Yes', 'No'] });
                setPollQuestion('');
              })}>Create Yes/No Poll</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('polls') ? <NotLoaded /> : polls.length === 0 ? <EmptyState title="No polls yet" description="Polls you publish appear here." /> : null}
            {polls.map((poll, idx) => (
              <Card key={String(poll.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(poll, 'question', 'title')}</p><p className="text-xs text-slate-500">Status: {textOf(poll, 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Poll closed.', () => ext.closePoll(String(poll.id ?? idx)))}>Close Poll</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'surveys' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Launch Community Survey</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Survey title" value={surveyTitle} onChange={(e) => setSurveyTitle(e.target.value)} className="max-w-md" />
              <div className="flex w-full flex-wrap gap-2">
                <Input placeholder="Question" value={question} onChange={(e) => setQuestion(e.target.value)} className="max-w-md" />
                <select aria-label="Kind of answer" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={questionType} onChange={(e) => setQuestionType(e.target.value)}>
                  <option value="RATING">Rating 1 to 5</option>
                  <option value="SINGLE">Choose one</option>
                  <option value="MULTI">Choose several</option>
                  <option value="TEXT">Written answer</option>
                </select>
                {isChoice ? <Input placeholder="Options, separated by commas" value={questionOptions} onChange={(e) => setQuestionOptions(e.target.value)} className="max-w-md" /> : null}
                <Button size="sm" variant="outline" disabled={!question.trim() || (isChoice && choiceList.length < 2)} onClick={() => {
                  setSurveyQuestions((current) => [...current, { prompt: question.trim(), type: questionType, options: isChoice ? choiceList : [] }]);
                  setQuestion('');
                  setQuestionOptions('');
                }}>Add question</Button>
              </div>
              {surveyQuestions.length === 0 ? <p className="w-full text-xs text-slate-500">Add at least one question before publishing.</p> : (
                <ol className="w-full list-decimal space-y-1 pl-5 text-sm">
                  {surveyQuestions.map((item, idx) => (
                    <li key={`${idx}-${item.prompt}`}>
                      {item.prompt}{item.options.length ? ` (${item.options.join(', ')})` : ''}{' '}
                      <button type="button" className="text-xs underline" onClick={() => setSurveyQuestions((current) => current.filter((_, at) => at !== idx))}>Remove</button>
                    </li>
                  ))}
                </ol>
              )}
              <Button disabled={busy || !surveyTitle.trim() || surveyQuestions.length === 0} onClick={() => void runAction('Survey created.', async () => {
                await ext.createSurvey({ title: surveyTitle.trim(), questions: surveyQuestions.map((item) => ({ ...item, required: true })) });
                setSurveyTitle('');
                setSurveyQuestions([]);
              })}>Publish Survey</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('surveys') ? <NotLoaded /> : surveys.length === 0 ? <EmptyState title="No surveys yet" description="Surveys you publish appear here." /> : null}
            {surveys.map((s, idx) => (
              <Card key={String(surveyOf(s).id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p>{textOf(surveyOf(s), 'title')}</p><p className="text-xs text-slate-500">Answers: {textOf(s, 'responses')}</p></div>
                <Badge>{textOf(surveyOf(s), 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
