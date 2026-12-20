import { useState } from 'react';
import { CalendarOff, Trash2 } from 'lucide-react';
import { del, post, put } from '../lib/api';
import { clock, date, plural, today } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { AvailabilityForm } from '../components/availability';
import { GigCard } from '../components/gig';
import { Button, Empty, Input, Loaded, PageHead, Section } from '../components/ui';

const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const START = 7 * 60; const SPAN = 16 * 60; // 7 am to 11 pm
const place = (from, to) => ({ top: `${(Math.max(0, toMin(from) - START) / SPAN) * 100}%`, height: `${((Math.min(SPAN, toMin(to) - START) - Math.max(0, toMin(from) - START)) / SPAN) * 100}%` });
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* The next seven days: college, free time, exams and where the best gig would fit. */
function Week({ a, exams, gig }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = today(i); return { d, wd: new Date(`${d}T00:00:00Z`).getUTCDay() }; });
  return (
    <div className="card overflow-x-auto p-4 sm:p-5">
      <div className="grid min-w-[560px] grid-cols-[44px_repeat(7,1fr)] gap-1.5">
        <span />{days.map(({ d, wd }) => <p key={d} className="pb-1 text-center text-sm font-semibold">{NAMES[wd]}<span className="num block font-normal text-mute">{date(d)}</span></p>)}
        <div className="relative h-72 text-xs text-mute" aria-hidden>{[8, 12, 16, 20].map((h) => <span key={h} className="num absolute right-1 -translate-y-1/2" style={{ top: `${((h * 60 - START) / SPAN) * 100}%` }}>{clock(`${h}:00`)}</span>)}</div>
        {days.map(({ d, wd }) => {
          const weekend = wd === 0 || wd === 6;
          const exam = exams.find((e) => d >= e.start_date && d <= e.end_date);
          const free = weekend ? a.weekend && [a.weekend_start, a.weekend_end] : a.days.includes(wd) && [a.free_start, a.free_end];
          const slots = gig?.match.schedule.slots.filter((s) => s.date === d) || [];
          return (
            <div key={d} className="relative h-72 overflow-hidden rounded-lg bg-paper">
              {!weekend && <div className="absolute inset-x-0 bg-track p-1 text-center text-xs text-soft" style={place(a.college_start, a.college_end)}>College</div>}
              {exam ? <div className="absolute inset-0 flex items-center justify-center bg-warn-soft p-1 text-center text-xs font-semibold text-warn">{exam.label}</div> : free && <div className="absolute inset-x-0 border-l-4 border-win bg-win-soft p-1 text-center text-xs font-semibold text-win" style={place(...free)}><span className="absolute inset-x-0 bottom-1">Free</span></div>}
              {slots.map((s) => <div key={s.start} title={gig.title} className="absolute inset-x-1 flex items-center justify-center rounded-md bg-brand text-center text-xs font-semibold text-on" style={place(s.start, s.end)}>Gig</div>)}
            </div>
          );
        })}
      </div>
      {gig?.match.schedule.slots.length > 0 && <p className="mt-3 text-sm text-soft"><span className="mr-2 inline-block size-3 rounded-sm bg-brand align-middle" aria-hidden />A plan for <strong>{gig.title}</strong>: {gig.match.schedule.slots.map((s) => `${s.day} ${clock(s.start)} to ${clock(s.end)}`).join(', ')}.</p>}
    </div>
  );
}

function Editor({ student, onSaved }) {
  const { busy, run } = useAction();
  const [a, setA] = useState(student.availability);
  const [exam, setExam] = useState({ label: '', start_date: '', end_date: '' });
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <form className="card p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); const s = await run('a', () => put('/student/availability', a), 'Schedule saved. Your matches are updated.'); if (s) onSaved(s); }}>
        <h2 className="mb-5 text-xl">Your week</h2><AvailabilityForm value={a} onChange={setA} /><Button type="submit" className="mt-6" busy={busy === 'a'}>Save schedule</Button>
      </form>
      <section className="card self-start p-5 sm:p-6">
        <h2 className="text-xl">Exams</h2><p className="text-mute">We keep these days free of work.</p>
        <ul className="mt-3 space-y-2">{student.exams.map((x) => <li key={x.id} className="flex items-center gap-3 rounded-lg bg-warn-soft px-3 py-2 text-warn"><CalendarOff size={18} aria-hidden /><span className="flex-1"><span className="font-semibold">{x.label}</span><span className="num block text-sm">{date(x.start_date)} to {date(x.end_date)}</span></span><button type="button" aria-label={`Remove ${x.label}`} onClick={async () => { const s = await run('x', () => del(`/student/exams/${x.id}`)); if (s) onSaved(s); }} className="rounded-lg p-2 hover:bg-fill"><Trash2 size={17} /></button></li>)}</ul>
        <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); const s = await run('e', () => post('/student/exams', exam), 'Exam dates added.'); if (s) { onSaved(s); setExam({ label: '', start_date: '', end_date: '' }); } }}>
          <Input label="Name" required maxLength={80} placeholder="Semester exams" value={exam.label} onValue={(label) => setExam({ ...exam, label })} />
          <div className="grid grid-cols-2 gap-3"><Input label="First day" type="date" required value={exam.start_date} onValue={(start_date) => setExam({ ...exam, start_date })} /><Input label="Last day" type="date" required min={exam.start_date} value={exam.end_date} onValue={(end_date) => setExam({ ...exam, end_date })} /></div>
          <Button type="submit" variant="outline" busy={busy === 'e'}>Add exam dates</Button>
        </form>
      </section>
    </div>
  );
}

export default function Campus() {
  const me = useLoad('/student/profile');
  const gigs = useLoad('/gigs?campus=1&eligible=1');
  const saved = (s) => { me.setData(s); gigs.reload(); };
  return (
    <>
      <PageHead title="Campus Mode">College comes first. We only suggest work that fits around it.</PageHead>
      <Loaded state={me}>
        {(student) => {
          const fit = (gigs.data?.gigs || []).filter((g) => g.risk.level !== 'high' && !g.applicationId);
          return (
            <div className="space-y-10">
              <Section title="Your next seven days" hint={student.committedMinutes ? `${plural(Math.round(student.committedMinutes / 6) / 10, 'hour')} of active gig work is already counted` : undefined}><Week a={student.availability} exams={student.exams} gig={fit[0]} /></Section>
              <Editor student={student} onSaved={saved} />
              <Section title="Gigs that fit this schedule"><Loaded state={gigs} rows={2}>{() => (fit.length ? <div className="grid gap-4 sm:grid-cols-2">{fit.slice(0, 6).map((g) => <GigCard key={g.id} gig={g} why={g.match.schedule.notes[0]} />)}</div> : <Empty icon={CalendarOff} title="Nothing fits right now">That is okay, especially near exams. Add free time or come back later.</Empty>)}</Loaded></Section>
            </div>
          );
        }}
      </Loaded>
    </>
  );
}
