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
  const [bylawsText, setBylawsText] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [surveyTitle, setSurveyTitle] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listElections(),
        ext.getBylaws(),
        ext.listAllPollsAdmin(),
        ext.listSurveys(),
      ]);
      setProblems(findLoadProblems([
        'elections',
        'bylaws',
        'polls',
        'surveys',
      ], res));
      if (res[0].status === 'fulfilled') setElections(res[0].value);
      if (res[1].status === 'fulfilled') {
        setBylaws(res[1].value);
        setBylawsText(String(res[1].value.content ?? res[1].value.bylawsText ?? ''));
      }
      if (res[2].status === 'fulfilled') setPolls(res[2].value);
      if (res[3].status === 'fulfilled') setSurveys(res[3].value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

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
              <Input placeholder="Election title (e.g. RWA Executive 2026)" value={electionTitle} onChange={(e) => setElectionTitle(e.target.value)} className="max-w-md" />
              <Button disabled={busy || !electionTitle.trim()} onClick={() => void runAction('Election created.', async () => {
                await ext.createElection({ title: electionTitle.trim() });
                setElectionTitle('');
              })}>Launch Election</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('elections') ? <NotLoaded /> : elections.length === 0 ? <EmptyState title="No elections created" description="Committee elections appear here." /> : elections.map((el, idx) => (
              <Card key={String(el.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(el, 'title', 'name')}</p><p className="text-xs text-slate-500">Votes cast: {textOf(el, 'totalVotes')}</p></div>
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
            <textarea
              className="min-h-44 w-full rounded-lg border border-slate-300 p-3 text-sm"
              value={bylawsText}
              onChange={(e) => setBylawsText(e.target.value)}
              placeholder="Enter community bylaws and house rules..."
            />
            <Button disabled={busy || problems.failed.has('bylaws')} onClick={() => void runAction('Bylaws updated.', () => ext.updateBylaws({ content: bylawsText }))}>Save Bylaws</Button>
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
              <Button disabled={busy || !surveyTitle.trim()} onClick={() => void runAction('Survey created.', async () => {
                await ext.createSurvey({ title: surveyTitle.trim() });
                setSurveyTitle('');
              })}>Publish Survey</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('surveys') ? <NotLoaded /> : surveys.length === 0 ? <EmptyState title="No surveys yet" description="Surveys you publish appear here." /> : null}
            {surveys.map((s, idx) => (
              <Card key={String(s.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <span>{textOf(s, 'title', 'name')}</span>
                <Badge>{textOf(s, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
