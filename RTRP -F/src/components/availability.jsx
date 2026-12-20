import { Choice, Input, Toggle } from './ui';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri']];
export function AvailabilityForm({ value: a, onChange }) {
  const set = (k) => (v) => onChange({ ...a, [k]: v });
  const pair = (title, from, to) => (
    <fieldset>
      <legend className="mb-2 font-semibold">{title}</legend>
      <div className="grid max-w-sm grid-cols-2 gap-3">
        <Input label="From" type="time" step="900" required value={a[from]} onValue={set(from)} />
        <Input label="To" type="time" step="900" required value={a[to]} onValue={set(to)} />
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">{pair('College hours', 'college_start', 'college_end')}{pair('Free on weekdays', 'free_start', 'free_end')}</div>
      <Choice label="Weekdays you can work" multiple options={DAYS} value={a.days} onChange={set('days')} />
      <Toggle label="I can work on weekends" checked={a.weekend} onChange={(v) => onChange({ ...a, weekend: v ? 1 : 0 })} />
      {Boolean(a.weekend) && pair('Free on weekends', 'weekend_start', 'weekend_end')}
      <div>
        <label htmlFor="max-hours" className="font-semibold">At most <span className="num text-brand-dark">{a.max_hours_week} hours</span> a week</label>
        <input id="max-hours" type="range" min="1" max="20" value={a.max_hours_week} onChange={(e) => set('max_hours_week')(Number(e.target.value))} className="mt-2 block w-full max-w-sm accent-brand" />
        <p className="mt-1 text-sm text-mute">We never suggest gigs that go over this.</p>
      </div>
    </div>
  );
}
