import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, Camera, Clock, Hash, Text, Trash2, Undo2 } from 'lucide-react';
import { post } from '../lib/api';
import { cx } from '../lib/format';
import { useAction, useApp, useLoad } from '../lib/hooks';
import { FilePicker } from '../components/shared';
import { Badge, Button, Checklist, Choice, Input, Loaded, Notice } from '../components/ui';

const wordCount = (s) => (s || '').trim().split(/\s+/).filter(Boolean).length;
const VISUALS = [['number', 'Big number', Hash], ['photo', 'Photo', Camera], ['chart', 'Chart', BarChart3], ['paragraph', 'Paragraph', Text]];

function SlideBuilder({ a, set }) {
  const bullets = a.bullets || ['', '', ''];
  const Visual = VISUALS.find((x) => x[0] === a.visual)?.[2];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <Input label="Headline" maxLength={120} value={a.headline} onValue={(headline) => set({ headline })} />
        {bullets.map((b, i) => <Input key={i} label={`Bullet ${i + 1}`} maxLength={140} value={b} onValue={(t) => set({ bullets: bullets.map((x, j) => (j === i ? t : x)) })} />)}
        {bullets.length < 5 && <Button small variant="ghost" onClick={() => set({ bullets: [...bullets, ''] })}>Add a bullet</Button>}
        <Choice label="Main visual" options={VISUALS.map(([k, t]) => [k, t])} value={a.visual} onChange={(visual) => set({ visual })} />
      </div>
      <div>
        <p className="mb-1.5 font-semibold">Preview</p>
        <div className="flex aspect-video flex-col rounded-lg border border-edge bg-panel p-[6%]">
          <p className="break-words text-lg font-semibold leading-tight sm:text-2xl">{a.headline || <span className="text-mute">Your headline</span>}</p>
          <div className="mt-auto flex items-end gap-4">
            <ul className="min-w-0 flex-1 list-disc space-y-1 break-words pl-4 text-sm">{bullets.filter((b) => b.trim()).map((b, i) => <li key={i}>{b}</li>)}</ul>
            <div className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-brand text-on sm:size-28">{a.visual === 'number' ? <span className="num text-xl font-semibold sm:text-2xl">3,000</span> : Visual ? <Visual size={34} aria-hidden /> : <span className="text-sm text-on">Visual</span>}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
function SheetEditor({ c, a, set }) {
  const rows = a.rows || c.sheet.map((cells) => ({ cells: [...cells], removed: false }));
  const edit = (r, change) => set({ rows: rows.map((row, i) => (i === r ? { ...row, ...change } : row)) });
  return (
    <div>
      <div className="relative overflow-x-auto rounded-lg border border-edge">
        <table className="w-full min-w-[560px] text-left">
          <thead className="bg-fill text-sm"><tr><th scope="col" className="w-10 px-3 py-2"><span className="sr-only">Row</span></th>{c.columns.map((h) => <th scope="col" key={h} className="px-3 py-2">{h}</th>)}<th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className={cx('border-t border-line', row.removed && 'bg-fill text-mute line-through')}>
                <th scope="row" className="num px-3 text-sm font-normal text-mute">{r + 1}</th>
                {row.cells.map((cell, k) => <td key={k} className="border-l border-line p-0"><input aria-label={`Row ${r + 1}, ${c.columns[k]}`} disabled={row.removed} value={cell} onChange={(e) => edit(r, { cells: row.cells.map((x, j) => (j === k ? e.target.value : x)) })} className="num min-h-11 w-full bg-transparent px-3 focus:bg-brand-soft" /></td>)}
                <td className="border-l border-line px-1"><button type="button" aria-label={row.removed ? `Restore row ${r + 1}` : `Remove row ${r + 1}`} onClick={() => edit(r, { removed: !row.removed })} className="rounded-lg p-2.5 text-mute hover:text-ink">{row.removed ? <Undo2 size={17} /> : <Trash2 size={17} />}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Input className="mt-4 max-w-52" label="Total fee (₹)" inputMode="numeric" value={a.total} onValue={(total) => set({ total, rows })} />
    </div>
  );
}
function Body({ c, a, set }) {
  if (c.id === 'slide') return <SlideBuilder a={a} set={set} />;
  if (c.id === 'sheet') return <SheetEditor c={c} a={a} set={set} />;
  if (c.questions) return <div className="space-y-6">{c.questions.map((q, i) => <div key={q.ask}><pre className="overflow-x-auto rounded-lg border border-line bg-paper p-4 text-sm"><code>{q.code}</code></pre><Input className="mt-3 max-w-md" label={q.ask} autoCapitalize="off" spellCheck={false} value={a.answers?.[i]} onValue={(t) => set({ answers: c.questions.map((_, j) => (j === i ? t : a.answers?.[j] || '')) })} /></div>)}</div>;
  if (c.id === 'poster') return <div className="space-y-4"><FilePicker file={a.file} onFile={(file) => set({ file, fileId: file.id })} label="Upload your poster" /><Input label="Or paste a link" type="url" placeholder="https://" value={a.link} onValue={(link) => set({ link })} /><Input textarea label="One choice you made, and why (optional)" maxLength={500} value={a.notes} onValue={(notes) => set({ notes })} /></div>;
  return (
    <div className="space-y-5">
      {c.sample && <blockquote className="rounded-lg bg-paper p-4 font-semibold">{c.sample}</blockquote>}
      {c.options && <Choice multiple label="What is wrong with it?" options={c.options.map((o) => [o.id, o.label])} value={a.issues || []} onChange={(issues) => set({ issues })} />}
      <Input textarea label={c.starter ? 'Edit this text' : 'Your version'} maxLength={1500} value={a.text ?? c.starter} onValue={(text) => set({ text })} hint={`${wordCount(a.text ?? c.starter)} words`} style={{ minHeight: 170 }} />
    </div>
  );
}

function Result({ c, r, retry }) {
  const { meta } = useApp();
  const passed = r.checks.filter((x) => x.pass).length;
  return (
    <div className="rise space-y-6">
      <section className={cx('rounded-xl p-6 sm:p-8', r.passed ? 'border border-win/30 bg-win-soft' : 'border border-line bg-panel')}>
        <p className={cx('text-2xl font-bold', r.passed && 'text-win')}>{r.passed ? 'Added to your Skill Passport' : 'Not there yet, and that is fine'}</p>
        <p className="mt-2">{r.score === null ? 'Your work is saved. Employers will judge the quality themselves.' : `${passed} of ${r.checks.length} checks passed. ${r.passed ? '' : 'You need 60%. Use the tips below and try again.'}`}</p>
        {r.passed && <ul className="mt-4 flex flex-wrap gap-2">{c.skills.map((s) => <li key={s}><Badge tone="win">{meta.skills.find((x) => x.id === s).name}</Badge></li>)}</ul>}
      </section>
      {r.checks.length > 0 && <section className="card p-5 sm:p-6"><h2 className="mb-4 text-xl">Automatic checks</h2><Checklist items={r.checks} /></section>}
      {r.self.length > 0 && <section className="card p-5 sm:p-6"><h2 className="mb-1 text-xl">Your self-review</h2><p className="mb-4 text-sm text-mute">This is your own opinion. It does not change the score.</p><ul className="space-y-2">{r.self.map((s) => <li key={s.label} className="flex justify-between gap-4"><span>{s.label}</span><span className="shrink-0 font-semibold text-soft">{['', 'Partly', 'Yes'][s.rating]}</span></li>)}</ul></section>}
      <div className="flex flex-wrap gap-3">{r.passed ? <><Button to="/">See my new matches</Button><Button to="/passport" variant="outline">Open my passport</Button></> : <Button onClick={retry}>Try again</Button>}{r.passed && r.score !== null && r.score < 100 && <Button variant="ghost" onClick={retry}>Improve my result</Button>}</div>
    </div>
  );
}

export default function Challenge() {
  const { id } = useParams();
  const state = useLoad(`/student/challenges/${id}`);
  const { busy, run } = useAction();
  const [a, setA] = useState({});
  const [result, setResult] = useState(null);
  const set = (change) => setA((old) => ({ ...old, ...change }));
  return (
    <Loaded state={state}>
      {(c) => (
        <div className="mx-auto max-w-4xl">
          <Link to="/passport" className="link mb-4 inline-flex items-center gap-1.5"><ArrowLeft size={16} aria-hidden />Skill Passport</Link>
          <h1>{c.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-mute"><span className="inline-flex items-center gap-1.5"><Clock size={16} aria-hidden />About {c.minutes} minutes</span><Badge>{c.methodLabel}</Badge></p>
          <div className="mt-6">
            {result ? <Result c={c} r={result} retry={() => { setResult(null); window.scrollTo(0, 0); }} /> : (
              <form className="space-y-6" onSubmit={async (e) => {
                e.preventDefault();
                const { file: _file, ...answer } = a;
                if (c.starter && answer.text === undefined) answer.text = c.starter;
                if (c.sheet && !answer.rows) answer.rows = c.sheet.map((cells) => ({ cells }));
                const r = await run('s', () => post(`/student/challenges/${c.id}/submit`, { answer }));
                if (r) { setResult(r); window.scrollTo(0, 0); }
              }}>
                <section className="card p-5 sm:p-6"><p className="text-lg">{c.brief}</p><ul className="mt-4 flex flex-wrap gap-2">{c.facts.map((f) => <li key={f} className="rounded-lg bg-brand-soft px-3 py-1.5 font-semibold text-brand-dark">{f}</li>)}</ul><p className="mt-4 text-soft">{c.steps}</p></section>
                {c.last && <Notice>You tried this before{c.last.score !== null ? ` and passed ${c.last.score}% of the checks` : ''}. We keep your best result.</Notice>}
                <section className="card p-5 sm:p-6"><Body c={c} a={a} set={set} /></section>
                {c.rubric && <section className="card space-y-5 p-5 sm:p-6"><div><h2 className="text-xl">Review your own work</h2><p className="text-mute">Be honest. Employers see this as your view, not a grade.</p></div>{c.rubric.map((r, i) => <Choice key={r} label={r} options={[[1, 'Partly'], [2, 'Yes']]} value={a.self?.[i]} onChange={(n) => set({ self: c.rubric.map((_, j) => (j === i ? n : a.self?.[j] || 0)) })} />)}</section>}
                <div className="flex flex-wrap items-center gap-4"><Button type="submit" busy={busy}>Submit challenge</Button><p className="text-sm text-mute">{c.methodNote}</p></div>
              </form>
            )}
          </div>
        </div>
      )}
    </Loaded>
  );
}
