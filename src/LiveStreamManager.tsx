import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { liveStreams, type LiveStream, type StreamOwner } from './lib/liveStreams';
import { useLiveStream } from './LiveStreamViewer';

export default function LiveStreamManager({ owner, name, onBack }: { owner: StreamOwner; name: string; onBack(): void }) {
  const { stream, setStream, error: loadError, refresh } = useLiveStream(owner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [commentary, setCommentary] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);

  async function run(action: () => Promise<LiveStream>): Promise<boolean> {
    setBusy(true); setError('');
    try { setStream(await action()); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'That did not work. Please try again.'); return false; }
    finally { setBusy(false); }
  }

  async function addVideo(event: FormEvent) {
    event.preventDefault();
    if (await run(() => liveStreams.addCamera(owner, label.trim(), url.trim()))) { setLabel(''); setUrl(''); }
  }

  async function postCommentary(event: FormEvent) {
    event.preventDefault();
    if (await run(() => liveStreams.commentary(owner, commentary.trim()))) setCommentary('');
  }

  async function end() {
    setConfirmEnd(false);
    await run(() => liveStreams.end(owner));
  }

  const back = <Button variant="outline" size="sm" onClick={onBack}>Back</Button>;
  if (!stream) {
    return <Card><CardContent className="space-y-4 p-6 pt-6">
      {loadError
        ? <><p role="alert" className="text-sm text-red-700">{loadError}</p><Button size="sm" onClick={() => void refresh()}>Try again</Button></>
        : <Spinner label="Loading the stream" />}
      <div>{back}</div>
    </CardContent></Card>;
  }
  const live = stream.status === 'LIVE';
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <PageHeader title={`Live stream: ${name}`} description="Start your broadcast in YouTube or Twitch, add its link here, then go live." />
      <div className="flex items-center gap-3">{live ? <Badge variant="danger">Live</Badge> : <Badge>{stream.status === 'ENDED' ? 'Ended' : 'Not started'}</Badge>}{back}</div>
    </div>
    {error || loadError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error || loadError}</p> : null}

    <Card><CardContent className="space-y-4 p-5 pt-5">
      <h2 className="font-semibold">Videos</h2>
      {stream.cameras.length ? <ul className="divide-y">{stream.cameras.map((camera) => <li key={camera.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0"><p className="font-medium">{camera.label}</p><p className="break-all text-sm text-slate-600">{camera.url}</p></div>
        <div className="flex items-center gap-2">
          {camera.active ? <Badge variant="success">Showing</Badge> : <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => liveStreams.showCamera(owner, camera.id))}>Show</Button>}
          <Button size="sm" variant="outline" disabled={busy} aria-label={`Remove ${camera.label}`} onClick={() => void run(() => liveStreams.removeCamera(owner, camera.id))}>Remove</Button>
        </div>
      </li>)}</ul> : <p className="text-sm text-slate-600">No video added yet.</p>}
      <form className="grid gap-3 sm:grid-cols-3" onSubmit={addVideo}>
        <Input aria-label="Video name" placeholder="Name, e.g. Main camera" required maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} />
        <Input aria-label="Video link" type="url" placeholder="YouTube or Twitch link" required maxLength={2048} value={url} onChange={(event) => setUrl(event.target.value)} />
        <Button type="submit" variant="outline" disabled={busy || !label.trim() || !url.trim()}>Add video</Button>
      </form>
    </CardContent></Card>

    <Card><CardContent className="space-y-4 p-5 pt-5">
      <h2 className="font-semibold">Broadcast</h2>
      {live ? confirmEnd
        ? <div className="flex flex-wrap items-center gap-3"><p className="text-sm">End the broadcast for everyone?</p><Button size="sm" disabled={busy} onClick={() => void end()}>End broadcast</Button><Button size="sm" variant="outline" onClick={() => setConfirmEnd(false)}>Keep it live</Button></div>
        : <Button disabled={busy} onClick={() => setConfirmEnd(true)}>End broadcast</Button>
        : <div className="space-y-3">
          <label className="block space-y-1.5 text-sm font-medium">Title shown to viewers<Input maxLength={300} value={title ?? stream.title ?? ''} onChange={(event) => setTitle(event.target.value)} /></label>
          <Button disabled={busy || !stream.cameras.length} onClick={() => void run(() => liveStreams.start(owner, (title ?? stream.title ?? '').trim() || undefined))}>{stream.status === 'ENDED' ? 'Go live again' : 'Go live'}</Button>
          {stream.cameras.length ? null : <p className="text-sm text-slate-600">Add a video before going live.</p>}
        </div>}
    </CardContent></Card>

    {live ? <Card><CardContent className="space-y-3 p-5 pt-5">
      <h2 className="font-semibold">Commentary</h2>
      <form className="flex flex-wrap gap-3" onSubmit={postCommentary}>
        <div className="min-w-56 flex-1"><Input aria-label="Commentary" placeholder="Shown to all viewers above the chat" maxLength={500} value={commentary} onChange={(event) => setCommentary(event.target.value)} /></div>
        <Button type="submit" variant="outline" disabled={busy || !commentary.trim()}>Post</Button>
      </form>
    </CardContent></Card> : null}
  </div>;
}
